import { FastifyPluginAsync } from 'fastify';
import {
  PatientsService,
  CriarPacienteSchema,
  CriarOrganizacaoSchema,
  CriarProfissionalSchema,
} from './patients.service.js';
import { Permission } from '../auth/roles.js';
import { patientToFhir } from '../../fhir/patient.js';

export const patientsController: FastifyPluginAsync = async (fastify) => {
  const service = new PatientsService();

  fastify.addHook('preHandler', fastify.authenticate);

  /**
   * GET /api/v1/patients/me — o cadastro do próprio paciente autenticado,
   * já no formato FHIR `Patient` com os NamingSystems da RNDS.
   */
  fastify.get(
    '/me',
    { preHandler: fastify.requirePermission(Permission.READ_OWN_DATA) },
    async (request, reply) => {
      const patientId = request.user?.patientId;
      if (!patientId) {
        return reply.status(403).send({ error: 'Operação requer identificação do paciente.' });
      }
      const paciente = await service.buscarPacientePorId(patientId);
      return reply.send(patientToFhir(paciente));
    },
  );

  /**
   * POST /api/v1/patients — cadastro de cidadão.
   *
   * LIMITE: em produção o cadastro nasce da federação Gov.br, não desta rota.
   * Aqui é restrito ao administrador da plataforma. Ver README.
   */
  fastify.post(
    '/',
    { preHandler: fastify.requirePermission(Permission.ADMIN_ALL) },
    async (request, reply) => {
      const data = CriarPacienteSchema.parse(request.body);
      return reply.status(201).send(await service.criarPaciente(data));
    },
  );

  /** GET /api/v1/patients/organizations — estabelecimentos ativos. */
  fastify.get('/organizations', async (request, reply) => {
    const { type } = request.query as { type?: string };
    return reply.send(await service.listarOrganizacoes(type));
  });

  /** POST /api/v1/patients/organizations */
  fastify.post(
    '/organizations',
    { preHandler: fastify.requirePermission(Permission.ADMIN_ALL) },
    async (request, reply) => {
      const data = CriarOrganizacaoSchema.parse(request.body);
      return reply.status(201).send(await service.criarOrganizacao(data));
    },
  );

  /** POST /api/v1/patients/practitioners */
  fastify.post(
    '/practitioners',
    { preHandler: fastify.requirePermission(Permission.ADMIN_ALL) },
    async (request, reply) => {
      const data = CriarProfissionalSchema.parse(request.body);
      return reply.status(201).send(await service.criarProfissional(data));
    },
  );
};

export default patientsController;
