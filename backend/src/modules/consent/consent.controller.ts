import { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { ConsentService, CreateConsentInputSchema, UpdateConsentInputSchema } from './consent.service.js';
import { Permission } from '../auth/roles.js';

/**
 * Todas as rotas deste controller operam sobre os consentimentos do próprio
 * paciente autenticado. Sem `patientId` no token não há sobre o que operar.
 */
async function exigirContextoDePaciente(request: FastifyRequest, reply: FastifyReply) {
  if (!request.user?.patientId) {
    return reply.status(403).send({ error: 'Operação requer identificação do paciente.' });
  }
}

export const consentController: FastifyPluginAsync = async (fastify) => {
  const consentService = new ConsentService();

  // Token verificado de fato (assinatura, exp, iss, aud) + papel que pode
  // gerir consentimentos + contexto de paciente. Antes, este controller
  // decodificava o base64 do token sem conferir a assinatura.
  fastify.addHook('preHandler', fastify.authenticate);
  fastify.addHook('preHandler', fastify.requirePermission(Permission.MANAGE_CONSENTS));
  fastify.addHook('preHandler', exigirContextoDePaciente);

  /** GET /api/v1/consents — lista os consentimentos do paciente. */
  fastify.get('/', async (request, reply) => {
    const consents = await consentService.getPatientConsents(request.user!.patientId!);
    return reply.send(consents);
  });

  /** GET /api/v1/consents/:id */
  fastify.get('/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const consent = await consentService.getConsentById(id, request.user!.patientId!);
    if (!consent) {
      return reply.status(404).send({ error: 'Consentimento não encontrado' });
    }
    return reply.send(consent);
  });

  /** POST /api/v1/consents — cria novo consentimento. */
  fastify.post('/', async (request, reply) => {
    const user = request.user!;
    const data = CreateConsentInputSchema.parse(request.body);
    const novo = await consentService.createConsent(user.patientId!, data, user.sub);
    return reply.status(201).send(novo);
  });

  /** PUT /api/v1/consents/:id — atualiza as políticas do consentimento. */
  fastify.put('/:id', async (request, reply) => {
    const user = request.user!;
    const { id } = request.params as { id: string };
    const data = UpdateConsentInputSchema.parse(request.body);
    const atualizado = await consentService.updateConsent(id, user.patientId!, data, user.sub);
    return reply.send(atualizado);
  });

  /** DELETE /api/v1/consents/:id — revoga o consentimento. */
  fastify.delete('/:id', async (request, reply) => {
    const user = request.user!;
    const { id } = request.params as { id: string };
    const revogado = await consentService.revokeConsent(id, user.patientId!, user.sub);
    return reply.send({ message: 'Consentimento revogado com sucesso', data: revogado });
  });
};

export default consentController;
