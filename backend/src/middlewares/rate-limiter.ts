import fp from 'fastify-plugin';
import rateLimit from '@fastify/rate-limit';

/**
 * Limites por tipo de rota.
 *
 * Os valores `auth` e `labs` existiam desde o início e nunca foram aplicados:
 * só o limite global valia, então o emissor de token ficava com os mesmos
 * 100/min de qualquer leitura — folga demais para enumerar identificadores.
 */
export const rateLimiterConfig = {
  global: { max: 100, timeWindow: '1 minute' },
  /** Emissão de token e busca de paciente: caro de errar, raro de usar. */
  auth: { max: 10, timeWindow: '1 minute' },
  /** Ingestão de laudo por laboratório. */
  labs: { max: 30, timeWindow: '1 minute' },
} as const;

export const rateLimiterPlugin = fp(async (fastify) => {
  await fastify.register(rateLimit, {
    global: true,
    max: rateLimiterConfig.global.max,
    timeWindow: rateLimiterConfig.global.timeWindow,
    // Chaveia pelo usuário autenticado quando há um; cai no IP para o resto.
    // Só por IP, uma rede corporativa inteira dividia a mesma cota.
    keyGenerator: (req) => req.user?.sub ?? req.ip,
    errorResponseBuilder: () => ({
      statusCode: 429,
      error: 'Too Many Requests',
      message: 'Limite de requisições excedido. Tente novamente em instantes.',
    }),
  });
});
