import prisma from '../../config/database.js';
import { z } from 'zod';
import { AppError } from '../../middlewares/error-handler.js';

// Schemas Zod para entrada
export const CreateConsentInputSchema = z.object({
  actorType: z.enum(['ORGANIZATION', 'PRACTITIONER', 'CATEGORY']),
  actorId: z.string(),
  actorDisplay: z.string(),
  dataCategories: z.array(z.string()),
  purposes: z.array(z.string()),
  provisionType: z.enum(['PERMIT', 'DENY']),
  periodStart: z.coerce.date(),
  periodEnd: z.coerce.date().optional(),
  scope: z.string().default('patient-privacy'),
  provisions: z.any().optional(),
});

export const UpdateConsentInputSchema = z.object({
  dataCategories: z.array(z.string()).optional(),
  purposes: z.array(z.string()).optional(),
  provisionType: z.enum(['PERMIT', 'DENY']).optional(),
  periodEnd: z.coerce.date().optional(),
  provisions: z.any().optional(),
});

export type CreateConsentInput = z.infer<typeof CreateConsentInputSchema>;
export type UpdateConsentInput = z.infer<typeof UpdateConsentInputSchema>;

export class ConsentService {
  /**
   * Cria um novo registro de consentimento e gera o evento de auditoria.
   */
  public async createConsent(patientId: string, data: CreateConsentInput, operatorId: string) {
    const result = await prisma.$transaction(async (tx) => {
      const consent = await tx.consent.create({
        data: {
          patientId,
          status: 'ACTIVE',
          scope: data.scope,
          actorType: data.actorType,
          actorId: data.actorId,
          actorDisplay: data.actorDisplay,
          dataCategories: data.dataCategories,
          purposes: data.purposes,
          provisionType: data.provisionType,
          periodStart: data.periodStart,
          periodEnd: data.periodEnd,
          provisions: data.provisions || {},
        }
      });

      await tx.auditEvent.create({
        data: {
          type: 'consent',
          subtype: 'create',
          action: 'CREATE',
          outcomeCode: 'SUCCESS',
          outcomeDesc: 'Consentimento criado com sucesso.',
          agentType: 'PATIENT',
          agentId: operatorId,
          agentDisplay: operatorId,
          entityType: 'Consent',
          entityId: consent.id,
          consentId: consent.id,
          patientId,
        }
      });

      return consent;
    });

    return result;
  }

  /**
   * Atualiza as políticas de um consentimento ativo.
   */
  public async updateConsent(consentId: string, patientId: string, data: UpdateConsentInput, operatorId: string) {
    const existing = await prisma.consent.findUnique({ where: { id: consentId } });
    
    if (!existing || existing.patientId !== patientId) {
      throw new AppError(404, 'Consentimento não encontrado ou não pertence a este paciente.');
    }
    
    if (existing.status === 'REVOKED') {
      throw new AppError(409, 'Não é possível atualizar um consentimento revogado.');
    }

    const result = await prisma.$transaction(async (tx) => {
      const consent = await tx.consent.update({
        where: { id: consentId },
        data: {
          dataCategories: data.dataCategories ?? existing.dataCategories,
          purposes: data.purposes ?? existing.purposes,
          provisionType: data.provisionType ?? existing.provisionType,
          periodEnd: data.periodEnd ?? existing.periodEnd,
          provisions: data.provisions ?? existing.provisions,
        }
      });

      await tx.auditEvent.create({
        data: {
          type: 'consent',
          subtype: 'update',
          action: 'UPDATE',
          outcomeCode: 'SUCCESS',
          outcomeDesc: 'Políticas de consentimento atualizadas.',
          agentType: 'PATIENT',
          agentId: operatorId,
          agentDisplay: operatorId,
          entityType: 'Consent',
          entityId: consent.id,
          consentId: consent.id,
          patientId,
        }
      });

      return consent;
    });

    return result;
  }

  /**
   * Revoga um consentimento existente.
   */
  public async revokeConsent(consentId: string, patientId: string, operatorId: string) {
    const existing = await prisma.consent.findUnique({ where: { id: consentId } });
    
    if (!existing || existing.patientId !== patientId) {
      throw new AppError(404, 'Consentimento não encontrado ou não pertence a este paciente.');
    }

    const result = await prisma.$transaction(async (tx) => {
      const consent = await tx.consent.update({
        where: { id: consentId },
        data: {
          status: 'REVOKED',
          revokedAt: new Date(),
        }
      });

      await tx.auditEvent.create({
        data: {
          type: 'consent',
          subtype: 'revoke',
          action: 'DELETE',
          outcomeCode: 'SUCCESS',
          outcomeDesc: 'Consentimento revogado pelo paciente.',
          agentType: 'PATIENT',
          agentId: operatorId,
          agentDisplay: operatorId,
          entityType: 'Consent',
          entityId: consent.id,
          consentId: consent.id,
          patientId,
        }
      });

      return consent;
    });

    return result;
  }

  /**
   * Retorna os consentimentos de um paciente.
   */
  public async getPatientConsents(patientId: string) {
    return prisma.consent.findMany({
      where: { patientId },
      orderBy: { createdAt: 'desc' }
    });
  }

  /**
   * Busca um consentimento específico de um paciente.
   */
  public async getConsentById(consentId: string, patientId: string) {
    return prisma.consent.findFirst({
      where: { id: consentId, patientId }
    });
  }
}
