/** Tipos das respostas da API de conveniência (`/api/v1/...`). */

export type CategoriaDado =
  | 'GENERAL_HEALTH'
  | 'LAB_RESULTS_STANDARD'
  | 'OCCUPATIONAL_ASO'
  | 'IMAGING'
  | 'RESTRICTED_SENSITIVE'
  | 'PRESCRIPTION'
  | 'VACCINATION';

export type Finalidade = 'TREAT' | 'EMERGENCY' | 'ETR' | 'PAY' | 'RESEARCH';

export interface Consentimento {
  id: string;
  status: 'ACTIVE' | 'INACTIVE' | 'REVOKED';
  actorType: 'ORGANIZATION' | 'PRACTITIONER' | 'CATEGORY';
  actorId: string;
  actorDisplay: string;
  dataCategories: CategoriaDado[];
  purposes: Finalidade[];
  provisionType: 'PERMIT' | 'DENY';
  periodStart: string;
  periodEnd: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface Observacao {
  id: string;
  component: string;
  loincCode: string;
  valueQuantity: number | null;
  valueString: string | null;
  unit: string | null;
  referenceRangeLow: number | null;
  referenceRangeHigh: number | null;
  interpretation: string | null;
}

export interface Laudo {
  id: string;
  status: string;
  title: string;
  category: string;
  dataCategory: CategoriaDado;
  loincCode: string;
  conclusion: string | null;
  performedAt: string;
  issuedAt: string;
  observations: Observacao[];
}

export interface ItemLinhaDoTempo {
  id: string;
  type: 'DIAGNOSTIC_REPORT' | 'APPOINTMENT' | 'IMMUNIZATION';
  date: string;
  title: string;
  description: string;
  status: string;
}

export interface Resumo {
  patient: { id: string; fullName: string; cpf: string; cns: string };
  totalReports: number;
  upcomingAppointments: number;
  activeConsents: number;
}

export interface EventoAuditoria {
  id: string;
  type: string;
  subtype: string;
  action: string;
  recorded: string;
  outcomeCode: 'SUCCESS' | 'MINOR_FAILURE' | 'SERIOUS_FAILURE' | 'MAJOR_FAILURE';
  outcomeDesc: string | null;
  agentType: string;
  agentId: string;
  agentDisplay: string;
  agentOrganizationId: string | null;
  entityType: string | null;
  consentId: string | null;
}

export interface Vaga {
  id: string;
  start: string;
  end: string;
  status: string;
  serviceType: string;
  organizationId: string;
  schedule?: { organizationId: string; serviceType: string };
}

export interface Agendamento {
  id: string;
  status: string;
  serviceType: string;
  serviceCategory: string;
  specialty: string | null;
  description: string | null;
  qrCode: string | null;
  scheduledStart: string;
  scheduledEnd: string;
}

export interface Organizacao {
  id: string;
  name: string;
  cnes: string;
  type: 'HOSPITAL' | 'UBS' | 'LABORATORY' | 'EMPLOYER' | 'CLINIC';
}

export interface Notificacao {
  id: string;
  type: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}
