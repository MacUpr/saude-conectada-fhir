import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';

import env from './config/env.js';
import prisma from './config/database.js';
import { errorHandler } from './middlewares/error-handler.js';
import { auditLoggerMiddleware } from './middlewares/audit-logger.js';
import { auditInterceptor } from './modules/audit/audit.interceptor.js';
import { rateLimiterPlugin } from './middlewares/rate-limiter.js';
import { authPlugin } from './middlewares/authenticate.js';

import { authController } from './modules/auth/auth.controller.js';
import { consentController } from './modules/consent/consent.controller.js';
import { labsController } from './modules/labs/labs.controller.js';
import { schedulingController } from './modules/scheduling/scheduling.controller.js';
import { portalController } from './modules/patient-portal/portal.controller.js';
import { auditController } from './modules/audit/audit.controller.js';
import { patientsController } from './modules/patients/patients.controller.js';
import { employerController } from './modules/employer/employer.controller.js';
import { clinicalController } from './modules/clinical/clinical.controller.js';
import { fhirController } from './modules/fhir-api/fhir.controller.js';

export async function buildServer() {
  const fastify = Fastify({
    logger: { level: env.NODE_ENV === 'test' ? 'silent' : 'info' },
  });

  // `origin: true` refletia qualquer origem que chamasse. Numa plataforma de
  // dado clínico a lista é explícita — ver CORS_ORIGINS no .env.example.
  await fastify.register(cors, {
    origin: env.CORS_ORIGINS,
    credentials: true,
  });
  await fastify.register(helmet);
  await fastify.register(rateLimiterPlugin);
  await fastify.register(multipart, { limits: { fileSize: 10 * 1024 * 1024 } }); // 10 MB

  // Autenticação: registra @fastify/jwt e decora `authenticate` /
  // `requirePermission`, usados por todos os controllers protegidos.
  await fastify.register(authPlugin);

  fastify.setErrorHandler(errorHandler);

  fastify.addHook('preHandler', auditLoggerMiddleware);
  fastify.addHook('onResponse', auditInterceptor);

  await fastify.register(authController, { prefix: '/api/v1/auth' });
  await fastify.register(consentController, { prefix: '/api/v1/consents' });
  await fastify.register(labsController, { prefix: '/api/v1/labs' });
  await fastify.register(schedulingController, { prefix: '/api/v1/scheduling' });
  await fastify.register(portalController, { prefix: '/api/v1/portal' });
  await fastify.register(auditController, { prefix: '/api/v1/audit' });
  await fastify.register(patientsController, { prefix: '/api/v1/patients' });
  await fastify.register(employerController, { prefix: '/api/v1/employer' });
  await fastify.register(clinicalController, { prefix: '/api/v1/clinical' });

  // Superfície FHIR R4 para integradores. Mesmo motor de consentimento da
  // API de conveniência acima — ver `modules/fhir-api/fhir.service.ts`.
  await fastify.register(fhirController, { prefix: '/fhir' });

  /**
   * Liveness: o processo está de pé. Não toca em dependência nenhuma, para
   * que o orquestrador não reinicie a aplicação quando o problema é o banco.
   */
  fastify.get('/health/live', async () => ({ status: 'ok' }));

  /**
   * Readiness: dá para atender requisição de verdade?
   *
   * O `/health` anterior devolvia `ok` mesmo com o Postgres fora — um health
   * check que nunca falha não é health check.
   */
  fastify.get('/health', async (_request, reply) => {
    const inicio = Date.now();
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch (err) {
      fastify.log.error({ err }, 'Readiness falhou: banco inacessível');
      return reply.status(503).send({
        status: 'indisponivel',
        banco: 'inacessivel',
        timestamp: new Date().toISOString(),
      });
    }

    return reply.send({
      status: 'ok',
      banco: 'ok',
      latenciaMs: Date.now() - inicio,
      timestamp: new Date().toISOString(),
    });
  });

  return fastify;
}

async function startServer() {
  const fastify = await buildServer();

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, async () => {
      fastify.log.info(`Recebido ${signal}, encerrando...`);
      await fastify.close();
      await prisma.$disconnect();
      process.exit(0);
    });
  }

  try {
    await fastify.listen({ port: env.PORT, host: env.HOST });
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
}

// Só sobe o servidor quando este arquivo é o ponto de entrada — assim os
// testes importam `buildServer()` sem abrir porta.
const esteArquivo = fileURLToPath(import.meta.url);
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(esteArquivo)) {
  startServer();
}
