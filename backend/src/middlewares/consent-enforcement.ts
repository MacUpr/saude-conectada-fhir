import { FastifyReply, FastifyRequest } from 'fastify';
import { ConsentEngine } from '../modules/consent/consent.engine.js';
import { PurposeOfUse, DataCategory, Requestor } from '../modules/consent/consent.policies.js';
import { Role } from '../modules/auth/roles.js';
import { AuditService, agentTypeDoPapel } from '../modules/audit/audit.service.js';
import prisma from '../config/database.js';

const consentEngine = new ConsentEngine();
const auditService = new AuditService();

/** Extrai o requerente do usuário autenticado. */
export function requerenteDaRequisicao(request: FastifyRequest): Requestor {
  const user = request.user!;
  return {
    // Para atores institucionais o consentimento nomeia a organização.
    id: user.organizationId ?? user.practitionerId ?? user.sub,
    role: user.role,
    organizationId: user.organizationId,
  };
}

/**
 * Contexto de emergência (break-the-glass).
 *
 * Acesso sem consentimento só se justifica por urgência, e uma urgência sem
 * justificativa registrada é indistinguível de bisbilhotice. Antes bastava
 * `X-Emergency-Override: true` — um booleano, sem nada que a auditoria pudesse
 * cobrar depois. Agora a justificativa é obrigatória e vai para o AuditEvent.
 */
export function contextoDeEmergencia(request: FastifyRequest):
  | { isEmergency: false }
  | { isEmergency: true; motivo: string }
  | { isEmergency: true; erro: string } {
  if (request.headers['x-emergency-override'] !== 'true') {
    return { isEmergency: false };
  }

  const motivo = String(request.headers['x-emergency-reason'] ?? '').trim();
  if (motivo.length < 10) {
    return {
      isEmergency: true,
      erro: 'Acesso de emergência exige o cabeçalho X-Emergency-Reason com a justificativa clínica (mínimo 10 caracteres).',
    };
  }

  return { isEmergency: true, motivo: motivo.slice(0, 500) };
}

/** Finalidade declarada pelo chamador, com `TREAT` como padrão. */
export function finalidadeDaRequisicao(request: FastifyRequest): PurposeOfUse {
  const cabecalho = request.headers['x-purpose-of-use'] as string | undefined;
  const valida = Object.values(PurposeOfUse).includes(cabecalho as PurposeOfUse);
  return valida ? (cabecalho as PurposeOfUse) : PurposeOfUse.TREAT;
}

/**
 * Policy Enforcement Point (PEP) do consentimento LGPD.
 *
 * Duas mudanças em relação à versão anterior, que nunca chegou a ser
 * registrada em rota alguma:
 *
 * 1. A categoria e o recurso vêm da **configuração da rota**, não de um
 *    `split('/')` na URL procurando o segmento `fhir`. Como nenhuma rota
 *    continha `/fhir/`, o `resourceType` era sempre `'Unknown'` e o motor
 *    decidia sobre um valor que não existia.
 * 2. A decisão é sobre `dataCategory`, então `/api/v1/...` e `/fhir/...`
 *    passam pelo mesmo julgamento.
 *
 * Registre com `config: { dataCategory, resourceType }` na rota.
 */
export async function consentEnforcementMiddleware(request: FastifyRequest, reply: FastifyReply) {
  const user = request.user;
  if (!user) {
    return reply.status(401).send({ error: 'Usuário não autenticado' });
  }

  // Administrador da plataforma não acessa conteúdo clínico (zero-knowledge):
  // as rotas de dado clínico simplesmente não são para ele.
  if (user.role === Role.SYSTEM_ADMIN) {
    return reply.status(403).send({
      error: 'O administrador da plataforma não acessa conteúdo clínico.',
    });
  }

  const params = request.params as Record<string, string | undefined>;
  const query = request.query as Record<string, string | undefined>;
  const targetPatientId = params.patientId ?? query.patient ?? query.patientId;

  if (!targetPatientId) {
    return reply.status(400).send({
      error: 'É obrigatório identificar o paciente alvo para a validação LGPD.',
    });
  }

  // Paciente sobre os próprios dados — sempre permitido, é o dono.
  if (user.role === Role.PATIENT && user.patientId === targetPatientId) {
    return;
  }

  const config = request.routeOptions?.config ?? {};
  const dataCategory = config.dataCategory;
  const resourceType = config.resourceType ?? 'Unknown';

  if (!dataCategory) {
    // Falha fechada: rota protegida pelo PEP sem categoria declarada é erro de
    // programação, e o comportamento seguro é negar em vez de liberar.
    request.log.error({ url: request.url }, 'Rota sob o PEP sem `config.dataCategory`');
    return reply.status(500).send({ error: 'Rota mal configurada para validação LGPD.' });
  }

  const requestor = requerenteDaRequisicao(request);
  const purpose = finalidadeDaRequisicao(request);

  const emergencia = contextoDeEmergencia(request);
  if ('erro' in emergencia) {
    return reply.status(400).send({ error: emergencia.erro });
  }
  const isEmergency = emergencia.isEmergency;

  const decision = await consentEngine.evaluateAccess({
    patientId: targetPatientId,
    requestor,
    dataCategory,
    purpose,
    isEmergency,
  });

  // Auditoria sempre — permitida ou negada (Regra de Ouro nº 4).
  const comum = {
    patientId: targetPatientId,
    agentId: user.sub,
    agentDisplay: user.sub,
    agentType: agentTypeDoPapel(user.role),
    agentOrganizationId: user.organizationId,
    entityType: resourceType,
  };

  if (!decision.allowed) {
    await auditService.logDeniedAccess({ ...comum, reason: decision.reason });
    return reply.status(403).send({
      error: 'Acesso negado pelas regras de consentimento/LGPD',
      reason: decision.reason,
    });
  }

  if (isEmergency && purpose === PurposeOfUse.EMERGENCY) {
    // A justificativa do profissional é o que a auditoria vai cobrar, não a
    // frase que o motor devolveu.
    const justificativa = 'motivo' in emergencia ? emergencia.motivo : 'não informada';
    await auditService.logEmergencyAccess({
      ...comum,
      reason: `${justificativa} | ${decision.reason}`,
    });
  } else {
    await prisma.auditEvent.create({
      data: {
        type: 'consent-enforcement',
        subtype: 'access-granted',
        action: 'READ',
        outcomeCode: 'SUCCESS',
        outcomeDesc: `LGPD: ${decision.reason} | Categoria: ${dataCategory}`,
        agentType: comum.agentType,
        agentId: comum.agentId,
        agentDisplay: comum.agentDisplay,
        agentOrganizationId: comum.agentOrganizationId,
        entityType: resourceType,
        patientId: targetPatientId,
        consentId: decision.matchedConsentId,
        sourceIp: request.ip,
      },
    });
  }

  // Categorias permitidas ficam disponíveis para a filtragem a jusante.
  request.permittedCategories = decision.filteredCategories as DataCategory[];
}

export default consentEnforcementMiddleware;
