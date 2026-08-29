import { FastifyRequest, FastifyReply } from 'fastify';
import { AuditService } from './audit.service.js';
import { agentTypeDoPapel } from './audit.service.js';

const auditService = new AuditService();

/** Rotas que não geram trilha: não tocam dado de paciente. */
const IGNORADAS = ['/health', '/api/v1/auth/.well-known'];

const METODO_PARA_ACAO: Record<string, 'CREATE' | 'READ' | 'UPDATE' | 'DELETE' | 'SEARCH'> = {
  GET: 'READ',
  POST: 'CREATE',
  PUT: 'UPDATE',
  PATCH: 'UPDATE',
  DELETE: 'DELETE',
};

/**
 * Interceptor global de auditoria — registra um AuditEvent por resposta que
 * envolva dado de paciente, permitida ou negada (Regra de Ouro nº 4).
 *
 * O `patientId` vem apenas do usuário autenticado. A versão anterior aceitava
 * `request.query.patientId`, o que permitia a qualquer requisição anônima
 * injetar entradas na trilha de auditoria de um paciente arbitrário.
 */
export const auditInterceptor = async (
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> => {
  try {
    const url = request.url;
    if (IGNORADAS.some((prefixo) => url.startsWith(prefixo))) return;

    const user = request.user;
    // Sem usuário autenticado não há sujeito a quem vincular o registro; a
    // tentativa já foi registrada pelo log da aplicação.
    if (!user?.patientId) return;

    const acao = METODO_PARA_ACAO[request.method] ?? 'READ';
    const comum = {
      patientId: user.patientId,
      agentId: user.sub,
      agentDisplay: user.sub,
      agentType: agentTypeDoPapel(user.role),
      agentOrganizationId: user.organizationId,
      entityType: request.routeOptions?.config?.resourceType ?? 'API_ENDPOINT',
      entityId: url,
    };

    if (reply.statusCode < 400) {
      await auditService.logAccess({ ...comum, action: acao, sourceIp: request.ip, userAgent: request.headers['user-agent'] });
    } else {
      await auditService.logDeniedAccess({ ...comum, reason: `HTTP ${reply.statusCode}` });
    }
  } catch (err) {
    // Nunca derruba a resposta por causa da auditoria — mas o log é ruidoso
    // de propósito: falha em auditar é incidente de conformidade.
    request.log.error({ err }, 'Falha ao registrar AuditEvent no interceptor');
  }
};
