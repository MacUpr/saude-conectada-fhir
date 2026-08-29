import { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { PatientPortalService } from './portal.service.js';
import { NotificationService } from './portal.notifications.js';
import { Permission } from '../auth/roles.js';

async function exigirContextoDePaciente(request: FastifyRequest, reply: FastifyReply) {
  if (!request.user?.patientId) {
    return reply.status(403).send({ error: 'Operação requer identificação do paciente.' });
  }
}

export const portalController: FastifyPluginAsync = async (fastify) => {
  const portalService = new PatientPortalService();
  const notifService = new NotificationService();

  // O portal serve exclusivamente o paciente autenticado, sobre os próprios
  // dados. Nenhuma rota aqui aceita `patientId` vindo do cliente.
  fastify.addHook('preHandler', fastify.authenticate);
  fastify.addHook('preHandler', fastify.requirePermission(Permission.READ_OWN_DATA));
  fastify.addHook('preHandler', exigirContextoDePaciente);

  /** GET /api/v1/portal/summary */
  fastify.get('/summary', async (request, reply) => {
    return reply.send(await portalService.getPatientSummary(request.user!.patientId!));
  });

  /** GET /api/v1/portal/timeline */
  fastify.get('/timeline', async (request, reply) => {
    const { limit, offset } = request.query as { limit?: string; offset?: string };
    const timeline = await portalService.getHealthTimeline(
      request.user!.patientId!,
      Number(limit) || 50,
      Number(offset) || 0,
    );
    return reply.send(timeline);
  });

  /** GET /api/v1/portal/access-history — "Quem viu meus dados?" */
  fastify.get('/access-history', async (request, reply) => {
    const { limit, offset } = request.query as { limit?: string; offset?: string };
    const history = await portalService.getAccessHistory(
      request.user!.patientId!,
      Number(limit) || 20,
      Number(offset) || 0,
    );
    return reply.send(history);
  });

  /** GET /api/v1/portal/notifications */
  fastify.get('/notifications', async (request, reply) => {
    return reply.send(await notifService.getPatientNotifications(request.user!.patientId!));
  });
};

export default portalController;
