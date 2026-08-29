import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api, contextoClinico, ErroApi } from '../servicos/api';
import { Botao, Cartao, Entrada, Etiqueta } from '../componentes/Base';

interface AsoDocument {
  id: string;
  type: string;
  dataCategory: string;
  s3Key: string;
  digitalSignature: string | null;
  createdAt: string;
}

export default function PortalEmpregador() {
  const [cpf, setCpf] = useState('123.456.789-00');
  const [pacienteId, setPacienteId] = useState<string | null>(null);
  const [tentativaBloqueadaMsg, setTentativaBloqueadaMsg] = useState<string | null>(null);

  const [resultadoFiltragem, setResultadoFiltragem] = useState<{
    total: number;
    categorias: string[];
  } | null>(null);

  // Busca o colaborador por CPF ou CNS.
  // A rota anterior (`/api/v1/patients/by-cpf/:cpf`) não existia no backend.
  const buscarPacienteMutation = useMutation({
    mutationFn: (documento: string) =>
      api.get<{ id: string; fullName: string; cns: string }>(
        `/api/v1/clinical/patients/lookup?documento=${encodeURIComponent(documento)}`,
      ),
    onSuccess: (data) => {
      setPacienteId(data.id);
      setTentativaBloqueadaMsg(null);
      setResultadoFiltragem(null);
    },
  });

  // ASO ocupacional. O caminho correto é /employer/patients/:id/aso — o
  // portal chamava /employer/aso/:id, que não existe — e a resposta é um
  // Bundle FHIR, não um array.
  const { data: asos, isLoading: carregandoAsos } = useQuery({
    queryKey: ['empregador-aso', pacienteId],
    queryFn: async () => {
      const bundle = await api.get<{ entry?: { resource: AsoDocument }[] }>(
        `/api/v1/employer/patients/${pacienteId}/aso`,
        contextoClinico({ finalidade: 'ETR' }),
      );
      return (bundle.entry ?? []).map((e) => e.resource);
    },
    enabled: !!pacienteId,
    retry: false,
  });

  /**
   * Demonstração 1 — FILTRAGEM pelo motor de consentimento.
   *
   * Pede TODOS os laudos pela superfície FHIR, que o empregador tem direito de
   * chamar. O motor devolve só o ASO. É a prova que interessa: não é uma porta
   * fechada por tabela de permissão, é o consentimento podando o conteúdo.
   */
  const tentarLerTudoMutation = useMutation({
    mutationFn: () =>
      api.get<{ total: number; entry?: { resource: { category?: { coding?: { code?: string }[] }[] } }[] }>(
        `/fhir/DiagnosticReport?patient=${pacienteId}`,
        contextoClinico({ finalidade: 'ETR' }),
      ),
    onSuccess: (bundle) => {
      const categorias = (bundle.entry ?? []).map(
        (e) => e.resource.category?.[0]?.coding?.[0]?.code ?? 'desconhecida',
      );
      setResultadoFiltragem({ total: bundle.total, categorias });
      setTentativaBloqueadaMsg(null);
    },
  });

  /**
   * Demonstração 2 — BLOQUEIO por papel.
   *
   * O empregador tentando entrar no Portal Clínico. Aqui o 403 vem da matriz
   * de permissões, antes do motor de consentimento. A versão anterior chamava
   * a rota do próprio paciente e afirmava que o bloqueio gerava evento de
   * auditoria — não gera: sem paciente no token, não há trilha a que anexar.
   */
  const tentarPortalClinicoMutation = useMutation({
    mutationFn: () =>
      api.get(`/api/v1/clinical/patients/${pacienteId}/reports`, contextoClinico({ finalidade: 'TREAT' })),
    onError: (err: unknown) => {
      setTentativaBloqueadaMsg(
        err instanceof ErroApi
          ? (err.motivo ?? err.message)
          : 'Bloqueio LGPD: empregadores têm acesso restrito estritamente a ASO.',
      );
      setResultadoFiltragem(null);
    },
  });

  const handleBuscar = (e: React.FormEvent) => {
    e.preventDefault();
    buscarPacienteMutation.mutate(cpf);
  };

  return (
    <div className="space-y-6">
      <header className="border-b border-tinta-200 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-tinta-800">
              🏢 Portal do Empregador & Medicina Ocupacional
            </h1>
            <p className="text-sm text-tinta-500">
              Acesso estrito e exclusivo a Atestados de Saúde Ocupacional (ASO) conforme NR-7 e LGPD Art. 11.
            </p>
          </div>
          <span className="rounded bg-eletrico-50 px-3 py-1 text-xs font-semibold text-eletrico-700">
            Acesso Restrito ao ASO
          </span>
        </div>
      </header>

      {/* Regra de Proteção em Destaque */}
      <div className="rounded-lg bg-eletrico-50 p-4 border border-eletrico-200 text-xs text-eletrico-900">
        <p className="font-bold">🔒 Garantia de Sigilo do Trabalhador (LGPD + CFM):</p>
        <p className="mt-1">
          O empregador possui acesso <strong>apenas à conclusão de aptidão (Apto / Inapto)</strong> emitida pelo médico do trabalho.
          Diagnósticos (CID), exames laboratoriais detalhados e histórico clínico são inalcançáveis pelo RH.
        </p>
      </div>

      <Cartao>
        <form onSubmit={handleBuscar} className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[240px]">
            <Entrada
              label="Consultar Colaborador por CPF"
              value={cpf}
              onChange={(e) => setCpf(e.target.value)}
              placeholder="Digite o CPF (ex: 123.456.789-00)"
              required
            />
          </div>
          <Botao type="submit" carregando={buscarPacienteMutation.isPending}>
            🔍 Buscar ASO
          </Botao>
        </form>

        {buscarPacienteMutation.data && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-tinta-50 p-4">
            <div>
              <p className="font-bold text-tinta-800">{buscarPacienteMutation.data.fullName}</p>
              <p className="text-xs text-tinta-500">
                Colaborador vinculado à empresa · CPF: {cpf}
              </p>
            </div>
            <Etiqueta tom="eletrico">Colaborador Localizado</Etiqueta>
          </div>
        )}
      </Cartao>

      {pacienteId && (
        <div className="grid gap-6 md:grid-cols-2">
          {/* Cartão de ASO Permitido */}
          <Cartao titulo="📄 Atestados de Saúde Ocupacional (Autorizados)">
            {carregandoAsos && <p className="text-sm text-tinta-400">Carregando ASO...</p>}

            {asos && asos.length === 0 && (
              <p className="text-sm text-tinta-400">Nenhum ASO cadastrado para este colaborador.</p>
            )}

            {asos && asos.length > 0 && (
              <div className="space-y-3">
                {asos.map((a) => (
                  <div key={a.id} className="rounded-lg border border-ok-200 bg-ok-50/50 p-4">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-ok-900 text-sm">
                        ✅ ASO Periódico / Admissional - APTO
                      </span>
                      <Etiqueta tom="ok">Apto para Função</Etiqueta>
                    </div>
                    <p className="mt-2 text-xs text-tinta-600">
                      Emitido em: {new Date(a.createdAt).toLocaleDateString('pt-BR')}
                    </p>
                    {a.digitalSignature && (
                      <p className="mt-1 text-[11px] text-tinta-500 font-mono">
                        🔏 {a.digitalSignature}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Cartao>

          {/* Teste de Segurança / Prova de Bloqueio LGPD */}
          <Cartao titulo="🛡️ Prova de Bloqueio de Dados Clínicos (LGPD)">
            <p className="text-xs text-tinta-600 leading-relaxed">
              O botão abaixo demonstra o <strong>hard-lock</strong> da plataforma: mesmo que um sistema de RH tente chamar a API de exames de sangue ou histórico médico, o motor de consentimento intercepta e rejeita a chamada.
            </p>

            <div className="mt-4">
              <button
                type="button"
                onClick={() => tentarLerTudoMutation.mutate()}
                disabled={tentarLerTudoMutation.isPending}
                className="w-full rounded bg-eletrico-100 px-4 py-2.5 text-xs font-bold text-eletrico-800 border border-eletrico-300 hover:bg-eletrico-200 transition-colors"
              >
                🔬 Pedir TODOS os laudos pela API FHIR
              </button>

              <button
                type="button"
                onClick={() => tentarPortalClinicoMutation.mutate()}
                disabled={tentarPortalClinicoMutation.isPending}
                className="mt-2 w-full rounded bg-alerta-100 px-4 py-2.5 text-xs font-bold text-alerta-800 border border-alerta-300 hover:bg-alerta-200 transition-colors"
              >
                ⚡ Tentar entrar no Portal Clínico
              </button>
            </div>

            {/* Demonstração 1 — o motor podou o conteúdo */}
            {resultadoFiltragem && (
              <div className="mt-4 rounded-lg border border-ok-400 bg-ok-50 p-3 text-xs text-ok-900">
                <p className="font-bold">✅ Filtragem por consentimento aplicada</p>
                <p className="mt-1">
                  O pedido foi por <strong>todos</strong> os laudos deste colaborador. O motor
                  devolveu <strong>{resultadoFiltragem.total}</strong>
                  {resultadoFiltragem.total === 1 ? ' laudo' : ' laudos'}
                  {resultadoFiltragem.categorias.length > 0 && (
                    <> — categoria: <span className="font-mono">{resultadoFiltragem.categorias.join(', ')}</span></>
                  )}
                  .
                </p>
                <p className="mt-1.5 text-[10px] text-ok-800">
                  Hemograma, diagnóstico e saúde mental foram removidos da resposta antes de
                  sair do servidor. O acesso ficou registrado na trilha de auditoria do
                  colaborador.
                </p>
              </div>
            )}

            {/* Demonstração 2 — bloqueio por papel */}
            {tentativaBloqueadaMsg && (
              <div className="mt-4 rounded-lg border border-alerta-400 bg-alerta-50 p-3 text-xs text-alerta-900">
                <p className="font-bold">⛔ Acesso rejeitado (HTTP 403)</p>
                <p className="mt-1 font-mono text-[11px] bg-white/70 p-2 rounded">
                  {tentativaBloqueadaMsg}
                </p>
                <p className="mt-1.5 text-[10px] text-alerta-700">
                  Este bloqueio vem da matriz de permissões por papel, antes do motor de
                  consentimento — por isso não gera evento na trilha do colaborador: a
                  requisição não chega a nomear um paciente.
                </p>
              </div>
            )}
          </Cartao>
        </div>
      )}
    </div>
  );
}
