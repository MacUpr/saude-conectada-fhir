import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../servicos/api';
import type { CategoriaDado, Consentimento } from '../servicos/tipos';
import {
  Botao, Cartao, Carregando, Erro, Etiqueta, Vazio,
  NOME_CATEGORIA, NOME_FINALIDADE, formatarData,
} from '../componentes/Base';

const TODAS_CATEGORIAS: CategoriaDado[] = [
  'GENERAL_HEALTH',
  'LAB_RESULTS_STANDARD',
  'IMAGING',
  'PRESCRIPTION',
  'VACCINATION',
  'OCCUPATIONAL_ASO',
  'RESTRICTED_SENSITIVE',
];

/**
 * A tela que demonstra o produto: o paciente vê exatamente quem pode ver o
 * quê, e revoga em um clique.
 */
export default function Consentimentos() {
  const qc = useQueryClient();

  const consentimentos = useQuery({
    queryKey: ['consentimentos'],
    queryFn: () => api.get<Consentimento[]>('/api/v1/consents'),
  });

  const invalidar = () => {
    qc.invalidateQueries({ queryKey: ['consentimentos'] });
    qc.invalidateQueries({ queryKey: ['resumo'] });
    // A revogação vira um AuditEvent — a tela de auditoria fica obsoleta.
    qc.invalidateQueries({ queryKey: ['auditoria'] });
  };

  const revogar = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/consents/${id}`),
    onSuccess: invalidar,
  });

  const alternarCategoria = useMutation({
    mutationFn: ({ consentimento, categoria }: { consentimento: Consentimento; categoria: CategoriaDado }) => {
      const tem = consentimento.dataCategories.includes(categoria);
      const dataCategories = tem
        ? consentimento.dataCategories.filter((c) => c !== categoria)
        : [...consentimento.dataCategories, categoria];
      return api.put(`/api/v1/consents/${consentimento.id}`, { dataCategories });
    },
    onSuccess: invalidar,
  });

  if (consentimentos.isLoading) return <Carregando que="suas autorizações" />;
  if (consentimentos.isError) return <Erro erro={consentimentos.error} />;

  const ativos = consentimentos.data?.filter((c) => c.status === 'ACTIVE') ?? [];
  const inativos = consentimentos.data?.filter((c) => c.status !== 'ACTIVE') ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-tinta-800">Meus consentimentos</h1>
        <p className="mt-1 text-sm text-tinta-600">
          Nenhum dado seu é compartilhado sem uma autorização ativa desta lista.
          A revogação vale imediatamente.
        </p>
      </div>

      {ativos.length === 0 && <Vazio>Você não autorizou ninguém a ver seus dados.</Vazio>}

      {ativos.map((c) => (
        <Cartao
          key={c.id}
          destaque={c.provisionType === 'DENY' ? 'critico' : 'ok'}
          titulo={
            <span className="flex items-center gap-2">
              {c.actorDisplay}
              {c.provisionType === 'DENY' ? (
                <Etiqueta tom="critico">Negação explícita</Etiqueta>
              ) : (
                <Etiqueta tom="ok">Ativo</Etiqueta>
              )}
            </span>
          }
          descricao={
            <>
              {NOME_FINALIDADE[c.purposes[0]] ?? c.purposes.join(', ')} ·{' '}
              {c.periodEnd ? `válido até ${formatarData(c.periodEnd)}` : 'sem prazo definido'}
            </>
          }
          acoes={
            <Botao variante="perigo" onClick={() => revogar.mutate(c.id)} disabled={revogar.isPending}>
              Revogar
            </Botao>
          }
        >
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-tinta-600">
              {c.provisionType === 'DENY' ? 'Categorias negadas' : 'Dados autorizados'}
            </legend>
            <ul className="grid gap-2 sm:grid-cols-2">
              {TODAS_CATEGORIAS.map((cat) => {
                const marcada = c.dataCategories.includes(cat);
                const sensivel = cat === 'RESTRICTED_SENSITIVE';
                return (
                  <li key={cat}>
                    <label className="flex cursor-pointer items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={marcada}
                        disabled={alternarCategoria.isPending}
                        onChange={() => alternarCategoria.mutate({ consentimento: c, categoria: cat })}
                        className="mt-0.5 size-4 accent-eletrico-500"
                      />
                      <span className={marcada ? 'text-tinta-800' : 'text-tinta-400'}>
                        {NOME_CATEGORIA[cat]}
                        {sensivel && (
                          <span className="ml-1 text-alerta-700" title="Exige consentimento explícito separado (LGPD Art. 11 §1º)">
                            ⚠
                          </span>
                        )}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        </Cartao>
      ))}

      {inativos.length > 0 && (
        <Cartao titulo="Autorizações encerradas" descricao="Mantidas no histórico para a sua trilha de auditoria">
          <ul className="divide-y divide-tinta-200">
            {inativos.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                <span className="text-tinta-600">{c.actorDisplay}</span>
                <span className="flex items-center gap-3">
                  <span className="text-tinta-400">
                    {c.revokedAt ? `revogado em ${formatarData(c.revokedAt)}` : 'inativo'}
                  </span>
                  <Etiqueta>{c.status === 'REVOKED' ? 'Revogado' : 'Inativo'}</Etiqueta>
                </span>
              </li>
            ))}
          </ul>
        </Cartao>
      )}

      {revogar.isError && <Erro erro={revogar.error} />}
      {alternarCategoria.isError && <Erro erro={alternarCategoria.error} />}
    </div>
  );
}
