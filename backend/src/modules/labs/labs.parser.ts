import { z } from 'zod';
import { DataCategory } from '../consent/consent.policies.js';

export const RawLabPayloadSchema = z.object({
  patient_cpf: z.string(),
  lab_cnes: z.string(),
  exam_type: z.string(),
  loinc_code: z.string(),
  results: z.array(z.object({
    component: z.string(),
    loinc: z.string(),
    value: z.number().or(z.string()),
    unit: z.string(),
    reference_range: z.string().optional(),
  })),
  pdf_file: z.string(),
  performed_date: z.string(),
  practitioner_crm: z.string(),
  /**
   * Categoria LGPD declarada pelo laboratório. É o rótulo que o motor de
   * consentimento usa para decidir quem vê este laudo.
   *
   * PREMISSA FRÁGIL: a classificação depende de o laboratório declarar
   * corretamente. Quando ausente, cai no mapa LOINC abaixo, que é
   * ilustrativo e cobre poucos códigos — o padrão é
   * `LAB_RESULTS_STANDARD`. Um ASO ou um exame de saúde mental enviado sem
   * `data_category` será rotulado como exame comum e ficará visível a quem
   * tem consentimento de laboratório. Ver README, "Limites conhecidos".
   */
  data_category: z.nativeEnum(DataCategory).optional(),
});

export type RawLabPayload = z.infer<typeof RawLabPayloadSchema>;

export interface ParsedLabResult {
  patientCpf: string;
  dataCategory: DataCategory;
  labCnes: string;
  examType: string;
  category: string;
  loincCode: string;
  performedDate: Date;
  practitionerCrm: string;
  pdfBase64: string;
  observations: Array<{
    component: string;
    loinc: string;
    value: number | string;
    unit: string;
    referenceRange?: string;
  }>;
}

export function mapLoincToCategory(loincCode: string): string {
  const map: Record<string, string> = {
    '58410-2': 'hemograma',
    '2345-7': 'bioquímica',
    '3094-0': 'bioquímica',
    '14959-1': 'hormônios',
  };
  return map[loincCode] || 'exames gerais';
}

/**
 * Mapa LOINC → categoria LGPD usado apenas quando o laboratório não declara
 * `data_category`. É ILUSTRATIVO e cobre um punhado de códigos; não substitui
 * a declaração da origem.
 */
const LOINC_PARA_CATEGORIA_LGPD: Record<string, DataCategory> = {
  '58410-2': DataCategory.LAB_RESULTS_STANDARD, // hemograma completo
  '2345-7': DataCategory.LAB_RESULTS_STANDARD, // glicose
  '3094-0': DataCategory.LAB_RESULTS_STANDARD, // ureia
  '14959-1': DataCategory.LAB_RESULTS_STANDARD, // microalbumina
  '11502-2': DataCategory.LAB_RESULTS_STANDARD,
  '34534-8': DataCategory.OCCUPATIONAL_ASO, // atestado de saúde ocupacional
  '75323-6': DataCategory.RESTRICTED_SENSITIVE, // condição de notificação (IST)
  '18630-4': DataCategory.IMAGING,
};

export function categoriaLgpdDoLoinc(loincCode: string): DataCategory {
  return LOINC_PARA_CATEGORIA_LGPD[loincCode] ?? DataCategory.LAB_RESULTS_STANDARD;
}

export function mapTussCode(tussCode: string): { code: string; display: string } {
  const tussMap: Record<string, string> = {
    '40304361': 'Hemograma Completo',
    '40301630': 'Glicemia de Jejum',
  };
  return {
    code: tussCode,
    display: tussMap[tussCode] || 'Procedimento TUSS',
  };
}

export function parseLabResults(payload: RawLabPayload): ParsedLabResult {
  const validated = RawLabPayloadSchema.parse(payload);
  return {
    patientCpf: validated.patient_cpf,
    dataCategory: validated.data_category ?? categoriaLgpdDoLoinc(validated.loinc_code),
    labCnes: validated.lab_cnes,
    examType: validated.exam_type,
    category: mapLoincToCategory(validated.loinc_code),
    loincCode: validated.loinc_code,
    performedDate: new Date(validated.performed_date),
    practitionerCrm: validated.practitioner_crm,
    pdfBase64: validated.pdf_file,
    observations: validated.results,
  };
}
