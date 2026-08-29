import { FastifyPluginAsync } from 'fastify';
import { EmployerService } from './employer.service.js';
import { consentEnforcementMiddleware } from '../../middlewares/consent-enforcement.js';
import { DataCategory } from '../consent/consent.policies.js';
import { Permission } from '../auth/roles.js';

/**
 * Portal do Empregador — Fluxo 4 do plano de arquitetura, seção 10.
 *
 * A única rota de leitura clínica que o empregador tem em toda a plataforma,
 * e ela passa pelo PEP com a categoria declarada na configuração da rota.
 */
export const employerController: FastifyPluginAsync = async (fastify) => {
  const service = new EmployerService();

  fastify.addHook('preHandler', fastify.authenticate);

  /**
   * GET /api/v1/employer/patients/:patientId/aso
   *
   * Devolve exclusivamente o Atestado de Saúde Ocupacional. Qualquer outra
   * categoria é negada pelo motor antes de chegar ao handler, com AuditEvent
   * gravado — inclusive quando negada.
   */
  fastify.get(
    '/patients/:patientId/aso',
    {
      preHandler: [fastify.requirePermission(Permission.READ_ASO_ONLY), consentEnforcementMiddleware],
      config: {
        resourceType: 'DiagnosticReport',
        dataCategory: DataCategory.OCCUPATIONAL_ASO,
      },
    },
    async (request, reply) => {
      const { patientId } = request.params as { patientId: string };
      const aso = await service.listarAso(patientId);
      return reply.send({
        resourceType: 'Bundle',
        type: 'searchset',
        total: aso.length,
        entry: aso.map((resource) => ({ resource })),
      });
    },
  );
};

export default employerController;
