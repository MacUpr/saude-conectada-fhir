import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../servicos/api';
import type { ItemLinhaDoTempo, Resumo } from '../servicos/tipos';
import { Cartao, Carregando, Erro, Etiqueta, Vazio, formatarData } from '../componentes/Base';

function Indicador({ rotulo, valor }: { rotulo: string; valor: number | string }) {
  return (
    <div className="rounded-lg border border-tinta-200 bg-white p-4">
      <p className="text-2xl font-semibold text-tinta-800 tabular-nums">{valor}</p>
      <p className="mt-0.5 text-sm text-tinta-600">{rotulo}</p>
    </div>
  );
}

export default function MinhaSaude() {
  const resumo = useQuery({ queryKey: ['resumo'], queryFn: () => api.get<Resumo>('/api/v1/portal/summary') });
  const linha = useQuery({
    queryKey: ['linha-do-tempo'],
    queryFn: () => api.get<ItemLinhaDoTempo[]>('/api/v1/portal/timeline'),
  });

  if (resumo.isError) return <Erro erro={resumo.error} />;

  return (
    <div className="space-y-6">
      {resumo.isLoading ? (
        <Carregando que="seu resumo" />
      ) : (
        <>
          <div>
            <h1 className="text-2xl font-semibold text-tinta-800">
              Olá, {resumo.data?.patient.fullName.split(' ')[0]}
            </h1>
            <p className="mt-1 text-sm text-tinta-600">
              CNS {resumo.data?.patient.cns} · seus dados, sob seu controle.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Indicador rotulo="Exames disponíveis" valor={resumo.data?.totalReports ?? 0} />
            <Indicador rotulo="Consultas agendadas" valor={resumo.data?.upcomingAppointments ?? 0} />
            <Indicador rotulo="Autorizações ativas" valor={resumo.data?.activeConsents ?? 0} />
          </div>
        </>
      )}

      <Cartao titulo="Linha do tempo" descricao="Exames e consultas em ordem cronológica">
        {linha.isLoading && <Carregando que="sua linha do tempo" />}
        {linha.isError && <Erro erro={linha.error} />}
        {linha.data?.length === 0 && <Vazio>Nada registrado ainda.</Vazio>}

        <ol className="divide-y divide-tinta-200">
          {linha.data?.map((item) => (
            <li key={`${item.type}-${item.id}`} className="flex items-center gap-4 py-3">
              <time className="w-24 shrink-0 text-sm text-tinta-400 tabular-nums">
                {formatarData(item.date)}
              </time>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-tinta-800">{item.title}</p>
                <p className="truncate text-sm text-tinta-600">{item.description}</p>
              </div>
              <Etiqueta tom={item.type === 'DIAGNOSTIC_REPORT' ? 'agua' : 'eletrico'}>
                {item.type === 'DIAGNOSTIC_REPORT' ? 'Exame' : 'Consulta'}
              </Etiqueta>
              {item.type === 'DIAGNOSTIC_REPORT' && (
                <Link
                  to={`/exames/${item.id}`}
                  className="shrink-0 text-sm font-medium text-eletrico-500 hover:underline"
                >
                  Ver laudo
                </Link>
              )}
            </li>
          ))}
        </ol>
      </Cartao>
    </div>
  );
}
