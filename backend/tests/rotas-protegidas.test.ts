import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';

/**
 * Prova, no nível HTTP, que nenhuma rota de dado clínico responde sem token
 * válido — e, em especial, que `?patientId=` não abre mais nada.
 *
 * O Prisma é substituído por um duplo que EXPLODE se for chamado: se alguma
 * requisição anônima chegar ao banco, o teste falha em vez de passar por
 * acaso com uma lista vazia.
 */
const prismaProibido = new Proxy(
  {},
  {
    get(_alvo, modelo: string) {
      if (modelo === 'then' || modelo === '$disconnect' || modelo === '$transaction') return undefined;
      return new Proxy(
        {},
        {
          get(_a, operacao: string) {
            return () => {
              throw new Error(
                `Requisição não autenticada alcançou o banco: prisma.${modelo}.${String(operacao)}()`,
              );
            };
          },
        },
      );
    },
  },
);

vi.mock('../src/config/database.js', () => ({ default: prismaProibido, prisma: prismaProibido }));

let app: FastifyInstance;

beforeAll(async () => {
  const { buildServer } = await import('../src/server.js');
  app = await buildServer();
  await app.ready();
});

afterAll(async () => app?.close());

const ROTAS_PROTEGIDAS: Array<[string, string]> = [
  ['GET', '/api/v1/consents'],
  ['GET', '/api/v1/consents/algum-id'],
  ['POST', '/api/v1/consents'],
  ['DELETE', '/api/v1/consents/algum-id'],
  ['POST', '/api/v1/labs/results'],
  ['GET', '/api/v1/labs/reports'],
  ['GET', '/api/v1/labs/reports/algum-id'],
  ['GET', '/api/v1/labs/reports/algum-id/pdf'],
  ['GET', '/api/v1/portal/summary'],
  ['GET', '/api/v1/portal/timeline'],
  ['GET', '/api/v1/portal/access-history'],
  ['GET', '/api/v1/portal/notifications'],
  ['GET', '/api/v1/audit/my-access-log'],
  ['GET', '/api/v1/audit/system-log'],
  ['GET', '/api/v1/scheduling/appointments'],
  ['POST', '/api/v1/scheduling/appointments'],
  ['POST', '/api/v1/scheduling/schedules'],
  ['GET', '/api/v1/patients/me'],
  ['POST', '/api/v1/patients'],
  ['GET', '/api/v1/employer/patients/pac-ana/aso'],
  ['GET', '/api/v1/clinical/patients/lookup'],
  ['GET', '/api/v1/clinical/patients/pac-ana/reports'],
  ['GET', '/fhir/DiagnosticReport'],
  ['GET', '/fhir/DiagnosticReport/rep-hemograma'],
  ['GET', '/fhir/Patient'],
  ['GET', '/fhir/AuditEvent'],
];

describe('Nenhuma rota clínica responde sem token', () => {
  it.each(ROTAS_PROTEGIDAS)('%s %s → 401', async (method, url) => {
    const res = await app.inject({ method: method as 'GET', url });
    expect(res.statusCode, `${method} ${url} devolveu ${res.statusCode}`).toBe(401);
  });
});

describe('A4 — o vazamento por query string está fechado', () => {
  const TENTATIVAS = [
    '/api/v1/labs/reports?patientId=pac-ana',
    '/api/v1/labs/reports/rep-hemograma?patientId=pac-ana',
    '/api/v1/labs/reports/rep-hemograma/pdf?patientId=pac-ana',
    '/api/v1/portal/timeline?patientId=pac-ana',
    '/api/v1/audit/my-access-log?patientId=pac-ana',
    '/fhir/DiagnosticReport?patient=pac-ana',
  ];

  it.each(TENTATIVAS)('%s não devolve dado a quem não tem token', async (url) => {
    const res = await app.inject({ method: 'GET', url });
    expect(res.statusCode).toBe(401);
    expect(res.body).not.toContain('rep-hemograma');
  });

  it('token forjado com assinatura inválida é rejeitado', async () => {
    // Payload legítimo, assinatura inventada — exatamente o que a versão
    // anterior aceitava, pois só decodificava o base64 sem verificar nada.
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({
        sub: 'invasor',
        role: 'SYSTEM_ADMIN',
        patientId: 'pac-ana',
        iss: 'saude-conectada',
        aud: 'saude-conectada-api',
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    ).toString('base64url');
    const forjado = `${header}.${payload}.${Buffer.from('assinatura-falsa').toString('base64url')}`;

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/labs/reports',
      headers: { authorization: `Bearer ${forjado}` },
    });
    expect(res.statusCode).toBe(401);
  });
});

describe('Rotas públicas continuam públicas', () => {
  it.each([
    ['/health/live', 200],
    ['/fhir/metadata', 200],
    ['/api/v1/auth/.well-known/smart-configuration', 200],
  ] as const)('%s → %i', async (url, esperado) => {
    const res = await app.inject({ method: 'GET', url });
    expect(res.statusCode).toBe(esperado);
  });

  it('liveness responde mesmo com o banco fora', async () => {
    // O duplo de Prisma desta suíte lança em qualquer chamada, então aqui o
    // banco está efetivamente indisponível — e o liveness não pode depender
    // dele, senão o orquestrador reinicia a aplicação por um problema que não
    // é dela.
    const res = await app.inject({ method: 'GET', url: '/health/live' });
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('ok');
  });

  it('readiness devolve 503 quando o banco está inacessível', async () => {
    // O /health anterior devolvia 200 incondicionalmente: um health check que
    // nunca falha não protege ninguém.
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ status: 'indisponivel', banco: 'inacessivel' });
  });

  it('o CapabilityStatement declara os recursos suportados', async () => {
    const res = await app.inject({ method: 'GET', url: '/fhir/metadata' });
    const body = res.json();
    expect(body.resourceType).toBe('CapabilityStatement');
    expect(body.fhirVersion).toBe('4.0.1');
    expect(body.rest[0].resource.map((r: { type: string }) => r.type)).toContain('DiagnosticReport');
  });
});


describe('Break-the-glass exige justificativa registrada', () => {
  /** Token legítimo de um médico, assinado pela própria aplicação. */
  function tokenMedico() {
    return app.jwt.sign({
      sub: 'practitioner:prac-maria',
      role: 'PRACTITIONER',
      practitionerId: 'prac-maria',
      organizationId: 'org-hosp',
    } as never);
  }

  function tokenEmpregador() {
    return app.jwt.sign({
      sub: 'organization:org-emp',
      role: 'EMPLOYER',
      organizationId: 'org-emp',
    } as never);
  }

  // Cada rota com o papel que tem direito a ela — a checagem de permissão
  // acontece ANTES do guard de emergência, e é assim que deve ser.
  const rotasDeEmergencia: Array<[string, string, () => string]> = [
    ['Portal Clínico', '/api/v1/clinical/patients/pac-ana/reports', tokenMedico],
    ['Portal do Empregador', '/api/v1/employer/patients/pac-ana/aso', tokenEmpregador],
  ];

  it.each(rotasDeEmergencia)(
    '%s: override SEM justificativa → 400',
    async (_nome, url, token) => {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: {
          authorization: `Bearer ${token()}`,
          'x-purpose-of-use': 'EMERGENCY',
          'x-emergency-override': 'true',
        },
      });
      // Acesso sem consentimento precisa de motivo que a auditoria possa
      // cobrar depois; antes bastava o booleano.
      expect(res.statusCode).toBe(400);
      expect(res.json().error).toMatch(/X-Emergency-Reason/i);
    },
  );

  it('justificativa curta demais também é recusada', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/clinical/patients/pac-ana/reports',
      headers: {
        authorization: `Bearer ${tokenMedico()}`,
        'x-purpose-of-use': 'EMERGENCY',
        'x-emergency-override': 'true',
        'x-emergency-reason': 'urgente',
      },
    });
    expect(res.statusCode).toBe(400);
  });

  it('sem override, a rota segue o caminho normal (não barra por justificativa)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/clinical/patients/pac-ana/reports',
      headers: { authorization: `Bearer ${tokenMedico()}` },
    });
    // Chega ao serviço e falha no duplo de banco, não no guard de emergência.
    expect(res.statusCode).not.toBe(400);
  });
});

describe('Papéis sem direito à rota são barrados antes do banco', () => {
  function token(role: string, extra: Record<string, unknown> = {}) {
    return app.jwt.sign({ sub: `teste:${role}`, role, ...extra } as never);
  }

  it('empregador não entra no Portal Clínico', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/clinical/patients/pac-ana/reports',
      headers: { authorization: `Bearer ${token('EMPLOYER', { organizationId: 'org-emp' })}` },
    });
    expect(res.statusCode).toBe(403);
  });

  it('laboratório não lê laudo de terceiro pelo Portal Clínico', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/clinical/patients/pac-ana/reports',
      headers: { authorization: `Bearer ${token('LAB_TECHNICIAN', { organizationId: 'org-lab' })}` },
    });
    expect(res.statusCode).toBe(403);
  });

  it('administrador da plataforma não vê conteúdo clínico', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/clinical/patients/pac-ana/reports',
      headers: { authorization: `Bearer ${token('SYSTEM_ADMIN')}` },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toMatch(/não acessa conteúdo clínico/i);
  });
});
