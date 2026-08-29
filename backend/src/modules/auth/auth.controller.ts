import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import prisma from '../../config/database.js';
import env from '../../config/env.js';
import { Role, JWTPayload } from './roles.js';
import { sanitizeIdentifier } from '../../fhir/validators.js';
import { rateLimiterConfig } from '../../middlewares/rate-limiter.js';

const DevTokenSchema = z.object({
  /** CPF (paciente ou profissional) ou CNES (organização) de um ator semeado. */
  identifier: z.string().min(1),
});

/**
 * Deriva o papel a partir do tipo da organização cadastrada.
 * Um laboratório só escreve; um empregador só lê ASO.
 */
const papelDaOrganizacao: Record<string, Role> = {
  LABORATORY: Role.LAB_TECHNICIAN,
  EMPLOYER: Role.EMPLOYER,
  HOSPITAL: Role.ORGANIZATION_ADMIN,
  UBS: Role.ORGANIZATION_ADMIN,
  CLINIC: Role.ORGANIZATION_ADMIN,
};

export const authController: FastifyPluginAsync = async (fastify) => {
  const baseUrl = `http://localhost:${env.PORT}`;

  /**
   * POST /api/v1/auth/dev-token
   *
   * Emissor de token EXCLUSIVO DE DESENVOLVIMENTO. Registrado apenas fora de
   * produção. O papel vem do banco — do ator efetivamente cadastrado — e não
   * do corpo da requisição. O endpoint anterior (`POST /auth/token`) emitia
   * token para qualquer usuário/senha com o papel que o cliente pedisse,
   * inclusive `SYSTEM_ADMIN`.
   *
   * Em produção, a emissão é responsabilidade do Keycloak / Gov.br — ver
   * README, seção "Limites conhecidos".
   */
  if (env.NODE_ENV !== 'production') {
    fastify.post('/dev-token', { config: { rateLimit: rateLimiterConfig.auth } }, async (request, reply) => {
      const { identifier } = DevTokenSchema.parse(request.body);
      const doc = sanitizeIdentifier(identifier);

      let payload: JWTPayload | null = null;

      // Identificador reservado do ambiente de desenvolvimento: sem ele as
      // rotas de cadastro (que exigem ADMIN_ALL) ficariam inalcançáveis, já
      // que não há administrador semeado no banco.
      if (identifier === 'admin') {
        payload = { sub: 'system:admin-dev', role: Role.SYSTEM_ADMIN };
      }

      const patient = payload ? null : await prisma.patient.findUnique({ where: { cpf: doc } });
      if (patient) {
        payload = {
          sub: `patient:${patient.id}`,
          role: Role.PATIENT,
          patientId: patient.id,
          cpf: patient.cpf,
          cns: patient.cns,
        };
      }

      if (!payload) {
        const practitioner = await prisma.practitioner.findUnique({ where: { cpf: doc } });
        if (practitioner) {
          payload = {
            sub: `practitioner:${practitioner.id}`,
            role: Role.PRACTITIONER,
            practitionerId: practitioner.id,
            organizationId: practitioner.organizationId,
            cpf: practitioner.cpf,
          };
        }
      }

      if (!payload) {
        const org = await prisma.organization.findUnique({ where: { cnes: doc } });
        if (org) {
          payload = {
            sub: `organization:${org.id}`,
            role: papelDaOrganizacao[org.type] ?? Role.ORGANIZATION_ADMIN,
            organizationId: org.id,
          };
        }
      }

      if (!payload) {
        return reply.status(404).send({
          error: 'Nenhum ator cadastrado com esse CPF/CNES. Rode `npm run db:seed`.',
          dica: 'Use `{"identifier":"admin"}` para um token de administrador de desenvolvimento.',
        });
      }

      const token = await reply.jwtSign(payload);

      return reply.send({
        access_token: token,
        token_type: 'Bearer',
        expires_in: 3600,
        role: payload.role,
        aviso: 'Token de desenvolvimento. Indisponível em produção.',
      });
    });
  }

  /**
   * GET /api/v1/auth/me — dados do usuário autenticado.
   */
  fastify.get('/me', { preHandler: fastify.authenticate }, async (request, reply) => {
    return reply.send(request.user);
  });

  /**
   * GET /api/v1/auth/.well-known/smart-configuration
   */
  fastify.get('/.well-known/smart-configuration', async (_request, reply) => {
    return reply.send({
      issuer: `${baseUrl}/api/v1/auth`,
      jwks_uri: `${baseUrl}/api/v1/auth/jwks`,
      authorization_endpoint: `${baseUrl}/api/v1/auth/authorize`,
      token_endpoint: `${baseUrl}/api/v1/auth/token`,
      grant_types_supported: ['authorization_code', 'client_credentials'],
      token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'],
      scopes_supported: ['patient/*.*', 'user/*.*', 'system/*.*', 'openid', 'fhirUser', 'profile'],
      response_types_supported: ['code', 'id_token', 'token id_token'],
      capabilities: [
        'launch-standalone',
        'client-public',
        'client-confidential-symmetric',
        'sso-openid-connect',
        'context-standalone-patient',
        'permission-patient',
        'permission-user',
      ],
    });
  });
};

export default authController;
