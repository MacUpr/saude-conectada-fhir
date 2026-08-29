import { AuditService, agentTypeDoPapel } from './audit.service.js';
import { PurposeOfUse, Requestor } from '../consent/consent.policies.js';
import { Role } from '../auth/roles.js';

const auditoria = new AuditService();

/** Contexto de uma leitura de dado clínico de terceiro. */
export interface ContextoAcesso {
  patientId: string;
  requestor: Requestor;
  requestorRole: Role;
  requestorSub: string;
  purpose: PurposeOfUse;
  isEmergency: boolean;
  /** Justificativa clínica, obrigatória quando `isEmergency`. */
  motivoEmergencia?: string;
  sourceIp?: string;
}

/**
 * Registra o resultado de uma leitura filtrada por consentimento.
 *
 * Compartilhado por `/fhir/`, pelo Portal Clínico e pelo Portal do Empregador
 * para que a trilha tenha a mesma forma independentemente da superfície —
 * senão o paciente veria o mesmo acesso descrito de três jeitos diferentes.
 */
export async function auditarLeitura(
  ctx: ContextoAcesso,
  recurso: string,
  liberados: number,
  total: number,
  motivo?: string,
): Promise<void> {
  const comum = {
    patientId: ctx.patientId,
    agentId: ctx.requestorSub,
    agentDisplay: ctx.requestorSub,
    agentType: agentTypeDoPapel(ctx.requestorRole),
    agentOrganizationId: ctx.requestor.organizationId,
    entityType: recurso,
  };

  if (ctx.isEmergency && ctx.purpose === PurposeOfUse.EMERGENCY) {
    await auditoria.logEmergencyAccess({
      ...comum,
      reason: `${ctx.motivoEmergencia ?? 'não informada'} | ${liberados} de ${total} ${recurso} liberado(s)`,
    });
    return;
  }

  if (liberados === 0 && total > 0) {
    await auditoria.logDeniedAccess({
      ...comum,
      reason: motivo ?? `Nenhum dos ${total} recursos ${recurso} é coberto por consentimento vigente`,
    });
    return;
  }

  await auditoria.logAccess({ ...comum, action: 'SEARCH', sourceIp: ctx.sourceIp });
}
