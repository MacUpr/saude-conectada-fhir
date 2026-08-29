import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../servicos/api';
import type { Agendamento, Organizacao, Vaga } from '../servicos/tipos';
import { Botao, Cartao, Carregando, Erro, Etiqueta, Vazio, formatarDataHora } from '../componentes/Base';

const TOM_STATUS: Record<string, 'ok' | 'alerta' | 'critico' | 'neutro'> = {
  BOOKED: 'ok',
  ARRIVED: 'ok',
  FULFILLED: 'neutro',
  CANCELLED: 'critico',
  NOSHOW: 'critico',
};

function emIso(dias: number) {
  return new Date(Date.now() + dias * 86_400_000).toISOString();
}

export default function Agendamentos() {
  const qc = useQueryClient();
  const [organizacaoId, setOrganizacaoId] = useState('');

  const organizacoes = useQuery({
    queryKey: ['organizacoes'],
    queryFn: () => api.get<Organizacao[]>('/api/v1/patients/organizations'),
  });

  const meus = useQuery({
    queryKey: ['agendamentos'],
    queryFn: () => api.get<Agendamento[]>('/api/v1/scheduling/appointments'),
  });

  const vagas = useQuery({
    queryKey: ['vagas', organizacaoId],
    queryFn: () => {
      const p = new URLSearchParams({ dateFrom: emIso(0), dateTo: emIso(60) });
      if (organizacaoId) p.set('organizationId', organizacaoId);
      return api.get<Vaga[]>(`/api/v1/scheduling/slots?${p}`);
    },
  });

  const invalidar = () => {
    qc.invalidateQueries({ queryKey: ['agendamentos'] });
    qc.invalidateQueries({ queryKey: ['vagas'] });
    qc.invalidateQueries({ queryKey: ['resumo'] });
  };

  const agendar = useMutation({
    mutationFn: (vaga: Vaga) =>
      api.post('/api/v1/scheduling/appointments', {
        slotId: vaga.id,
        serviceType: vaga.serviceType ?? vaga.schedule?.serviceType ?? 'CONSULTATION',
        serviceCategory: 'SUS',
      }),
    onSuccess: invalidar,
  });

  const cancelar = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/scheduling/appointments/${id}`),
    onSuccess: invalidar,
  });

  const nomeDaOrganizacao = (id: string) =>
    organizacoes.data?.find((o) => o.id === id)?.name ?? id;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-tinta-800">Agendamentos</h1>
        <p className="mt-1 text-sm text-tinta-600">
          UBS, hospital e laboratório num só lugar.
        </p>
      </div>

      <Cartao titulo="Minhas consultas">
        {meus.isLoading && <Carregando que="seus agendamentos" />}
        {meus.isError && <Erro erro={meus.error} />}
        {meus.data?.length === 0 && <Vazio>Você não tem consultas agendadas.</Vazio>}

        <ul className="divide-y divide-tinta-200">
          {meus.data?.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium text-tinta-800">{formatarDataHora(a.scheduledStart)}</p>
                <p className="text-sm text-tinta-600">
                  {a.serviceType} · {a.serviceCategory}
                  {a.description ? ` · ${a.description}` : ''}
                </p>
                {a.qrCode && a.status === 'BOOKED' && (
                  <p className="mt-1 font-mono text-xs text-tinta-400">
                    Código de check-in: {a.qrCode}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <Etiqueta tom={TOM_STATUS[a.status] ?? 'neutro'}>{a.status}</Etiqueta>
                {a.status === 'BOOKED' && (
                  <Botao variante="secundario" onClick={() => cancelar.mutate(a.id)} disabled={cancelar.isPending}>
                    Cancelar
                  </Botao>
                )}
              </div>
            </li>
          ))}
        </ul>
        {cancelar.isError && <div className="mt-3"><Erro erro={cancelar.error} /></div>}
      </Cartao>

      <Cartao
        titulo="Buscar vagas"
        descricao="Próximos 60 dias"
        acoes={
          <select
            aria-label="Filtrar por estabelecimento"
            value={organizacaoId}
            onChange={(e) => setOrganizacaoId(e.target.value)}
            className="rounded-md border border-tinta-200 bg-white px-3 py-2 text-sm text-tinta-800"
          >
            <option value="">Todos os estabelecimentos</option>
            {organizacoes.data
              ?.filter((o) => o.type !== 'EMPLOYER')
              .map((o) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
          </select>
        }
      >
        {vagas.isLoading && <Carregando que="as vagas disponíveis" />}
        {vagas.isError && <Erro erro={vagas.error} />}
        {vagas.data?.length === 0 && <Vazio>Nenhuma vaga livre no período.</Vazio>}

        <ul className="grid gap-2 sm:grid-cols-2">
          {vagas.data?.map((v) => (
            <li
              key={v.id}
              className="flex items-center justify-between gap-3 rounded-md border border-tinta-200 p-3"
            >
              <div>
                <p className="text-sm font-medium text-tinta-800">{formatarDataHora(v.start)}</p>
                <p className="text-xs text-tinta-600">
                  {nomeDaOrganizacao(v.organizationId)} · {v.serviceType}
                </p>
              </div>
              <Botao onClick={() => agendar.mutate(v)} disabled={agendar.isPending}>
                Agendar
              </Botao>
            </li>
          ))}
        </ul>
        {agendar.isError && <div className="mt-3"><Erro erro={agendar.error} /></div>}
      </Cartao>
    </div>
  );
}
