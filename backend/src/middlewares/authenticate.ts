import fp from 'fastify-plugin';
import jwt from '@fastify/jwt';
import type { FastifyReply, FastifyRequest, preHandlerHookHandler } from 'fastify';
import env from '../config/env.js';
import { JWTPayload, Permission, RolePermissions, hasPermission } from '../modules/auth/roles.js';

declare module 'fastify' {
  interface FastifyInstance {
    /** preHandler: exige token válido e popula `request.user`. */
    authenticate: preHandlerHookHandler;
    /** preHandler: exige que o papel do usuário tenha a permissão indicada. */
    requirePermission: (permission: Permission) => preHandlerHookHandler;
  }
}

/**
 * Autenticação única da aplicação.
 *
 * Antes, apenas o `consentController` tinha um `preHandler` próprio, e ele
 * apenas decodificava o base64 do token sem conferir a assinatura — qualquer
 * token forjado passava. Aqui a assinatura é verificada de fato por
 * `@fastify/jwt` com `JWT_SECRET`, e o hook é registrado por todos os
 * controllers protegidos.
 */
export const authPlugin = fp(async (fastify) => {
  await fastify.register(jwt, {
    secret: env.JWT_SECRET,
    sign: { iss: 'saude-conectada', aud: 'saude-conectada-api', expiresIn: '1h' },
    verify: { allowedIss: 'saude-conectada', allowedAud: 'saude-conectada-api' },
  });

  fastify.decorate('authenticate', async function (request: FastifyRequest, reply: FastifyReply) {
    try {
      // Verifica assinatura, `exp`, `iss` e `aud`. Lança em qualquer falha.
      const payload = await request.jwtVerify<JWTPayload>();
      request.user = {
        ...payload,
        permissions: RolePermissions[payload.role] ?? [],
      };
    } catch (err) {
      request.log.warn({ err }, 'Falha na verificação do token');
      return reply.status(401).send({ error: 'Token ausente, inválido ou expirado' });
    }
  });

  fastify.decorate('requirePermission', (permission: Permission): preHandlerHookHandler => {
    return async function (request: FastifyRequest, reply: FastifyReply) {
      const user = request.user;
      if (!user) {
        return reply.status(401).send({ error: 'Não autenticado' });
      }
      if (!hasPermission(user.role, permission)) {
        return reply.status(403).send({
          error: 'Permissão insuficiente',
          required: permission,
          role: user.role,
        });
      }
    };
  });
});

export default authPlugin;
