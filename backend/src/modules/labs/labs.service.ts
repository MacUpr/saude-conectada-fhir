import prisma from '../../config/database.js';
import { RawLabPayload, parseLabResults } from './labs.parser.js';
import { storeLabPdf } from './labs.storage.js';
import { AppError } from '../../middlewares/error-handler.js';
import { NotificationService } from '../patient-portal/portal.notifications.js';
import crypto from 'crypto';

export class LabService {
  private readonly notificacoes = new NotificationService();

  async ingestLabResult(payload: RawLabPayload): Promise<{ reportId: string, patientId: string, observationCount: number }> {
    const parsed = parseLabResults(payload);

    // 1. Look up patient by CPF
    const patient = await prisma.patient.findUnique({ where: { cpf: parsed.patientCpf } });
    if (!patient) throw new AppError(404, 'Patient not found');

    // 2. Look up lab organization by CNES
    const org = await prisma.organization.findUnique({ where: { cnes: parsed.labCnes } });
    if (!org) throw new AppError(404, 'Lab organization not found');

    const reportId = crypto.randomUUID();

    // 3. Store PDF securely in S3
    const storedDoc = await storeLabPdf(patient.id, reportId, parsed.pdfBase64);

    // 4. Transaction to create DiagnosticReport + Observations + DocumentReference
    await prisma.$transaction(async (tx) => {
      await tx.diagnosticReport.create({
        data: {
          id: reportId,
          patientId: patient.id,
          organizationId: org.id,
          status: 'FINAL',
          category: parsed.category,
          dataCategory: parsed.dataCategory,
          loincCode: parsed.loincCode,
          title: `Exame: ${parsed.category}`,
          performedAt: parsed.performedDate,
          issuedAt: new Date(),
        },
      });

      // Uma inserção por analito significava N idas ao banco dentro da
      // transação; um hemograma completo tem dezenas de componentes.
      await tx.observation.createMany({
        data: parsed.observations.map((obs) => {
          // "12.0-17.5" -> { low, high }
          let refLow: number | null = null;
          let refHigh: number | null = null;
          if (obs.referenceRange) {
            const partes = obs.referenceRange.split('-').map((s) => parseFloat(s.trim()));
            if (partes.length === 2 && !isNaN(partes[0]) && !isNaN(partes[1])) {
              [refLow, refHigh] = partes;
            }
          }

          return {
            diagnosticReportId: reportId,
            dataCategory: parsed.dataCategory,
            loincCode: obs.loinc,
            component: obs.component,
            valueQuantity: typeof obs.value === 'number' ? obs.value : null,
            valueString: typeof obs.value === 'string' ? obs.value : String(obs.value),
            unit: obs.unit,
            referenceRangeLow: refLow,
            referenceRangeHigh: refHigh,
          };
        }),
      });

      await tx.documentReference.create({
        data: {
          diagnosticReportId: reportId,
          patientId: patient.id,
          type: parsed.dataCategory === 'OCCUPATIONAL_ASO' ? 'ASO' : 'LAB_REPORT',
          dataCategory: parsed.dataCategory,
          s3Key: storedDoc.s3Key,
          mimeType: 'application/pdf',
          sizeBytes: storedDoc.sizeBytes,
          hash: storedDoc.hash,
        },
      });
    });

    // 5. Notifica o paciente — passo 6 do Fluxo 1. Antes era um console.log.
    //    A falha na notificação não invalida a ingestão do laudo.
    try {
      await this.notificacoes.notifyNewLabResult(patient.id, `Exame: ${parsed.category}`, reportId);
    } catch (err) {
      console.error('[labs] laudo gravado, mas a notificação falhou', err);
    }

    return {
      reportId,
      patientId: patient.id,
      observationCount: parsed.observations.length,
    };
  }

  async getPatientReports(patientId: string, filters?: any) {
    return prisma.diagnosticReport.findMany({
      where: { patientId, ...filters },
      include: {
        observations: true,
      },
      orderBy: { performedAt: 'desc' },
    });
  }

  async getReportById(reportId: string, patientId: string) {
    const report = await prisma.diagnosticReport.findFirst({
      where: { id: reportId, patientId },
      include: {
        observations: true,
        documentReferences: true,
      },
    });
    if (!report) throw new AppError(404, 'Report not found');
    return report;
  }
}
