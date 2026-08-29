import { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { ClinicalService } from './clinical.service.js';
import { Permission, Role } from '../auth/roles.js';
import { ContextoAcesso } from '../audit/audit.acesso.js';
import {
  requerenteDaRequisicao,
  finalidadeDaRequisicao,
  contextoDeEmergencia,
} from '../../middlewares/consent-enforcement.js';

/** Monta o contexto de leitura a partir da requisição autenticada. */
function contexto(request: FastifyRequest, patientId: string): ContextoAcesso | { erro: string } {
  const emergencia = contextoDeEmergencia(request);
  if ('erro' in emergencia) return { erro: emergencia.erro };

  const user = request.user!;
  return {
    patientId,
    requestor: requerenteDaRequisicao(request),
    requestorRole: user.role,
    requestorSub: user.sub,
    purpose: finalidadeDaRequisicao(request),
    isEmergency: emergencia.isEmergency,
    motivoEmergencia: 'motivo' in emergencia ? emergencia.motivo : undefined,
    sourceIp: request.ip,
  };
}

/**
 * Portal Clínico — médicos, UBS e hospitais.
 *
 * Toda leitura passa pelo `ConsentEngine`. O administrador da plataforma é
 * barrado aqui de propósito: ele opera a infraestrutura e não vê conteúdo
 * clínico (desenho zero-knowledge da seção 4 do plano).
 */
export const clinicalController: FastifyPluginAsync = async (fastify) => {
  const service = new ClinicalService();

  fastify.addHook('preHandler', fastify.authenticate);
  fastify.addHook('preHandler', async (request, reply) => {
    if (request.user?.role === Role.SYSTEM_ADMIN) {
      return reply.status(403).send({
        error: 'O administrador da plataforma não acessa conteúdo clínico.',
      });
    }
  });

  /**
   * GET /api/v1/clinical/patients/lookup?documento=<CPF|CNS>
   *
   * Só identificação. Limitada por taxa porque confirma a existência de uma
   * pessoa na base, e auditada na trilha do próprio paciente.
   */
  fastify.get(
    '/patients/lookup',
    {
      preHandler: fastify.requirePermission(Permission.READ_PATIENT_DATA),
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const { documento } = request.query as { documento?: string };
      if (!documento) {
        return reply.status(400).send({ error: 'Informe `documento` (CPF ou CNS).' });
      }

      const ctx = contexto(request, '');
      if ('erro' in ctx) return reply.status(400).send({ error: ctx.erro });

      return reply.send(await service.buscarIdentidade(documento, ctx));
    },
  );

  /**
   * GET /api/v1/clinical/patients/:patientId/reports
   *
   * Laudos filtrados por consentimento. Cabeçalhos aceitos:
   *   X-Purpose-Of-Use: TREAT (padrão) | EMERGENCY | PAY | RESEARCH
   *   X-Emergency-Override: true  + X-Emergency-Reason: <justificativa>
   */
  fastify.get(
    '/patients/:patientId/reports',
    {
      preHandler: fastify.requirePermission(Permission.READ_PATIENT_DATA),
      config: { resourceType: 'DiagnosticReport' },
    },
    async (request, reply) => {
      const { patientId } = request.params as { patientId: string };

      const ctx = contexto(request, patientId);
      if ('erro' in ctx) return reply.status(400).send({ error: ctx.erro });

      const { laudos, total, ocultos } = await service.listarLaudos(ctx);

      return reply.send({
        laudos,
        total,
        ocultos,
        aviso: ocultos > 0
          ? `${ocultos} de ${total} laudo(s) não são cobertos pelo consentimento vigente e foram omitidos.`
          : undefined,
      });
    },
  );
};

export default clinicalController;
