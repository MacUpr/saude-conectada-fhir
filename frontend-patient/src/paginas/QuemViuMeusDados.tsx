import { useQuery } from '@tanstack/react-query';
import { api } from '../servicos/api';
import type { EventoAuditoria } from '../servicos/tipos';
import { Cartao, Carregando, Erro, Etiqueta, Vazio, formatarDataHora } from '../componentes/Base';

const TOM_POR_DESFECHO = {
  SUCCESS: 'ok',
  MINOR_FAILURE: 'alerta',
  SERIOUS_FAILURE: 'critico',
  MAJOR_FAILURE: 'critico',
} as const;

const ROTULO_POR_DESFECHO = {
  SUCCESS: 'Acesso autorizado',
  MINOR_FAILURE: 'Acesso NEGADO',
  SERIOUS_FAILURE: 'Emergência (break-the-glass)',
  MAJOR_FAILURE: 'Falha grave',
} as const;

const NOME_AGENTE: Record<string, string> = {
  PATIENT: 'Você',
  PRACTITIONER: 'Profissional de saúde',
  ORGANIZATION: 'Estabelecimento',
  SYSTEM: 'Sistema',
};

/**
 * Transparência da LGPD (Art. 9º). Mostra também as tentativas NEGADAS —
 * saber quem tentou e não conseguiu é parte do direito de informação.
 */
export default function QuemViuMeusDados() {
  const auditoria = useQuery({
    queryKey: ['auditoria'],
    queryFn: () => api.get<EventoAuditoria[]>('/api/v1/portal/access-history?limit=100'),
  });

  if (auditoria.isLoading) return <Carregando que="o histórico de acessos" />;
  if (auditoria.isError) return <Erro erro={auditoria.error} />;

  const eventos = auditoria.data ?? [];
  const negados = eventos.filter((e) => e.outcomeCode !== 'SUCCESS').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-tinta-800">Quem viu meus dados?</h1>
        <p className="mt-1 text-sm text-tinta-600">
          Todo acesso aos seus dados de saúde deixa registro — inclusive os que foram bloqueados.
        </p>
      </div>

      {negados > 0 && (
        <Cartao destaque="alerta">
          <p className="text-sm text-tinta-800">
            <strong className="font-semibold">{negados}</strong> tentativa(s) de acesso foram
            bloqueadas pelas suas regras de consentimento.
          </p>
        </Cartao>
      )}

      {eventos.length === 0 && <Vazio>Ninguém acessou seus dados ainda.</Vazio>}

      <ol className="space-y-3">
        {eventos.map((e) => (
          <li key={e.id}>
            <Cartao destaque={e.outcomeCode === 'SUCCESS' ? 'neutro' : TOM_POR_DESFECHO[e.outcomeCode]}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <time className="text-sm text-tinta-400 tabular-nums">{formatarDataHora(e.recorded)}</time>
                <Etiqueta tom={TOM_POR_DESFECHO[e.outcomeCode]}>
                  {ROTULO_POR_DESFECHO[e.outcomeCode]}
                </Etiqueta>
              </div>

              <p className="mt-2 font-medium text-tinta-800">
                {NOME_AGENTE[e.agentType] ?? e.agentType}
                {e.agentDisplay && e.agentDisplay !== e.agentId && ` — ${e.agentDisplay}`}
              </p>

              <dl className="mt-1 space-y-0.5 text-sm text-tinta-600">
                {e.entityType && (
                  <div className="flex gap-2">
                    <dt className="text-tinta-400">Recurso:</dt>
                    <dd>{e.entityType}</dd>
                  </div>
                )}
                {e.outcomeDesc && (
                  <div className="flex gap-2">
                    <dt className="text-tinta-400">Motivo:</dt>
                    <dd>{e.outcomeDesc}</dd>
                  </div>
                )}
                {e.consentId && (
                  <div className="flex gap-2">
                    <dt className="text-tinta-400">Autorizado por:</dt>
                    <dd className="font-mono text-xs">{e.consentId}</dd>
                  </div>
                )}
              </dl>
            </Cartao>
          </li>
        ))}
      </ol>
    </div>
  );
}
