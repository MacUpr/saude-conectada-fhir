import type { JWTPayload, AuthenticatedUser } from '../modules/auth/roles.js';
import type { DataCategory } from '../modules/consent/consent.policies.js';

/**
 * Declaração ÚNICA das extensões de requisição. Antes existiam três
 * `declare module 'fastify'` concorrentes (consent, scheduling e
 * patient-portal controllers) com tipos divergentes de `user`, o que quebrava
 * a compilação.
 *
 * `user` é declarado através de `FastifyJWT` porque `@fastify/jwt` já declara
 * `FastifyRequest.user` — declará-lo aqui também colidiria. O `| undefined` é
 * deliberado: numa rota sem o hook `authenticate` não há usuário, e o tipo
 * precisa obrigar a checagem.
 */
declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: JWTPayload;
    user: AuthenticatedUser | undefined;
  }
}

declare module 'fastify' {
  interface FastifyRequest {
    /** Preenchido por `consentEnforcementMiddleware` (PEP). */
    permittedCategories?: DataCategory[];
    /** Preenchido por `auditLoggerMiddleware`. */
    startTime?: number;
  }

  interface FastifyContextConfig {
    /**
     * Recurso FHIR que a rota expõe. Declarado na rota — e não deduzido da
     * URL — para que a mesma decisão de acesso sirva a `/api/v1/...` e a
     * `/fhir/...`.
     */
    resourceType?: string;
    /** Categoria LGPD do dado que a rota devolve. */
    dataCategory?: DataCategory;
  }
}

export {};
