import { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { LabService } from './labs.service.js';
import { getLabPdfUrl } from './labs.storage.js';
import { RawLabPayloadSchema } from './labs.parser.js';
import { Permission } from '../auth/roles.js';
import { AppError } from '../../middlewares/error-handler.js';
import { rateLimiterConfig } from '../../middlewares/rate-limiter.js';

async function exigirContextoDePaciente(request: FastifyRequest, reply: FastifyReply) {
  if (!request.user?.patientId) {
    return reply.status(403).send({ error: 'Operação requer identificação do paciente.' });
  }
}

export const labsController: FastifyPluginAsync = async (fastify) => {
  const labService = new LabService();

  fastify.addHook('preHandler', fastify.authenticate);

  /**
   * POST /api/v1/labs/results — ingestão de exame pelo laboratório.
   * Só quem tem UPLOAD_LAB_RESULTS (LAB_TECHNICIAN) escreve aqui; o
   * laboratório nunca lê dados de terceiros (Regra de Ouro nº 3).
   */
  fastify.post(
    '/results',
    {
      preHandler: fastify.requirePermission(Permission.UPLOAD_LAB_RESULTS),
      config: { rateLimit: rateLimiterConfig.labs },
    },
    async (request, reply) => {
      const payload = RawLabPayloadSchema.parse(request.body);
      const result = await labService.ingestLabResult(payload);
      return reply.status(201).send(result);
    },
  );

  /**
   * GET /api/v1/labs/reports — laudos do paciente autenticado.
   *
   * O `patientId` vem EXCLUSIVAMENTE do token. A versão anterior caía para
   * `request.query.patientId` quando não havia usuário — e como nenhum
   * controller autenticava, qualquer pessoa lia o exame de qualquer paciente
   * sem token.
   */
  fastify.get(
    '/reports',
    {
      preHandler: [fastify.requirePermission(Permission.READ_OWN_DATA), exigirContextoDePaciente],
      config: { resourceType: 'DiagnosticReport' },
    },
    async (request, reply) => {
      const reports = await labService.getPatientReports(request.user!.patientId!);
      return reply.send(reports);
    },
  );

  /** GET /api/v1/labs/reports/:id */
  fastify.get(
    '/reports/:id',
    {
      preHandler: [fastify.requirePermission(Permission.READ_OWN_DATA), exigirContextoDePaciente],
      config: { resourceType: 'DiagnosticReport' },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const report = await labService.getReportById(id, request.user!.patientId!);
      return reply.send(report);
    },
  );

  /** GET /api/v1/labs/reports/:id/pdf — URL pré-assinada do laudo. */
  fastify.get(
    '/reports/:id/pdf',
    {
      preHandler: [fastify.requirePermission(Permission.READ_OWN_DATA), exigirContextoDePaciente],
      config: { resourceType: 'DocumentReference' },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const report = await labService.getReportById(id, request.user!.patientId!);

      const docRef = report.documentReferences[0];
      if (!docRef) throw new AppError(404, 'Laudo em PDF não encontrado para este exame.');

      // Campo correto é `s3Key`; a versão anterior lia `docRef.url`, que não
      // existe no modelo, e passava `undefined` ao presigner.
      const url = await getLabPdfUrl(docRef.s3Key);
      return reply.send({ url, expiresInSeconds: 900 });
    },
  );
};

export default labsController;
