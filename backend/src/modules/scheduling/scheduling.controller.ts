import { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { SchedulingService } from './scheduling.service.js';
import { SearchSlotsInputSchema, CreateAppointmentInputSchema, CreateScheduleInputSchema } from './scheduling.types.js';
import { Permission } from '../auth/roles.js';
import { AppError } from '../../middlewares/error-handler.js';

async function exigirContextoDePaciente(request: FastifyRequest, reply: FastifyReply) {
  if (!request.user?.patientId) {
    return reply.status(403).send({ error: 'Operação requer identificação do paciente.' });
  }
}

export const schedulingController: FastifyPluginAsync = async (fastify) => {
  const schedulingService = new SchedulingService();

  fastify.addHook('preHandler', fastify.authenticate);

  /**
   * GET /api/v1/scheduling/slots — vagas livres.
   * Vaga livre não é dado clínico de ninguém; basta estar autenticado.
   */
  fastify.get('/slots', async (request, reply) => {
    const query = SearchSlotsInputSchema.parse(request.query);
    return reply.send(await schedulingService.searchAvailableSlots(query));
  });

  /** POST /api/v1/scheduling/appointments — agenda para o próprio paciente. */
  fastify.post(
    '/appointments',
    { preHandler: [fastify.requirePermission(Permission.MANAGE_APPOINTMENTS), exigirContextoDePaciente] },
    async (request, reply) => {
      const input = CreateAppointmentInputSchema.parse(request.body);
      const appointment = await schedulingService.bookAppointment(request.user!.patientId!, input);
      return reply.status(201).send(appointment);
    },
  );

  /** GET /api/v1/scheduling/appointments */
  fastify.get(
    '/appointments',
    {
      preHandler: [fastify.requirePermission(Permission.MANAGE_APPOINTMENTS), exigirContextoDePaciente],
      config: { resourceType: 'Appointment' },
    },
    async (request, reply) => {
      const { status, dateFrom, dateTo } = request.query as Record<string, string | undefined>;
      const appointments = await schedulingService.getPatientAppointments(
        request.user!.patientId!,
        status,
        dateFrom,
        dateTo,
      );
      return reply.send(appointments);
    },
  );

  /** GET /api/v1/scheduling/appointments/:id */
  fastify.get(
    '/appointments/:id',
    {
      preHandler: [fastify.requirePermission(Permission.MANAGE_APPOINTMENTS), exigirContextoDePaciente],
      config: { resourceType: 'Appointment' },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const appointment = await schedulingService.getAppointmentById(id, request.user!.patientId!);
      return reply.send(appointment);
    },
  );

  /** DELETE /api/v1/scheduling/appointments/:id — cancela e libera a vaga. */
  fastify.delete(
    '/appointments/:id',
    { preHandler: [fastify.requirePermission(Permission.MANAGE_APPOINTMENTS), exigirContextoDePaciente] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await schedulingService.cancelAppointment(id, request.user!.patientId!, 'Cancelado pelo paciente');
      return reply.send(result);
    },
  );

  /** POST /api/v1/scheduling/appointments/:id/check-in */
  fastify.post(
    '/appointments/:id/check-in',
    { preHandler: fastify.requirePermission(Permission.MANAGE_APPOINTMENTS) },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { qrCode } = request.body as { qrCode?: string };
      if (!qrCode) throw new AppError(400, 'QR code obrigatório para o check-in.');
      return reply.send(await schedulingService.checkIn(id, qrCode));
    },
  );

  /**
   * POST /api/v1/scheduling/schedules — abre agenda e gera as vagas.
   * Operação do estabelecimento, não do paciente.
   */
  fastify.post(
    '/schedules',
    { preHandler: fastify.requirePermission(Permission.MANAGE_SCHEDULES) },
    async (request, reply) => {
      const input = CreateScheduleInputSchema.parse(request.body);
      return reply.status(201).send(await schedulingService.createSchedule(input));
    },
  );
};

export default schedulingController;
