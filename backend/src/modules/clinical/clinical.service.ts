import prisma from '../../config/database.js';
import { ConsentEngine } from '../consent/consent.engine.js';
import { auditarLeitura, ContextoAcesso } from '../audit/audit.acesso.js';
import { AuditService, agentTypeDoPapel } from '../audit/audit.service.js';
import { AppError } from '../../middlewares/error-handler.js';
import { sanitizeIdentifier, validateCpf, validateCns } from '../../fhir/validators.js';

const motor = new ConsentEngine();
const auditoria = new AuditService();

/** Identidade mínima devolvida na busca — nada clínico. */
export interface IdentidadePaciente {
  id: string;
  fullName: string;
  cns: string;
  birthDate: Date;
}

/**
 * Leitura clínica por profissionais e estabelecimentos.
 *
 * O Portal Clínico chamava `/api/v1/labs/reports?patientId=` — a rota do
 * próprio paciente, cujo parâmetro passou a ser ignorado quando o vazamento
 * por query string foi fechado. Um profissional não tem `patientId` no token,
 * então aquilo nunca poderia funcionar sem reabrir o buraco. Este módulo é a
 * rota que faltava: o paciente alvo vem da URL e a decisão vem do motor de
 * consentimento, não da confiança no chamador.
 */
export class ClinicalService {
  /**
   * Busca a identidade do paciente por CPF ou CNS.
   *
   * Devolve só identificação — nunca dado clínico. Ainda assim confirma que
   * uma pessoa existe na base, o que permite enumeração: por isso a rota é
   * limitada por taxa e **toda busca bem-sucedida entra na trilha do
   * paciente**, para que ele veja quem o procurou mesmo sem ter havido acesso
   * a exame nenhum.
   */
  async buscarIdentidade(documento: string, ctx: Omit<ContextoAcesso, 'patientId'>): Promise<IdentidadePaciente> {
    const doc = sanitizeIdentifier(documento);

    if (!validateCpf(doc) && !validateCns(doc)) {
      throw new AppError(400, 'Informe um CPF ou CNS válido.');
    }

    const paciente = await prisma.patient.findFirst({
      where: { OR: [{ cpf: doc }, { cns: doc }], active: true },
      select: { id: true, fullName: true, cns: true, birthDate: true },
    });

    if (!paciente) throw new AppError(404, 'Paciente não encontrado.');

    await auditoria.logAccess({
      patientId: paciente.id,
      agentId: ctx.requestorSub,
      agentDisplay: ctx.requestorSub,
      agentType: agentTypeDoPapel(ctx.requestorRole),
      agentOrganizationId: ctx.requestor.organizationId,
      entityType: 'Patient',
      entityId: paciente.id,
      action: 'SEARCH',
      sourceIp: ctx.sourceIp,
    });

    return paciente;
  }

  /**
   * Laudos do paciente, filtrados por consentimento.
   *
   * Devolve a lista já podada: o que o consentimento não cobre nunca sai do
   * servidor. `total` é quantos existem, para que o portal possa dizer com
   * honestidade "3 de 5 laudos estão fora do seu consentimento" em vez de
   * fingir que só existem 3.
   */
  async listarLaudos(ctx: ContextoAcesso) {
    const brutos = await prisma.diagnosticReport.findMany({
      where: { patientId: ctx.patientId },
      include: { observations: true },
      orderBy: { performedAt: 'desc' },
    });

    const permitidos = await motor.filterResourcesByConsent(
      brutos,
      ctx.patientId,
      ctx.requestor,
      ctx.purpose,
      ctx.isEmergency,
    );

    await auditarLeitura(ctx, 'DiagnosticReport', permitidos.length, brutos.length);

    return {
      laudos: permitidos,
      total: brutos.length,
      ocultos: brutos.length - permitidos.length,
    };
  }
}

export default ClinicalService;
