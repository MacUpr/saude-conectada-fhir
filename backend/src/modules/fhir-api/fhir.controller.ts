import { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { FhirService, RECURSOS_SUPORTADOS, RecursoSuportado, ContextoBusca } from './fhir.service.js';
import { Role } from '../auth/roles.js';
import { requerenteDaRequisicao, finalidadeDaRequisicao } from '../../middlewares/consent-enforcement.js';
import env from '../../config/env.js';

/** Devolve um OperationOutcome — o formato de erro do FHIR. */
function operationOutcome(reply: FastifyReply, status: number, severity: string, code: string, texto: string) {
  return reply.status(status).send({
    resourceType: 'OperationOutcome',
    issue: [{ severity, code, diagnostics: texto }],
  });
}

function ehRecursoSuportado(v: string): v is RecursoSuportado {
  return (RECURSOS_SUPORTADOS as readonly string[]).includes(v);
}

/**
 * Superfície FHIR R4 para integradores (laboratórios, hospitais, RNDS).
 *
 * Coexiste com `/api/v1/...`, que serve o app do cidadão. As duas passam pelo
 * MESMO `ConsentEngine`: aqui não há nenhuma regra de acesso própria.
 */
export const fhirController: FastifyPluginAsync = async (fastify) => {
  const service = new FhirService();

  /** GET /fhir/metadata — CapabilityStatement. Público, como manda o padrão. */
  fastify.get('/metadata', async (_request, reply) => {
    return reply.send({
      resourceType: 'CapabilityStatement',
      status: 'active',
      date: new Date().toISOString(),
      publisher: 'Plataforma Unificada de Saúde Conectada',
      kind: 'instance',
      software: { name: 'saude-conectada-backend' },
      implementation: { description: 'API FHIR R4 com enforcement de consentimento LGPD' },
      fhirVersion: '4.0.1',
      format: ['application/fhir+json'],
      rest: [
        {
          mode: 'server',
          security: {
            service: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/restful-security-service', code: 'SMART-on-FHIR' }] }],
            extension: [
              {
                url: 'http://fhir-registry.smarthealthit.org/StructureDefinition/oauth-uris',
                extension: [{ url: 'token', valueUri: `http://localhost:${env.PORT}/api/v1/auth/token` }],
              },
            ],
          },
          resource: RECURSOS_SUPORTADOS.map((tipo) => ({
            type: tipo,
            interaction: [{ code: 'read' }, { code: 'search-type' }],
            searchParam: [
              { name: 'patient', type: 'reference' },
              { name: '_count', type: 'number' },
              { name: '_offset', type: 'number' },
            ],
          })),
        },
      ],
    });
  });

  // As rotas de dado ficam num escopo próprio: em Fastify, `addHook` vale
  // para TODO o contexto encapsulado — inclusive as rotas declaradas antes —
  // e o hook aplicado direto no plugin também travava `/fhir/metadata`, que
  // por padrão do FHIR é público.
  await fastify.register(async (protegido) => {
    protegido.addHook('preHandler', protegido.authenticate);

  /**
   * Monta o contexto de decisão. O paciente alvo vem de `?patient=` ou, para
   * o próprio cidadão, do token.
   */
  function contexto(request: FastifyRequest): ContextoBusca | null {
    const user = request.user!;
    const query = request.query as Record<string, string | undefined>;
    const alvo = query.patient ?? (user.role === Role.PATIENT ? user.patientId : undefined);
    if (!alvo) return null;

    // Paciente só busca sobre si mesmo — sem isso, `?patient=` de outro
    // cidadão passaria pelo motor como se fosse um terceiro autorizado.
    if (user.role === Role.PATIENT && alvo !== user.patientId) return null;

    return {
      patientId: alvo,
      requestor: requerenteDaRequisicao(request),
      requestorRole: user.role,
      requestorSub: user.sub,
      purpose: finalidadeDaRequisicao(request),
      isEmergency: request.headers['x-emergency-override'] === 'true',
      sourceIp: request.ip,
    };
  }

  /** GET /fhir/:resourceType?patient=... — busca. */
  protegido.get('/:resourceType', async (request, reply) => {
    const { resourceType } = request.params as { resourceType: string };
    if (!ehRecursoSuportado(resourceType)) {
      return operationOutcome(reply, 404, 'error', 'not-supported', `Recurso ${resourceType} não suportado.`);
    }

    if (request.user!.role === Role.SYSTEM_ADMIN) {
      return operationOutcome(reply, 403, 'error', 'forbidden', 'O administrador da plataforma não acessa conteúdo clínico.');
    }

    const ctx = contexto(request);
    if (!ctx) {
      return operationOutcome(reply, 400, 'error', 'required', 'Informe o parâmetro `patient`.');
    }

    const query = request.query as Record<string, string | undefined>;
    // `_count` e `_offset` são os parâmetros de paginação do FHIR. Antes a
    // busca devolvia tudo de uma vez, sem teto e sem `link`.
    const count = Math.min(Math.max(Number(query._count) || 50, 1), 200);
    const offset = Math.max(Number(query._offset) || 0, 0);

    const resultado = await service.buscar(resourceType, ctx, { count, offset });

    const urlBase = `/fhir/${resourceType}?patient=${encodeURIComponent(ctx.patientId)}`;
    const link: Array<{ relation: string; url: string }> = [
      { relation: 'self', url: `${urlBase}&_count=${count}&_offset=${offset}` },
    ];
    if (offset + count < resultado.total) {
      link.push({ relation: 'next', url: `${urlBase}&_count=${count}&_offset=${offset + count}` });
    }
    if (offset > 0) {
      link.push({
        relation: 'previous',
        url: `${urlBase}&_count=${count}&_offset=${Math.max(offset - count, 0)}`,
      });
    }

    return reply.type('application/fhir+json').send({
      resourceType: 'Bundle',
      type: 'searchset',
      total: resultado.total,
      link,
      entry: resultado.recursos.map((resource) => ({ resource })),
    });
  });

  /** GET /fhir/:resourceType/:id?patient=... — leitura. */
  protegido.get('/:resourceType/:id', async (request, reply) => {
    const { resourceType, id } = request.params as { resourceType: string; id: string };
    if (!ehRecursoSuportado(resourceType)) {
      return operationOutcome(reply, 404, 'error', 'not-supported', `Recurso ${resourceType} não suportado.`);
    }

    if (request.user!.role === Role.SYSTEM_ADMIN) {
      return operationOutcome(reply, 403, 'error', 'forbidden', 'O administrador da plataforma não acessa conteúdo clínico.');
    }

    const ctx = contexto(request);
    if (!ctx) {
      return operationOutcome(reply, 400, 'error', 'required', 'Informe o parâmetro `patient`.');
    }

    const recurso = await service.ler(resourceType, id, ctx);
    if (!recurso) {
      // 404 e não 403 de propósito: distinguir "não existe" de "existe e você
      // não pode ver" revelaria a existência do dado a quem não pode vê-lo.
      return operationOutcome(reply, 404, 'error', 'not-found', 'Recurso não encontrado ou não autorizado.');
    }

    return reply.type('application/fhir+json').send(recurso);
  });
  });
};

export default fhirController;
