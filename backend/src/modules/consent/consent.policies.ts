import { Role } from '../auth/roles.js';

export enum DataCategory {
  GENERAL_HEALTH = 'GENERAL_HEALTH',
  LAB_RESULTS_STANDARD = 'LAB_RESULTS_STANDARD',
  OCCUPATIONAL_ASO = 'OCCUPATIONAL_ASO',
  IMAGING = 'IMAGING',
  RESTRICTED_SENSITIVE = 'RESTRICTED_SENSITIVE',
  PRESCRIPTION = 'PRESCRIPTION',
  VACCINATION = 'VACCINATION'
}

export enum PurposeOfUse {
  TREAT = 'TREAT',
  EMERGENCY = 'EMERGENCY',
  ETR = 'ETR',
  PAY = 'PAY',
  RESEARCH = 'RESEARCH'
}

/** Quem está pedindo acesso. Compartilhado pelo PEP e pelo PDP. */
export interface Requestor {
  /** `sub` do token, ou id da organização quando o ator é institucional. */
  id: string;
  role: Role;
  organizationId?: string;
}

export interface ConsentPolicy {
  actorId?: string;
  actorType: string;
  dataCategories: DataCategory[];
  purposes: PurposeOfUse[];
  provisionType: 'permit' | 'deny';
  periodStart?: Date;
  periodEnd?: Date;
}

export interface PolicyDecision {
  allowed: boolean;
  matchedConsentId?: string;
  filteredCategories: DataCategory[];
  reason: string;
}

// Empregadores só podem ver ASO (Atestado de Saúde Ocupacional). Regra estrita da LGPD/CLT.
export const EMPLOYER_RESTRICTED_CATEGORIES: DataCategory[] = [
  DataCategory.OCCUPATIONAL_ASO
];

// Dados sensíveis que exigem consentimento separado, explícito.
export const SENSITIVE_CATEGORIES: DataCategory[] = [
  DataCategory.RESTRICTED_SENSITIVE
];

// Categorias permitidas em cenários de emergência ("Break The Glass").
export const EMERGENCY_OVERRIDE_CATEGORIES: DataCategory[] = [
  DataCategory.GENERAL_HEALTH,
  DataCategory.LAB_RESULTS_STANDARD,
  DataCategory.PRESCRIPTION,
  DataCategory.VACCINATION,
  DataCategory.IMAGING
];

/**
 * Mapeia categoria LGPD para os tipos de recurso FHIR em que ela pode
 * aparecer.
 *
 * ATENÇÃO: isto é auxiliar de APRESENTAÇÃO, não critério de acesso. O motor
 * decide sobre `dataCategory`. Usar este mapa para autorizar era o defeito que
 * permitia ao empregador ver todos os `DiagnosticReport`: `OCCUPATIONAL_ASO` e
 * `LAB_RESULTS_STANDARD` desembocam no mesmo tipo de recurso.
 */
export function categoryToFhirResourceTypes(category: DataCategory): string[] {
  switch (category) {
    case DataCategory.GENERAL_HEALTH:
      return ['Patient', 'Encounter', 'Condition', 'Observation', 'AllergyIntolerance'];
    case DataCategory.LAB_RESULTS_STANDARD:
      return ['DiagnosticReport', 'Observation'];
    case DataCategory.OCCUPATIONAL_ASO:
      return ['DocumentReference', 'DiagnosticReport']; // Filtrado por tipo de documento em outro nível
    case DataCategory.IMAGING:
      return ['ImagingStudy', 'DiagnosticReport'];
    case DataCategory.RESTRICTED_SENSITIVE:
      return ['Condition', 'Observation', 'DocumentReference'];
    case DataCategory.PRESCRIPTION:
      return ['MedicationRequest', 'MedicationDispense'];
    case DataCategory.VACCINATION:
      return ['Immunization'];
    default:
      return [];
  }
}
