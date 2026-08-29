import { FastifyRequest, FastifyReply } from 'fastify';
import crypto from 'crypto';

export const auditLoggerMiddleware = async (
  request: FastifyRequest,
  _reply: FastifyReply,
) => {
  request.startTime = Date.now();
  request.id = request.id || crypto.randomUUID();
};
