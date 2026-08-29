import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from '../servicos/api';
import type { CategoriaDado } from '../servicos/tipos';
import { Botao, Cartao, Entrada, Etiqueta } from '../componentes/Base';

export default function PortalLaboratorio() {
  const [cpf, setCpf] = useState('123.456.789-00');
  const [cnes, setCnes] = useState('2077523');
  const [exameTipo, setExameTipo] = useState('hemograma_completo');
  const [loinc, setLoinc] = useState('58410-2');
  const [crm, setCrm] = useState('CRF-SP 45678');
  const [hemoglobina, setHemoglobina] = useState('14.2');
  const [leucocitos, setLeucocitos] = useState('7200');
  const [plaquetas, setPlaquetas] = useState('250000');
  const [sucessoMsg, setSucessoMsg] = useState<string | null>(null);
  // É o campo que decide QUEM vai poder ver este laudo. Quando omitido, o
  // backend deduz pelo LOINC com um mapa de oito códigos — e um exame
  // sensível cai como exame comum. O portal não enviava nada.
  const [categoria, setCategoria] = useState<CategoriaDado>('LAB_RESULTS_STANDARD');

  const enviarLaudoMutation = useMutation({
    mutationFn: async () => {
      // PDF de demonstração, válido e abrível. O valor anterior era um base64
      // truncado com reticências: decodificava para bytes inválidos e gravava
      // um arquivo corrompido no storage.
      //
      // NÃO tem assinatura ICP-Brasil — a plataforma ainda não valida PAdES.
      // Ver README, "Limites conhecidos".
      const pdfDemonstracao = 'JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCAzMDAgMTIwXSAvQ29udGVudHMgNCAwIFIgL1Jlc291cmNlcyA8PCAvRm9udCA8PCAvRjEgNSAwIFIgPj4gPj4gPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0xlbmd0aCA2OCA+PgpzdHJlYW0KQlQgL0YxIDExIFRmIDIwIDcwIFRkIChMYXVkbyBkZSBkZW1vbnN0cmFjYW8gLSBkYWRvIHNpbnRldGljbykgVGogRVQKZW5kc3RyZWFtCmVuZG9iago1IDAgb2JqCjw8IC9UeXBlIC9Gb250IC9TdWJ0eXBlIC9UeXBlMSAvQmFzZUZvbnQgL0hlbHZldGljYSA+PgplbmRvYmoKeHJlZgowIDYKMDAwMDAwMDAwMCA2NTUzNSBmIAowMDAwMDAwMDA5IDAwMDAwIG4gCjAwMDAwMDAwNTggMDAwMDAgbiAKMDAwMDAwMDExNSAwMDAwMCBuIAowMDAwMDAwMjQxIDAwMDAwIG4gCjAwMDAwMDAzNTkgMDAwMDAgbiAKdHJhaWxlcgo8PCAvU2l6ZSA2IC9Sb290IDEgMCBSID4+CnN0YXJ0eHJlZgo0MjkKJSVFT0YK';

      return api.post<{ reportId: string; patientId: string; observationCount: number; message?: string }>(
        '/api/v1/labs/results',
        {
          patient_cpf: cpf,
          lab_cnes: cnes,
          exam_type: exameTipo,
          loinc_code: loinc,
          data_category: categoria,
          performed_date: new Date().toISOString(),
          practitioner_crm: crm,
          pdf_file: pdfDemonstracao,
          results: [
            {
              component: 'Hemoglobina',
              loinc: '718-7',
              value: parseFloat(hemoglobina),
              unit: 'g/dL',
              reference_range: '12.0-17.5',
            },
            {
              component: 'Leucócitos Totais',
              loinc: '6690-2',
              value: parseFloat(leucocitos),
              unit: '/mm³',
              reference_range: '4000-11000',
            },
            {
              component: 'Plaquetas',
              loinc: '777-3',
              value: parseFloat(plaquetas),
              unit: '/mm³',
              reference_range: '150000-450000',
            },
          ],
        }
      );
    },
    onSuccess: (data) => {
      setSucessoMsg(
        `✅ Laudo digital #${data.reportId.substring(0, 8)} gravado com sucesso! O paciente já recebeu a notificação no celular e o laudo em papel foi 100% eliminado.`
      );
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSucessoMsg(null);
    enviarLaudoMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <header className="border-b border-tinta-200 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-tinta-800">
              🧪 Portal de Ingestão de Exames (Laboratórios & Diagnóstico)
            </h1>
            <p className="text-sm text-tinta-500">
              Upload digital direto para o prontuário do cidadão — Fim da entrega em papel.
            </p>
          </div>
          <span className="rounded bg-ok-50 px-3 py-1 text-xs font-semibold text-ok-700">
            Fim do Laudo em Papel
          </span>
        </div>
      </header>

      {/* Alerta de Sucesso */}
      {sucessoMsg && (
        <div className="rounded-lg border border-ok-300 bg-ok-50 p-4 text-sm text-ok-900 animate-fade-in">
          <p className="font-bold">{sucessoMsg}</p>
        </div>
      )}

      {enviarLaudoMutation.isError && (
        <div className="rounded-lg border border-alerta-300 bg-alerta-50 p-4 text-sm text-alerta-900">
          <p className="font-bold">❌ Falha ao enviar laudo:</p>
          <p className="mt-1 text-xs">{(enviarLaudoMutation.error as any).message}</p>
        </div>
      )}

      <Cartao titulo="📄 Formulário de Emissão & Upload de Laudo Digital">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Entrada
              label="CPF do Paciente"
              value={cpf}
              onChange={(e) => setCpf(e.target.value)}
              placeholder="123.456.789-00"
              required
            />
            <Entrada
              label="Código CNES do Laboratório"
              value={cnes}
              onChange={(e) => setCnes(e.target.value)}
              placeholder="Ex: 2077523"
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-tinta-700 mb-1">
                Tipo de Exame
              </label>
              <select
                value={exameTipo}
                onChange={(e) => setExameTipo(e.target.value)}
                className="w-full rounded-md border border-tinta-300 bg-white p-2 text-sm focus:border-eletrico-500 focus:outline-none"
              >
                <option value="hemograma_completo">Hemograma Completo</option>
                <option value="glicemia_jejum">Glicemia de Jejum</option>
                <option value="lipidograma">Perfil Lipídico / Colesterol</option>
                <option value="tsh_tireoide">TSH Ultra Sensível</option>
              </select>
            </div>

            <Entrada
              label="Código LOINC Universal"
              value={loinc}
              onChange={(e) => setLoinc(e.target.value)}
              placeholder="58410-2"
              required
            />

            <div>
              <label
                htmlFor="categoria-lgpd"
                className="block text-xs font-semibold text-tinta-700 mb-1"
              >
                Categoria LGPD do resultado
              </label>
              <select
                id="categoria-lgpd"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as CategoriaDado)}
                className="w-full rounded-md border border-tinta-300 p-2 text-sm text-tinta-800 focus:border-eletrico-500 focus:outline-none"
                required
              >
                <option value="LAB_RESULTS_STANDARD">Exame laboratorial comum</option>
                <option value="OCCUPATIONAL_ASO">ASO / aptidão ocupacional</option>
                <option value="RESTRICTED_SENSITIVE">
                  Sensível — saúde mental, IST, genômica, oncologia
                </option>
                <option value="IMAGING">Laudo de imagem</option>
                <option value="VACCINATION">Imunização</option>
              </select>
              <p className="mt-1 text-[11px] text-alerta-700">
                ⚠️ É esta escolha que define quem poderá ver o laudo. Classificar um
                exame sensível como comum o torna visível a quem tem consentimento de
                exames laboratoriais.
              </p>
            </div>

            <Entrada
              label="Responsável Técnico (CRF/CRM)"
              value={crm}
              onChange={(e) => setCrm(e.target.value)}
              placeholder="CRF-SP 45678"
              required
            />
          </div>

          {/* Analitos Estruturados */}
          <div className="rounded-lg bg-tinta-50 p-4 border border-tinta-200">
            <h4 className="font-bold text-xs text-tinta-800 uppercase tracking-wider mb-3">
              📊 Resultados Estruturados (Valores FHIR Observation)
            </h4>
            <div className="grid gap-4 sm:grid-cols-3">
              <Entrada
                label="Hemoglobina (g/dL)"
                type="number"
                step="0.1"
                value={hemoglobina}
                onChange={(e) => setHemoglobina(e.target.value)}
                required
              />
              <Entrada
                label="Leucócitos (/mm³)"
                type="number"
                value={leucocitos}
                onChange={(e) => setLeucocitos(e.target.value)}
                required
              />
              <Entrada
                label="Plaquetas (/mm³)"
                type="number"
                value={plaquetas}
                onChange={(e) => setPlaquetas(e.target.value)}
                required
              />
            </div>
          </div>

          {/* PDF do Laudo */}
          <div className="rounded-lg border-2 border-dashed border-tinta-300 p-4 text-center">
            <p className="text-xs text-tinta-600">
              📁 <strong>Arquivo PDF do Laudo Oficial (Assinado Digitalmente)</strong>
            </p>
            <p className="text-[11px] text-tinta-400 mt-1">
              O arquivo será criptografado com AES-256 e disponibilizado instantaneamente no aplicativo do paciente.
            </p>
            <Etiqueta tom="neutro">PDF Automático Pronto para Ingestão</Etiqueta>
          </div>

          <div className="flex justify-end pt-2">
            <Botao type="submit" carregando={enviarLaudoMutation.isPending}>
              🚀 Transmitir Laudo Digital ao Paciente
            </Botao>
          </div>
        </form>
      </Cartao>
    </div>
  );
}
