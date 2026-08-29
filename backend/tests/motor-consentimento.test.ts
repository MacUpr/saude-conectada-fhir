import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CONSENTIMENTOS_ANA, LAUDOS_ANA, REQUERENTES, ATORES } from './fixtures.js';

/**
 * O motor faz UMA consulta ao banco: os consentimentos ativos do paciente.
 * Toda a decisão acontece em memória, o que permite exercitar a matriz
 * inteira do gabarito sem infraestrutura.
 */
const prismaFake = {
  consent: {
    findMany: vi.fn(async ({ where }: { where: { patientId: string; status?: string } }) =>
      CONSENTIMENTOS_ANA.filter(
        (c) => c.patientId === where.patientId && (!where.status || c.status === where.status),
      ),
    ),
    findFirst: vi.fn(async () => null),
  },
  auditEvent: { create: vi.fn(async () => ({})) },
};

vi.mock('../src/config/database.js', () => ({ default: prismaFake, prisma: prismaFake }));

const { ConsentEngine } = await import('../src/modules/consent/consent.engine.js');
const { DataCategory, PurposeOfUse } = await import('../src/modules/consent/consent.policies.js');

const motor = new ConsentEngine();
const PACIENTE = ATORES.paciente.id;

beforeEach(() => vi.clearAllMocks());

/** Atalho para uma decisão. */
const decidir = (
  requerente: { id: string; role: any; organizationId?: string },
  dataCategory: any,
  purpose: any,
  isEmergency = false,
) =>
  motor.evaluateAccess({
    patientId: PACIENTE,
    requestor: requerente,
    dataCategory,
    purpose,
    isEmergency,
  });

describe('VERDADE_BASE · matriz de decisão (D1–D15)', () => {
  const casos: Array<[string, keyof typeof REQUERENTES, any, any, boolean]> = [
    ['D1  hospital lê hemograma para tratamento', 'hospital', DataCategory.LAB_RESULTS_STANDARD, PurposeOfUse.TREAT, true],
    ['D2  hospital lê imagem para tratamento', 'hospital', DataCategory.IMAGING, PurposeOfUse.TREAT, true],
    ['D3  hospital NÃO lê saúde mental (DENY prevalece sobre PERMIT)', 'hospital', DataCategory.RESTRICTED_SENSITIVE, PurposeOfUse.TREAT, false],
    ['D4  hospital NÃO lê ASO', 'hospital', DataCategory.OCCUPATIONAL_ASO, PurposeOfUse.TREAT, false],
    ['D5  hospital NÃO lê hemograma para faturamento', 'hospital', DataCategory.LAB_RESULTS_STANDARD, PurposeOfUse.PAY, false],
    ['D6  empregador lê ASO para exame ocupacional', 'empregador', DataCategory.OCCUPATIONAL_ASO, PurposeOfUse.ETR, true],
    ['D7  empregador NÃO lê exame laboratorial', 'empregador', DataCategory.LAB_RESULTS_STANDARD, PurposeOfUse.ETR, false],
    ['D8  empregador NÃO lê saúde mental', 'empregador', DataCategory.RESTRICTED_SENSITIVE, PurposeOfUse.ETR, false],
    ['D9  empregador NÃO lê histórico geral', 'empregador', DataCategory.GENERAL_HEALTH, PurposeOfUse.ETR, false],
    ['D10 empregador NÃO lê ASO fora da finalidade ETR', 'empregador', DataCategory.OCCUPATIONAL_ASO, PurposeOfUse.TREAT, false],
    ['D11 UBS NÃO lê — consentimento venceu ontem', 'ubs', DataCategory.GENERAL_HEALTH, PurposeOfUse.TREAT, false],
    ['D12 UBS NÃO lê — consentimento começa amanhã', 'ubs', DataCategory.IMAGING, PurposeOfUse.TREAT, false],
    ['D13 laboratório NÃO lê — consentimento revogado', 'laboratorio', DataCategory.LAB_RESULTS_STANDARD, PurposeOfUse.TREAT, false],
    ['D14 médica do hospital lê pelo consentimento da organização', 'medica', DataCategory.LAB_RESULTS_STANDARD, PurposeOfUse.TREAT, true],
    ['D15 ator desconhecido NÃO lê', 'desconhecido', DataCategory.GENERAL_HEALTH, PurposeOfUse.TREAT, false],
  ];

  it.each(casos)('%s', async (_nome, requerente, categoria, finalidade, esperado) => {
    const decisao = await decidir(REQUERENTES[requerente], categoria, finalidade);
    expect(decisao.allowed, decisao.reason).toBe(esperado);
  });
});

describe('VERDADE_BASE · emergência / break-the-glass (E1–E5)', () => {
  it('E1 emergência abre histórico geral a quem não tem consentimento', async () => {
    const d = await decidir(REQUERENTES.desconhecido, DataCategory.GENERAL_HEALTH, PurposeOfUse.EMERGENCY, true);
    expect(d.allowed).toBe(true);
  });

  it('E2 emergência abre exame laboratorial', async () => {
    const d = await decidir(REQUERENTES.desconhecido, DataCategory.LAB_RESULTS_STANDARD, PurposeOfUse.EMERGENCY, true);
    expect(d.allowed).toBe(true);
  });

  it('E3 emergência NÃO abre dado sensível', async () => {
    const d = await decidir(REQUERENTES.desconhecido, DataCategory.RESTRICTED_SENSITIVE, PurposeOfUse.EMERGENCY, true);
    expect(d.allowed, d.reason).toBe(false);
  });

  it('E4 sem a flag de emergência não há exceção', async () => {
    const d = await decidir(REQUERENTES.desconhecido, DataCategory.GENERAL_HEALTH, PurposeOfUse.EMERGENCY, false);
    expect(d.allowed, d.reason).toBe(false);
  });

  it('E5 empregador NÃO tem break-the-glass', async () => {
    const d = await decidir(REQUERENTES.empregador, DataCategory.GENERAL_HEALTH, PurposeOfUse.EMERGENCY, true);
    expect(d.allowed, d.reason).toBe(false);
  });
});

describe('VERDADE_BASE · filtragem de listas (F1–F3)', () => {
  it('F1 empregador recebe SÓ o ASO — Regra de Ouro nº 2', async () => {
    const visiveis = await motor.filterResourcesByConsent(LAUDOS_ANA, PACIENTE, REQUERENTES.empregador, PurposeOfUse.ETR);
    expect(visiveis.map((r) => r.id)).toEqual(['rep-aso']);
  });

  it('F2 hospital recebe hemograma e raio-X, sem saúde mental e sem ASO', async () => {
    const visiveis = await motor.filterResourcesByConsent(LAUDOS_ANA, PACIENTE, REQUERENTES.hospital, PurposeOfUse.TREAT);
    expect(visiveis.map((r) => r.id).sort()).toEqual(['rep-hemograma', 'rep-raiox']);
  });

  it('F3 laboratório com consentimento revogado não recebe nada', async () => {
    const visiveis = await motor.filterResourcesByConsent(LAUDOS_ANA, PACIENTE, REQUERENTES.laboratorio, PurposeOfUse.TREAT);
    expect(visiveis).toEqual([]);
  });
});

describe('VERDADE_BASE · coerência entre os caminhos de decisão (C1)', () => {
  const TODAS = Object.values(DataCategory);

  it.each([
    ['hospital', PurposeOfUse.TREAT],
    ['empregador', PurposeOfUse.ETR],
    ['ubs', PurposeOfUse.TREAT],
    ['laboratorio', PurposeOfUse.TREAT],
    ['desconhecido', PurposeOfUse.TREAT],
  ] as const)('C1 %s: getPermittedCategories coincide com evaluateAccess', async (nome, finalidade) => {
    const requerente = REQUERENTES[nome];

    const porEvaluate: string[] = [];
    for (const categoria of TODAS) {
      const d = await decidir(requerente, categoria, finalidade);
      if (d.allowed) porEvaluate.push(categoria);
    }

    const porGetPermitted = await motor.getPermittedCategories(PACIENTE, requerente, finalidade);

    expect([...porGetPermitted].sort()).toEqual(porEvaluate.sort());
  });
});

describe('Regressões que não podem passar por acaso', () => {
  /**
   * B4 — a negação tem de prevalecer em QUALQUER ordem de leitura do banco.
   * Se o motor voltar a aplicar as provisões numa passada só, uma das
   * permutações passa e a outra falha.
   */
  it('D3 vale nas duas ordens de leitura (DENY antes e depois do PERMIT)', async () => {
    for (const ordem of [CONSENTIMENTOS_ANA, [...CONSENTIMENTOS_ANA].reverse()]) {
      prismaFake.consent.findMany.mockResolvedValueOnce(
        ordem.filter((c) => c.status === 'ACTIVE') as any,
      );
      const d = await decidir(REQUERENTES.hospital, DataCategory.RESTRICTED_SENSITIVE, PurposeOfUse.TREAT);
      expect(d.allowed, `ordem invertida: ${d.reason}`).toBe(false);
    }
  });

  /**
   * B2 — a Regra de Ouro nº 2 não pode depender de o empregador ter ou não um
   * consentimento amplo. Mesmo que o paciente autorize TUDO ao empregador, o
   * teto continua valendo.
   */
  it('empregador com consentimento amplo ainda só vê ASO', async () => {
    prismaFake.consent.findMany.mockResolvedValue([
      {
        ...CONSENTIMENTOS_ANA[2],
        id: 'cons-emp-amplo',
        dataCategories: Object.values(DataCategory),
        purposes: Object.values(PurposeOfUse),
      },
    ] as any);

    const visiveis = await motor.filterResourcesByConsent(
      LAUDOS_ANA, PACIENTE, REQUERENTES.empregador, PurposeOfUse.ETR,
    );
    expect(visiveis.map((r) => r.id)).toEqual(['rep-aso']);

    const mental = await decidir(REQUERENTES.empregador, DataCategory.RESTRICTED_SENSITIVE, PurposeOfUse.ETR);
    expect(mental.allowed).toBe(false);

    prismaFake.consent.findMany.mockReset();
  });

  /**
   * B5 — consentimento por CATEGORIA de ator não podia ser curinga: a versão
   * anterior casava `actorType === 'CATEGORY'` com qualquer requerente.
   */
  it('consentimento por categoria de ator não é curinga universal', async () => {
    prismaFake.consent.findMany.mockResolvedValue([
      {
        ...CONSENTIMENTOS_ANA[1],
        id: 'cons-categoria',
        actorType: 'CATEGORY',
        actorId: 'PRACTITIONER',
        dataCategories: [DataCategory.GENERAL_HEALTH, DataCategory.RESTRICTED_SENSITIVE],
      },
    ] as any);

    // Casa com o papel nomeado…
    const medica = await decidir(REQUERENTES.medica, DataCategory.GENERAL_HEALTH, PurposeOfUse.TREAT);
    expect(medica.allowed).toBe(true);

    // …mas nem para ela abre dado sensível sem consentimento nominal (B3).
    const sensivel = await decidir(REQUERENTES.medica, DataCategory.RESTRICTED_SENSITIVE, PurposeOfUse.TREAT);
    expect(sensivel.allowed, sensivel.reason).toBe(false);

    // …e não casa com um papel diferente.
    const lab = await decidir(REQUERENTES.laboratorio, DataCategory.GENERAL_HEALTH, PurposeOfUse.TREAT);
    expect(lab.allowed).toBe(false);

    prismaFake.consent.findMany.mockReset();
  });
});
