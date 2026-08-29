import prisma from '../../config/database.js';
import { z } from 'zod';
import { Role } from '../auth/roles.js';
import type { AuditAgentType } from '@prisma/client';

/**
 * Traduz o papel do requerente para o tipo de agente da trilha FHIR.
 * Antes, todo AuditEvent era gravado como `PRACTITIONER`, inclusive os do
 * próprio paciente e os do empregador — o que tornava a trilha enganosa
 * exatamente na tela que o paciente lê.
 */
export function agentTypeDoPapel(role: Role): AuditAgentType {
  switch (role) {
    case Role.PATIENT:
      return 'PATIENT';
    case Role.PRACTITIONER:
      return 'PRACTITIONER';
    case Role.SYSTEM_ADMIN:
      return 'SYSTEM';
    case Role.EMPLOYER:
    case Role.LAB_TECHNICIAN:
    case Role.ORGANIZATION_ADMIN:
      return 'ORGANIZATION';
    default:
      return 'SYSTEM';
  }
}

const AgenteSchema = {
  patientId: z.string(),
  agentId: z.string(),
  agentDisplay: z.string().optional(),
  agentType: z.custom<AuditAgentType>().optional(),
  agentOrganizationId: z.string().optional(),
  entityType: z.string().optional(),
  entityId: z.string().optional(),
};

export const LogAccessSchema = z.object({
  ...AgenteSchema,
  action: z.enum(['CREATE', 'READ', 'UPDATE', 'DELETE', 'SEARCH']),
  sourceIp: z.string().optional(),
  userAgent: z.string().optional(),
});

export const LogConsentChangeSchema = z.object({
  ...AgenteSchema,
  action: z.enum(['CREATE', 'UPDATE', 'DELETE']),
  consentId: z.string(),
});

export const LogEmergencySchema = z.object({
  ...AgenteSchema,
  reason: z.string(),
});

export const LogDeniedSchema = z.object({
  ...AgenteSchema,
  reason: z.string(),
});

export type LogAccessParams = z.infer<typeof LogAccessSchema>;
export type LogConsentChangeParams = z.infer<typeof LogConsentChangeSchema>;
export type LogEmergencyParams = z.infer<typeof LogEmergencySchema>;
export type LogDeniedParams = z.infer<typeof LogDeniedSchema>;

export class AuditService {
  async logAccess(params: LogAccessParams): Promise<void> {
    await prisma.auditEvent.create({
      data: {
        type: 'rest',
        subtype: 'access-granted',
        action: params.action,
        outcomeCode: 'SUCCESS',
        outcomeDesc: 'Acesso autorizado',
        agentType: params.agentType ?? 'SYSTEM',
        agentId: params.agentId,
        agentDisplay: params.agentDisplay || params.agentId,
        agentOrganizationId: params.agentOrganizationId,
        entityType: params.entityType,
        entityId: params.entityId,
        patientId: params.patientId,
        sourceIp: params.sourceIp,
        userAgent: params.userAgent,
      },
    });
  }

  async logConsentChange(params: LogConsentChangeParams): Promise<void> {
    await prisma.auditEvent.create({
      data: {
        type: 'consent',
        subtype: 'consent-change',
        action: params.action,
        outcomeCode: 'SUCCESS',
        outcomeDesc: 'Alteração de consentimento registrada',
        agentType: params.agentType ?? 'PATIENT',
        agentId: params.agentId,
        agentDisplay: params.agentDisplay || params.agentId,
        entityType: 'Consent',
        entityId: params.consentId,
        consentId: params.consentId,
        patientId: params.patientId,
      },
    });
  }

  async logEmergencyAccess(params: LogEmergencyParams): Promise<void> {
    await prisma.auditEvent.create({
      data: {
        type: 'emergency',
        subtype: 'break-the-glass',
        action: 'READ',
        // Severidade alta de propósito: acesso sem consentimento precisa
        // saltar aos olhos de quem revisa a trilha.
        outcomeCode: 'SERIOUS_FAILURE',
        outcomeDesc: `Acesso de emergência: ${params.reason}`,
        agentType: params.agentType ?? 'PRACTITIONER',
        agentId: params.agentId,
        agentDisplay: params.agentDisplay || params.agentId,
        agentOrganizationId: params.agentOrganizationId,
        entityType: params.entityType,
        patientId: params.patientId,
      },
    });
  }

  async logDeniedAccess(params: LogDeniedParams): Promise<void> {
    await prisma.auditEvent.create({
      data: {
        type: 'rest',
        subtype: 'access-denied',
        action: 'READ',
        outcomeCode: 'MINOR_FAILURE',
        outcomeDesc: `Acesso negado: ${params.reason}`,
        agentType: params.agentType ?? 'SYSTEM',
        agentId: params.agentId,
        agentDisplay: params.agentDisplay || params.agentId,
        agentOrganizationId: params.agentOrganizationId,
        entityType: params.entityType,
        entityId: params.entityId,
        patientId: params.patientId,
      },
    });
  }

  async getPatientAuditLog(patientId: string, limit = 20, offset = 0) {
    return prisma.auditEvent.findMany({
      where: { patientId },
      orderBy: { recorded: 'desc' },
      take: limit,
      skip: offset,
    });
  }

  async getSystemAuditLog(filters?: Record<string, unknown>) {
    return prisma.auditEvent.findMany({
      where: filters,
      orderBy: { recorded: 'desc' },
      take: 100,
    });
  }
}
