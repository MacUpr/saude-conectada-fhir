import prisma from '../../config/database.js';
import { ConsentEngine } from '../consent/consent.engine.js';
import { DataCategory } from '../consent/consent.policies.js';
import { auditarLeitura, ContextoAcesso } from '../audit/audit.acesso.js';
import { patientToFhir } from '../../fhir/patient.js';
import { diagnosticReportToFhir, observationsToFhir } from '../../fhir/diagnostic-report.js';
import { documentReferenceToFhir } from '../../fhir/document-reference.js';
import { appointmentToFhir } from '../../fhir/appointment.js';
import { auditEventToFhir } from '../../fhir/audit-event.js';
import type { FHIRResource } from '../../fhir/types.js';

/** Teto de registros carregados por consulta antes da filtragem. */
const LIMITE_CARGA = 1000;

const motor = new ConsentEngine();

/** Recursos expostos pela superfície FHIR. */
export const RECURSOS_SUPORTADOS = [
  'Patient',
  'DiagnosticReport',
  'Observation',
  'DocumentReference',
  'Appointment',
  'AuditEvent',
] as const;

export type RecursoSuportado = (typeof RECURSOS_SUPORTADOS)[number];

/** O contexto de leitura é o mesmo do Portal Clínico e do Empregador. */
export type ContextoBusca = ContextoAcesso;

/**
 * Camada FHIR de leitura.
 *
 * Os seis conversores de `src/fhir/` — que existiam desde o início e não eram
 * importados por módulo nenhum — passam a ser o formato de saída aqui.
 *
 * A decisão de acesso NÃO vive neste serviço: ele delega ao `ConsentEngine`,
 * o mesmo que atende `/api/v1/...`. Se as duas superfícies divergissem, uma
 * delas estaria contornando o consentimento.
 */
export class FhirService {
  /**
   * Busca por paciente, já filtrada por consentimento.
   *
   * Rotas de busca devolvem lista heterogênea (um `DiagnosticReport` pode ser
   * hemograma, ASO ou saúde mental), então a filtragem é por item — não há
   * uma categoria única para declarar na rota.
   */
  async buscar(
    recurso: RecursoSuportado,
    ctx: ContextoBusca,
    paginacao: { count: number; offset: number } = { count: 50, offset: 0 },
  ): Promise<{ recursos: FHIRResource[]; total: number; count: number; offset: number }> {
    const brutos = await this.carregar(recurso, ctx.patientId);

    // A filtragem por consentimento acontece ANTES da paginação: paginar
    // primeiro faria a página conter o que o consentimento não cobre, e o
    // `total` anunciaria dado que o requerente não pode ver.
    const permitidos = await motor.filterResourcesByConsent(
      brutos as Array<{ dataCategory?: string | null }>,
      ctx.patientId,
      ctx.requestor,
      ctx.purpose,
      ctx.isEmergency,
    );

    await auditarLeitura(ctx, recurso, permitidos.length, brutos.length);

    const pagina = permitidos.slice(paginacao.offset, paginacao.offset + paginacao.count);

    return {
      recursos: pagina.map((r) => this.converter(recurso, r)),
      // `total` no FHIR é o tamanho do conjunto de resultados, não da página.
      total: permitidos.length,
      count: paginacao.count,
      offset: paginacao.offset,
    };
  }

  /** Leitura por id: decide sobre a categoria do próprio recurso. */
  async ler(recurso: RecursoSuportado, id: string, ctx: ContextoBusca): Promise<FHIRResource | null> {
    const brutos = await this.carregar(recurso, ctx.patientId);
    const alvo = brutos.find((r) => (r as { id: string }).id === id);
    if (!alvo) return null;

    const categoria = (alvo as { dataCategory?: string }).dataCategory as DataCategory | undefined;
    if (!categoria) return null;

    const decisao = await motor.evaluateAccess({
      patientId: ctx.patientId,
      requestor: ctx.requestor,
      dataCategory: categoria,
      purpose: ctx.purpose,
      isEmergency: ctx.isEmergency,
    });

    await auditarLeitura(ctx, recurso, decisao.allowed ? 1 : 0, 1, decisao.reason);

    return decisao.allowed ? this.converter(recurso, alvo) : null;
  }

  /**
   * Carrega os registros brutos, sempre com `dataCategory` presente — é o
   * campo sobre o qual o motor decide.
   */
  private async carregar(recurso: RecursoSuportado, patientId: string): Promise<unknown[]> {
    switch (recurso) {
      case 'Patient': {
        const p = await prisma.patient.findUnique({ where: { id: patientId } });
        // O cadastro do cidadão é dado de identificação, não categoria
        // clínica: rotulamos como GENERAL_HEALTH para passar pelo mesmo motor.
        return p ? [{ ...p, dataCategory: DataCategory.GENERAL_HEALTH }] : [];
      }
      case 'DiagnosticReport':
        return prisma.diagnosticReport.findMany({
          where: { patientId },
          include: { observations: { select: { id: true } } },
          orderBy: { performedAt: 'desc' },
        });
      case 'Observation':
        return prisma.observation.findMany({
          where: { diagnosticReport: { patientId } },
          include: { diagnosticReport: { select: { patientId: true } } },
          orderBy: { createdAt: 'desc' },
        });
      case 'DocumentReference':
        return prisma.documentReference.findMany({ where: { patientId }, orderBy: { createdAt: 'desc' } });
      case 'Appointment': {
        const agendamentos = await prisma.appointment.findMany({
          where: { patientId },
          orderBy: { scheduledStart: 'desc' },
        });
        // Agendamento não é resultado clínico; entra como histórico geral.
        return agendamentos.map((a) => ({ ...a, dataCategory: DataCategory.GENERAL_HEALTH }));
      }
      case 'AuditEvent': {
        const eventos = await prisma.auditEvent.findMany({
          where: { patientId },
          orderBy: { recorded: 'desc' },
          // Teto de segurança contra trilha muito longa; a paginação da
          // resposta é feita depois da filtragem por consentimento.
          take: LIMITE_CARGA,
        });
        return eventos.map((e) => ({ ...e, dataCategory: DataCategory.GENERAL_HEALTH }));
      }
    }
  }

  private converter(recurso: RecursoSuportado, bruto: unknown): FHIRResource {
    switch (recurso) {
      case 'Patient':
        return patientToFhir(bruto);
      case 'DiagnosticReport':
        return diagnosticReportToFhir(bruto);
      case 'Observation':
        return observationsToFhir([bruto])[0];
      case 'DocumentReference':
        return documentReferenceToFhir(bruto);
      case 'Appointment':
        return appointmentToFhir(bruto);
      case 'AuditEvent':
        return auditEventToFhir(bruto);
    }
  }

}

export default FhirService;

