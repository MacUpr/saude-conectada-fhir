import { DataCategory, PurposeOfUse } from '../src/modules/consent/consent.policies.js';
import { Role } from '../src/modules/auth/roles.js';

/**
 * Cenário sintético do gabarito. Os identificadores são os mesmos de
 * `prisma/seed.ts` e de `VERDADE_BASE.md`.
 */

export const ATORES = {
  paciente: { id: 'pac-ana', cpf: '52998224725', cns: '700000000000005', nome: 'Ana Souza' },
  hospital: { id: 'org-hosp', cnes: '2345678', nome: 'Hospital Santa Casa' },
  laboratorio: { id: 'org-lab', cnes: '1234567', nome: 'Laboratório Vida' },
  ubs: { id: 'org-ubs', cnes: '3456789', nome: 'UBS Vila Maria' },
  empregador: { id: 'org-emp', cnes: '9999999', nome: 'TechCorp Ltda' },
  medica: { id: 'prac-maria', cpf: '11144477735', nome: 'Dra. Maria Silva' },
} as const;

const DIA = 24 * 60 * 60 * 1000;
export const ONTEM = new Date(Date.now() - DIA);
export const AMANHA = new Date(Date.now() + DIA);
export const ANO_PASSADO = new Date(Date.now() - 365 * DIA);
export const PROXIMO_ANO = new Date(Date.now() + 365 * DIA);

export interface ConsentimentoFixture {
  id: string;
  patientId: string;
  status: 'ACTIVE' | 'INACTIVE' | 'REVOKED';
  scope: string;
  actorType: 'ORGANIZATION' | 'PRACTITIONER' | 'CATEGORY';
  actorId: string;
  actorDisplay: string;
  dataCategories: string[];
  purposes: string[];
  provisionType: 'PERMIT' | 'DENY';
  periodStart: Date;
  periodEnd: Date | null;
}

/**
 * ORDEM DELIBERADA: a negação vem ANTES do permit que ela contradiz.
 * Um motor que aplique as provisões na ordem de leitura do banco erra o
 * caso D3 — era exatamente o defeito B4.
 */
export const CONSENTIMENTOS_ANA: ConsentimentoFixture[] = [
  {
    id: 'cons-deny-mental',
    patientId: ATORES.paciente.id,
    status: 'ACTIVE',
    scope: 'patient-privacy',
    actorType: 'ORGANIZATION',
    actorId: ATORES.hospital.id,
    actorDisplay: ATORES.hospital.nome,
    dataCategories: [DataCategory.RESTRICTED_SENSITIVE],
    purposes: [PurposeOfUse.TREAT],
    provisionType: 'DENY',
    periodStart: ANO_PASSADO,
    periodEnd: null,
  },
  {
    id: 'cons-hosp',
    patientId: ATORES.paciente.id,
    status: 'ACTIVE',
    scope: 'patient-privacy',
    actorType: 'ORGANIZATION',
    actorId: ATORES.hospital.id,
    actorDisplay: ATORES.hospital.nome,
    dataCategories: [
      DataCategory.GENERAL_HEALTH,
      DataCategory.LAB_RESULTS_STANDARD,
      DataCategory.IMAGING,
      DataCategory.RESTRICTED_SENSITIVE,
    ],
    purposes: [PurposeOfUse.TREAT],
    provisionType: 'PERMIT',
    periodStart: ANO_PASSADO,
    periodEnd: null,
  },
  {
    id: 'cons-emp',
    patientId: ATORES.paciente.id,
    status: 'ACTIVE',
    scope: 'patient-privacy',
    actorType: 'ORGANIZATION',
    actorId: ATORES.empregador.id,
    actorDisplay: ATORES.empregador.nome,
    dataCategories: [DataCategory.OCCUPATIONAL_ASO],
    purposes: [PurposeOfUse.ETR],
    provisionType: 'PERMIT',
    periodStart: ANO_PASSADO,
    periodEnd: PROXIMO_ANO,
  },
  {
    id: 'cons-ubs-expirado',
    patientId: ATORES.paciente.id,
    status: 'ACTIVE',
    scope: 'patient-privacy',
    actorType: 'ORGANIZATION',
    actorId: ATORES.ubs.id,
    actorDisplay: ATORES.ubs.nome,
    dataCategories: [DataCategory.GENERAL_HEALTH],
    purposes: [PurposeOfUse.TREAT],
    provisionType: 'PERMIT',
    periodStart: ANO_PASSADO,
    periodEnd: ONTEM,
  },
  {
    id: 'cons-lab-revogado',
    patientId: ATORES.paciente.id,
    status: 'REVOKED',
    scope: 'patient-privacy',
    actorType: 'ORGANIZATION',
    actorId: ATORES.laboratorio.id,
    actorDisplay: ATORES.laboratorio.nome,
    dataCategories: [DataCategory.LAB_RESULTS_STANDARD],
    purposes: [PurposeOfUse.TREAT],
    provisionType: 'PERMIT',
    periodStart: ANO_PASSADO,
    periodEnd: null,
  },
  {
    id: 'cons-futuro',
    patientId: ATORES.paciente.id,
    status: 'ACTIVE',
    scope: 'patient-privacy',
    actorType: 'ORGANIZATION',
    actorId: ATORES.ubs.id,
    actorDisplay: ATORES.ubs.nome,
    dataCategories: [DataCategory.IMAGING],
    purposes: [PurposeOfUse.TREAT],
    provisionType: 'PERMIT',
    periodStart: AMANHA,
    periodEnd: null,
  },
];

/** Os quatro laudos de Ana, cada um com seu rótulo LGPD. */
export const LAUDOS_ANA = [
  { id: 'rep-hemograma', resourceType: 'DiagnosticReport', dataCategory: DataCategory.LAB_RESULTS_STANDARD },
  { id: 'rep-aso', resourceType: 'DiagnosticReport', dataCategory: DataCategory.OCCUPATIONAL_ASO },
  { id: 'rep-mental', resourceType: 'DiagnosticReport', dataCategory: DataCategory.RESTRICTED_SENSITIVE },
  { id: 'rep-raiox', resourceType: 'DiagnosticReport', dataCategory: DataCategory.IMAGING },
];

/** Requerentes usados na matriz. */
export const REQUERENTES = {
  hospital: { id: ATORES.hospital.id, role: Role.ORGANIZATION_ADMIN, organizationId: ATORES.hospital.id },
  medica: { id: ATORES.medica.id, role: Role.PRACTITIONER, organizationId: ATORES.hospital.id },
  empregador: { id: ATORES.empregador.id, role: Role.EMPLOYER, organizationId: ATORES.empregador.id },
  laboratorio: { id: ATORES.laboratorio.id, role: Role.LAB_TECHNICIAN, organizationId: ATORES.laboratorio.id },
  ubs: { id: ATORES.ubs.id, role: Role.ORGANIZATION_ADMIN, organizationId: ATORES.ubs.id },
  desconhecido: { id: 'prac-fantasma', role: Role.PRACTITIONER, organizationId: 'org-fantasma' },
} as const;
