import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api, contextoClinico, ErroApi } from '../servicos/api';
import type { Laudo } from '../servicos/tipos';
import { Botao, Cartao, Entrada, Etiqueta } from '../componentes/Base';

export default function PortalClinico() {
  const [cpf, setCpf] = useState('123.456.789-00');
  const [pacienteId, setPacienteId] = useState<string | null>(null);
  const [motivoEmergencia, setMotivoEmergencia] = useState('');
  const [modoEmergenciaAtivo, setModoEmergenciaAtivo] = useState(false);
  const [modalEmergenciaAberto, setModalEmergenciaAberto] = useState(false);

  // Busca o paciente por CPF ou CNS.
  // A rota anterior (`/api/v1/patients/by-cpf/:cpf`) nunca existiu no backend.
  const buscarPacienteMutation = useMutation({
    mutationFn: (documento: string) =>
      api.get<{ id: string; fullName: string; cns: string; birthDate: string }>(
        `/api/v1/clinical/patients/lookup?documento=${encodeURIComponent(documento)}`,
      ),
    onSuccess: (data) => setPacienteId(data.id),
  });

  // Laudos filtrados por consentimento.
  //
  // Antes isto chamava `/api/v1/labs/reports?patientId=`, que é a rota do
  // próprio paciente — e cujo parâmetro passou a ser ignorado quando o
  // vazamento por query string foi fechado. Um profissional não tem
  // `patientId` no token, então aquela chamada nunca poderia funcionar.
  const {
    data: resultado,
    isLoading: carregandoLaudos,
    error: erroLaudos,
    refetch: recarregarLaudos,
  } = useQuery({
    queryKey: ['clinico-laudos', pacienteId, modoEmergenciaAtivo],
    queryFn: () =>
      api.get<{ laudos: Laudo[]; total: number; ocultos: number; aviso?: string }>(
        `/api/v1/clinical/patients/${pacienteId}/reports`,
        contextoClinico(
          modoEmergenciaAtivo
            ? { finalidade: 'EMERGENCY', emergencia: { motivo: motivoEmergencia } }
            : { finalidade: 'TREAT' },
        ),
      ),
    enabled: !!pacienteId,
    retry: false,
  });

  const laudos = resultado?.laudos;

  const handleBuscar = (e: React.FormEvent) => {
    e.preventDefault();
    setModoEmergenciaAtivo(false);
    buscarPacienteMutation.mutate(cpf);
  };

  const MOTIVO_MINIMO = 10;

  const handleAtivarEmergencia = () => {
    // O backend recusa com 400 abaixo de 10 caracteres; validar aqui evita
    // levar o profissional a um erro que já dava para prever.
    if (motivoEmergencia.trim().length < MOTIVO_MINIMO) return;
    setModoEmergenciaAtivo(true);
    setModalEmergenciaAberto(false);
    recarregarLaudos();
  };

  return (
    <div className="space-y-6">
      <header className="border-b border-tinta-200 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-tinta-800">
              💻 Portal Clínico & Prontuário Eletrônico
            </h1>
            <p className="text-sm text-tinta-500">
              Acesso exclusivo para médicos, UBS e hospitais autorizados pelo paciente (LGPD Art. 11).
            </p>
          </div>
          <span className="rounded bg-eletrico-50 px-3 py-1 text-xs font-semibold text-eletrico-700">
            Ambiente Clínico Integrado
          </span>
        </div>
      </header>

      {/* Barra de Busca de Paciente */}
      <Cartao>
        <form onSubmit={handleBuscar} className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[240px]">
            <Entrada
              label="Buscar Paciente por CPF ou CNS"
              value={cpf}
              onChange={(e) => setCpf(e.target.value)}
              placeholder="Digite o CPF (ex: 123.456.789-00)"
              required
            />
          </div>
          <Botao type="submit" carregando={buscarPacienteMutation.isPending}>
            🔍 Buscar Prontuário
          </Botao>
        </form>

        {buscarPacienteMutation.isError && (
          <div className="mt-4 rounded bg-alerta-50 p-3 text-sm text-alerta-700">
            ⚠️ Paciente não encontrado com o CPF informado.
          </div>
        )}

        {buscarPacienteMutation.data && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-tinta-50 p-4">
            <div>
              <p className="font-bold text-tinta-800">{buscarPacienteMutation.data.fullName}</p>
              <p className="text-xs text-tinta-500">
                CNS: {buscarPacienteMutation.data.cns} · Nasc.: {new Date(buscarPacienteMutation.data.birthDate).toLocaleDateString('pt-BR')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Etiqueta tom="ok">Identificado no SUS</Etiqueta>
              {!modoEmergenciaAtivo && (
                <button
                  onClick={() => setModalEmergenciaAberto(true)}
                  className="rounded bg-alerta-600 px-3 py-1.5 text-xs font-semibold text-white shadow hover:bg-alerta-700"
                >
                  🚨 Acesso de Emergência (Break-the-Glass)
                </button>
              )}
            </div>
          </div>
        )}
      </Cartao>

      {/* Alerta de Modo de Emergência Ativo */}
      {modoEmergenciaAtivo && (
        <div className="rounded-lg border-2 border-alerta-500 bg-alerta-50 p-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-bold text-alerta-800">
                🚨 MODO DE EMERGÊNCIA ATIVO (Break-the-Glass)
              </p>
              <p className="text-xs text-alerta-700 mt-1">
                Justificativa registrada: "{motivoEmergencia}". AuditEvent crítico gravado e notificação de segurança enviada ao paciente.
              </p>
            </div>
            <button
              onClick={() => { setModoEmergenciaAtivo(false); recarregarLaudos(); }}
              className="text-xs font-bold text-alerta-900 underline hover:no-underline"
            >
              Encerrar Emergência
            </button>
          </div>
        </div>
      )}

      {/* Visualização de Exames e Histórico Clínico */}
      {pacienteId && (
        <Cartao titulo="Laudos e Resultados de Exames Clínicos">
          {carregandoLaudos && <p className="text-sm text-tinta-400">Carregando exames autorizados...</p>}

          {erroLaudos && (
            erroLaudos instanceof ErroApi && erroLaudos.status === 403 ? (
              <div className="rounded bg-alerta-50 p-4 text-sm text-alerta-800">
                <p className="font-bold">⛔ Acesso bloqueado pelo motor de consentimento (LGPD)</p>
                <p className="mt-1 text-xs text-alerta-700">
                  {erroLaudos.motivo ??
                    'O paciente não tem termo ativo autorizando esta instituição para a categoria solicitada.'}
                  {' '}Em risco de morte, use o acesso de emergência.
                </p>
              </div>
            ) : (
              // Nem toda falha é bloqueio de consentimento — dizer que é
              // esconde erro de rede e de servidor atrás de uma explicação
              // tranquilizadora.
              <div className="rounded bg-critico-50 p-4 text-sm text-critico-800">
                <p className="font-bold">Não foi possível carregar os exames</p>
                <p className="mt-1 text-xs text-critico-700">
                  {erroLaudos instanceof Error ? erroLaudos.message : 'Erro inesperado.'}
                </p>
              </div>
            )
          )}

          {resultado?.aviso && (
            <div className="mb-4 rounded bg-alerta-50 p-3 text-xs text-alerta-800">
              🔒 {resultado.aviso}
            </div>
          )}

          {laudos && laudos.length === 0 && (
            <p className="text-sm text-tinta-400">
              {resultado && resultado.total > 0
                ? 'Nenhum exame deste paciente é coberto pelo seu consentimento.'
                : 'Nenhum exame cadastrado para este paciente.'}
            </p>
          )}

          {laudos && laudos.length > 0 && (
            <div className="space-y-4">
              {laudos.map((l) => (
                <div key={l.id} className="rounded-lg border border-tinta-200 p-4 hover:border-tinta-300">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-eletrico-700 bg-eletrico-50 px-2 py-0.5 rounded">
                        LOINC {l.loincCode}
                      </span>
                      <h4 className="mt-1 font-bold text-tinta-800">{l.title}</h4>
                      <p className="text-xs text-tinta-500">
                        Realizado em: {new Date(l.performedAt).toLocaleDateString('pt-BR')} · Status: {l.status}
                      </p>
                    </div>
                    {l.conclusion && (
                      <span className="text-xs font-medium text-ok-700 bg-ok-50 px-2.5 py-1 rounded">
                        {l.conclusion}
                      </span>
                    )}
                  </div>

                  {l.observations && l.observations.length > 0 && (
                    <div className="mt-3 overflow-x-auto">
                      <table className="min-w-full text-xs text-left text-tinta-700">
                        <thead className="bg-tinta-50 text-tinta-500">
                          <tr>
                            <th className="px-3 py-1.5">Componente / Analito</th>
                            <th className="px-3 py-1.5">Resultado</th>
                            <th className="px-3 py-1.5">Referência</th>
                            <th className="px-3 py-1.5">Interpretação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-tinta-100">
                          {l.observations.map((obs) => (
                            <tr key={obs.id}>
                              <td className="px-3 py-1.5 font-medium">{obs.component}</td>
                              <td className="px-3 py-1.5 font-bold text-tinta-900">
                                {obs.valueQuantity ?? obs.valueString} {obs.unit}
                              </td>
                              <td className="px-3 py-1.5 text-tinta-500">
                                {obs.referenceRangeLow !== null && obs.referenceRangeHigh !== null
                                  ? `${obs.referenceRangeLow} - ${obs.referenceRangeHigh} ${obs.unit}`
                                  : '-'}
                              </td>
                              <td className="px-3 py-1.5">
                                <span className="inline-block rounded bg-ok-100 px-1.5 py-0.5 text-[10px] font-semibold text-ok-800">
                                  {obs.interpretation || 'Normal'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Cartao>
      )}

      {/* Modal de Break-the-Glass */}
      {modalEmergenciaAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-alerta-800">
              🚨 Ativação de Acesso Emergencial
            </h3>
            <p className="mt-2 text-xs text-tinta-600 leading-relaxed">
              O Art. 11, II, 'f' da LGPD autoriza o acesso excepcional para <strong>Tutela da Saúde</strong> em caso de urgência.
              Esta ação será auditada e um alerta imediato será enviado ao paciente.
            </p>

            <div className="mt-4">
              <label
                htmlFor="motivo-emergencia"
                className="block text-xs font-semibold text-tinta-700 mb-1"
              >
                Justificativa Médica Obrigatória:
              </label>
              <textarea
                id="motivo-emergencia"
                value={motivoEmergencia}
                onChange={(e) => setMotivoEmergencia(e.target.value)}
                placeholder="Descreva a emergência clínica (ex: Paciente inconsciente no pronto-socorro)"
                rows={3}
                className="w-full rounded-md border border-tinta-300 p-2 text-sm focus:border-alerta-500 focus:outline-none"
                required
              />
              <p className="mt-1 text-[11px] text-tinta-500">
                Mínimo de {MOTIVO_MINIMO} caracteres. A justificativa vai para o
                AuditEvent e fica visível ao paciente.
              </p>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setModalEmergenciaAberto(false)}
                className="rounded px-4 py-2 text-xs font-medium text-tinta-600 hover:bg-tinta-100"
              >
                Cancelar
              </button>
              <button
                onClick={handleAtivarEmergencia}
                disabled={motivoEmergencia.trim().length < MOTIVO_MINIMO}
                className="rounded bg-alerta-600 px-4 py-2 text-xs font-bold text-white shadow hover:bg-alerta-700 disabled:opacity-50"
              >
                Confirmar Acesso Emergencial
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
