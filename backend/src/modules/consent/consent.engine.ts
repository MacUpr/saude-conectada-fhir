import prisma from '../../config/database.js';
import {
  DataCategory,
  PolicyDecision,
  PurposeOfUse,
  Requestor,
  EMPLOYER_RESTRICTED_CATEGORIES,
  EMERGENCY_OVERRIDE_CATEGORIES,
  SENSITIVE_CATEGORIES,
} from './consent.policies.js';
import { Role } from '../auth/roles.js';

/** Forma mínima de um consentimento para a avaliação — casa com o modelo Prisma. */
interface ConsentimentoAvaliavel {
  id: string;
  status: string;
  actorType: string;
  actorId: string;
  dataCategories: string[];
  purposes: string[];
  provisionType: string;
  periodStart: Date | null;
  periodEnd: Date | null;
}

export interface EvaluateAccessParams {
  patientId: string;
  requestor: Requestor;
  /** Categoria LGPD do dado pedido — não o `resourceType`. */
  dataCategory: DataCategory;
  purpose: PurposeOfUse;
  isEmergency?: boolean;
}

/**
 * Policy Decision Point (PDP) do consentimento LGPD.
 *
 * Decide sobre a **categoria do dado**, não sobre o tipo de recurso FHIR. A
 * versão anterior comparava `resourceType`, e como `OCCUPATIONAL_ASO` e
 * `LAB_RESULTS_STANDARD` mapeiam ambos para `DiagnosticReport`, um empregador
 * autorizado a ver o ASO recebia todos os laudos do paciente — a Regra de Ouro
 * nº 2 quebrada.
 */
export class ConsentEngine {
  /**
   * Consentimentos ativos do paciente. É a única ida ao banco de todo o
   * motor: as duas rotas de decisão (`evaluateAccess` e
   * `getPermittedCategories`) partem daqui e compartilham a mesma avaliação,
   * para que não possam divergir.
   */
  private async carregarConsentimentos(patientId: string): Promise<ConsentimentoAvaliavel[]> {
    return prisma.consent.findMany({
      where: { patientId, status: 'ACTIVE' },
    }) as unknown as Promise<ConsentimentoAvaliavel[]>;
  }

  /** O consentimento nomeia este requerente? */
  private atorCorresponde(consent: ConsentimentoAvaliavel, requestor: Requestor): boolean {
    if (consent.actorType === 'CATEGORY') {
      // Consentimento por categoria de ator (ex.: "médicos do trabalho"):
      // `actorId` guarda o papel. A versão anterior tratava CATEGORY como
      // curinga que casava com QUALQUER requerente.
      return consent.actorId === requestor.role;
    }
    return consent.actorId === requestor.id || consent.actorId === requestor.organizationId;
  }

  private vigente(consent: ConsentimentoAvaliavel, agora: Date): boolean {
    if (consent.periodStart && new Date(consent.periodStart) > agora) return false;
    if (consent.periodEnd && new Date(consent.periodEnd) < agora) return false;
    return true;
  }

  /**
   * Núcleo da avaliação, compartilhado pelas duas rotas de decisão.
   *
   * PERMIT e DENY são aplicados em **duas passadas separadas**: todos os
   * permits primeiro, todas as negações depois. Antes, as provisões eram
   * aplicadas na ordem em que o banco devolvesse as linhas, então uma negação
   * lida antes do permit correspondente era simplesmente anulada.
   */
  private avaliar(
    consents: ConsentimentoAvaliavel[],
    requestor: Requestor,
    purpose: PurposeOfUse,
  ): { categorias: Set<DataCategory>; matchedConsentId?: string } {
    const agora = new Date();

    const aplicaveis = consents.filter(
      (c) =>
        c.status === 'ACTIVE' &&
        this.vigente(c, agora) &&
        c.purposes.includes(purpose) &&
        this.atorCorresponde(c, requestor),
    );

    const categorias = new Set<DataCategory>();
    let matchedConsentId: string | undefined;

    // 1ª passada — concessões.
    for (const c of aplicaveis) {
      if (c.provisionType !== 'PERMIT') continue;

      const ehCuringaDeCategoria = c.actorType === 'CATEGORY';
      for (const cat of c.dataCategories as DataCategory[]) {
        // Dado sensível (Art. 11 §1º LGPD) exige consentimento que nomeie o
        // ator; nunca é concedido por um consentimento genérico de papel.
        if (ehCuringaDeCategoria && SENSITIVE_CATEGORIES.includes(cat)) continue;
        categorias.add(cat);
      }
      matchedConsentId ??= c.id;
    }

    // 2ª passada — negações, que sempre prevalecem.
    for (const c of aplicaveis) {
      if (c.provisionType !== 'DENY') continue;
      for (const cat of c.dataCategories as DataCategory[]) {
        categorias.delete(cat);
      }
    }

    return { categorias, matchedConsentId };
  }

  /**
   * Categorias que este requerente pode ver deste paciente, para esta
   * finalidade. É o mesmo conjunto sobre o qual `evaluateAccess` responde.
   */
  public async getPermittedCategories(
    patientId: string,
    requestor: Requestor,
    purpose: PurposeOfUse,
    isEmergency = false,
  ): Promise<DataCategory[]> {
    // Empregador: teto absoluto, aplicado antes de qualquer outra regra.
    if (requestor.role === Role.EMPLOYER) {
      const consents = await this.carregarConsentimentos(patientId);
      const { categorias } = this.avaliar(consents, requestor, purpose);
      return EMPLOYER_RESTRICTED_CATEGORIES.filter((c) => categorias.has(c));
    }

    if (isEmergency && purpose === PurposeOfUse.EMERGENCY) {
      return [...EMERGENCY_OVERRIDE_CATEGORIES];
    }

    const consents = await this.carregarConsentimentos(patientId);
    const { categorias } = this.avaliar(consents, requestor, purpose);
    return [...categorias];
  }

  /**
   * Decide se o requerente pode acessar dado da categoria indicada.
   */
  public async evaluateAccess(params: EvaluateAccessParams): Promise<PolicyDecision> {
    const { patientId, requestor, dataCategory, purpose, isEmergency = false } = params;

    // 1. Teto do empregador — Regra de Ouro nº 2. Vem primeiro de propósito:
    //    nem emergência abre exame, diagnóstico ou saúde mental ao empregador.
    if (requestor.role === Role.EMPLOYER && !EMPLOYER_RESTRICTED_CATEGORIES.includes(dataCategory)) {
      return {
        allowed: false,
        filteredCategories: [],
        reason: 'Empregadores têm acesso restrito estritamente a ASO/aptidão ocupacional.',
      };
    }

    // 2. Break-the-glass. Nunca abre categoria sensível: `RESTRICTED_SENSITIVE`
    //    não consta de EMERGENCY_OVERRIDE_CATEGORIES.
    if (isEmergency && purpose === PurposeOfUse.EMERGENCY && requestor.role !== Role.EMPLOYER) {
      const permitido = EMERGENCY_OVERRIDE_CATEGORIES.includes(dataCategory);
      return {
        allowed: permitido,
        filteredCategories: permitido ? [...EMERGENCY_OVERRIDE_CATEGORIES] : [],
        reason: permitido
          ? 'Acesso de emergência (break-the-glass) concedido — sujeito a auditoria severa.'
          : 'Emergência não autoriza categorias sensíveis (LGPD Art. 11 §1º).',
      };
    }

    // 3. Avaliação dos consentimentos.
    const consents = await this.carregarConsentimentos(patientId);
    const { categorias, matchedConsentId } = this.avaliar(consents, requestor, purpose);

    if (categorias.size === 0) {
      return {
        allowed: false,
        filteredCategories: [],
        reason: 'Nenhum consentimento ativo e vigente autoriza esta solicitação.',
      };
    }

    const permitidas = [...categorias];

    if (!categorias.has(dataCategory)) {
      return {
        allowed: false,
        filteredCategories: permitidas,
        reason: `Consentimento existe, mas não cobre a categoria ${dataCategory}.`,
      };
    }

    return {
      allowed: true,
      matchedConsentId,
      filteredCategories: permitidas,
      reason: 'Acesso permitido pelas políticas de consentimento ativas.',
    };
  }

  /**
   * Filtra uma lista de recursos, mantendo apenas os cuja `dataCategory` está
   * autorizada. A versão anterior filtrava por `resourceType` — o que fazia um
   * empregador autorizado ao ASO receber todos os `DiagnosticReport`.
   */
  public async filterResourcesByConsent<T extends { dataCategory?: string | null }>(
    resources: T[],
    patientId: string,
    requestor: Requestor,
    purpose: PurposeOfUse,
    isEmergency = false,
  ): Promise<T[]> {
    const permitidas = new Set(
      await this.getPermittedCategories(patientId, requestor, purpose, isEmergency),
    );
    return resources.filter((r) => !!r.dataCategory && permitidas.has(r.dataCategory as DataCategory));
  }
}

export default ConsentEngine;
