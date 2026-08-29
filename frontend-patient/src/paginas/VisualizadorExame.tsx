import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { api, ErroApi } from '../servicos/api';
import type { Laudo, Observacao } from '../servicos/tipos';
import {
  Botao, Cartao, Carregando, Erro, Etiqueta, Vazio,
  NOME_CATEGORIA, formatarData,
} from '../componentes/Base';

/** Fora da faixa de referência? Só decide quando há faixa e valor numérico. */
function foraDaFaixa(o: Observacao): boolean {
  if (o.valueQuantity === null) return false;
  if (o.referenceRangeLow !== null && o.valueQuantity < o.referenceRangeLow) return true;
  if (o.referenceRangeHigh !== null && o.valueQuantity > o.referenceRangeHigh) return true;
  return false;
}

export default function VisualizadorExame() {
  const { id } = useParams<{ id: string }>();
  const [erroPdf, setErroPdf] = useState<unknown>(null);

  const laudo = useQuery({
    queryKey: ['laudo', id],
    queryFn: () => api.get<Laudo>(`/api/v1/labs/reports/${id}`),
    enabled: !!id,
  });

  async function abrirPdf() {
    setErroPdf(null);
    try {
      const { url } = await api.get<{ url: string }>(`/api/v1/labs/reports/${id}/pdf`);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (e) {
      setErroPdf(e instanceof ErroApi && e.status === 404
        ? new Error('Este exame não tem laudo em PDF anexado.')
        : e);
    }
  }

  if (laudo.isLoading) return <Carregando que="o laudo" />;
  if (laudo.isError) return <Erro erro={laudo.error} />;
  if (!laudo.data) return <Vazio>Laudo não encontrado.</Vazio>;

  const l = laudo.data;

  return (
    <div className="space-y-6">
      <Link to="/" className="text-sm font-medium text-eletrico-500 hover:underline">
        ← Voltar para Minha Saúde
      </Link>

      <Cartao
        titulo={l.title}
        descricao={
          <>
            Realizado em {formatarData(l.performedAt)} · liberado em {formatarData(l.issuedAt)} ·
            LOINC {l.loincCode}
          </>
        }
        acoes={<Botao variante="secundario" onClick={abrirPdf}>Abrir laudo em PDF</Botao>}
      >
        <div className="flex flex-wrap gap-2">
          <Etiqueta tom="agua">{NOME_CATEGORIA[l.dataCategory] ?? l.dataCategory}</Etiqueta>
          <Etiqueta>{l.status}</Etiqueta>
        </div>

        {l.conclusion && (
          <p className="mt-4 rounded-md bg-tinta-50 p-3 text-sm text-tinta-800">{l.conclusion}</p>
        )}

        {erroPdf ? <div className="mt-4"><Erro erro={erroPdf} /></div> : null}
      </Cartao>

      <Cartao titulo="Resultados" descricao="Valores medidos e faixa de referência">
        {l.observations.length === 0 ? (
          <Vazio>Este exame não tem valores estruturados — consulte o PDF.</Vazio>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-tinta-200 text-left text-tinta-600">
                  <th className="pb-2 pr-4 font-medium">Componente</th>
                  <th className="pb-2 pr-4 font-medium">Resultado</th>
                  <th className="pb-2 pr-4 font-medium">Faixa de referência</th>
                  <th className="pb-2 font-medium">LOINC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-tinta-200">
                {l.observations.map((o) => {
                  const alterado = foraDaFaixa(o);
                  return (
                    <tr key={o.id}>
                      <td className="py-2 pr-4 text-tinta-800">{o.component}</td>
                      <td className={`py-2 pr-4 tabular-nums ${alterado ? 'font-semibold text-critico-700' : 'text-tinta-800'}`}>
                        {o.valueQuantity ?? o.valueString ?? '—'} {o.unit}
                        {alterado && <Etiqueta tom="critico">fora da faixa</Etiqueta>}
                      </td>
                      <td className="py-2 pr-4 text-tinta-400 tabular-nums">
                        {o.referenceRangeLow !== null && o.referenceRangeHigh !== null
                          ? `${o.referenceRangeLow} – ${o.referenceRangeHigh} ${o.unit ?? ''}`
                          : '—'}
                      </td>
                      <td className="py-2 font-mono text-xs text-tinta-400">{o.loincCode}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-4 text-xs text-tinta-400">
          A marcação "fora da faixa" é calculada pelo app a partir da faixa enviada pelo
          laboratório. Não substitui a leitura de um profissional.
        </p>
      </Cartao>
    </div>
  );
}
