import { FastifyPluginAsync } from 'fastify';
import { AuditService } from './audit.service.js';
import { Permission, Role } from '../auth/roles.js';

export const auditController: FastifyPluginAsync = async (fastify) => {
  const auditService = new AuditService();

  fastify.addHook('preHandler', fastify.authenticate);

  /**
   * GET /api/v1/audit/my-access-log — "Quem viu meus dados?" (LGPD Art. 9º).
   */
  fastify.get(
    '/my-access-log',
    { preHandler: fastify.requirePermission(Permission.VIEW_AUDIT_LOG) },
    async (request, reply) => {
      const patientId = request.user?.patientId;
      if (!patientId) {
        return reply.status(403).send({ error: 'Operação requer identificação do paciente.' });
      }
      const { limit, offset } = request.query as { limit?: string; offset?: string };
      const logs = await auditService.getPatientAuditLog(patientId, Number(limit) || 20, Number(offset) || 0);
      return reply.send(logs);
    },
  );

  /**
   * GET /api/v1/audit/system-log — trilha operacional.
   * Restrito ao administrador da plataforma, que não vê conteúdo clínico.
   */
  fastify.get('/system-log', async (request, reply) => {
    if (request.user?.role !== Role.SYSTEM_ADMIN) {
      return reply.status(403).send({ error: 'Restrito ao administrador da plataforma.' });
    }
    const logs = await auditService.getSystemAuditLog();
    return reply.send(logs);
  });
};

export default auditController;
