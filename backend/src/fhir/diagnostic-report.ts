import { FHIRDiagnosticReport, FHIRObservation } from './types.js';

export class DiagnosticReportBuilder {
  private report: FHIRDiagnosticReport;
  private observations: FHIRObservation[] = [];

  constructor() {
    this.report = {
      resourceType: 'DiagnosticReport',
      status: 'final',
      code: { coding: [] },
      performer: [],
      result: [],
      presentedForm: []
    };
  }

  setPatient(ref: string): this {
    this.report.subject = { reference: ref };
    return this;
  }

  setPerformer(orgRef?: string, practRef?: string): this {
    if (orgRef) this.report.performer?.push({ reference: orgRef });
    if (practRef) this.report.performer?.push({ reference: practRef });
    return this;
  }

  setStatus(status: FHIRDiagnosticReport['status']): this {
    this.report.status = status;
    return this;
  }

  setCategory(cat: string): this {
    this.report.category = [{
      coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0074', code: cat }]
    }];
    return this;
  }

  setCode(loinc: string, display?: string): this {
    this.report.code = {
      coding: [{ system: 'http://loinc.org', code: loinc, display }],
      text: display
    };
    return this;
  }

  setEffective(date: string): this {
    this.report.effectiveDateTime = date;
    return this;
  }

  setIssued(date: string): this {
    this.report.issued = date;
    return this;
  }

  setConclusion(text: string): this {
    (this.report as any).conclusion = text;
    return this;
  }

  addObservation(obsData: { loincCode: string; display?: string; value: number; unit: string; refRangeLow?: number; refRangeHigh?: number; interpretation?: string }): this {
    const obsId = `obs-${Math.random().toString(36).substring(7)}`;
    
    const obs: FHIRObservation = {
      resourceType: 'Observation',
      id: obsId,
      status: 'final',
      code: { coding: [{ system: 'http://loinc.org', code: obsData.loincCode, display: obsData.display }] },
      subject: this.report.subject,
      valueQuantity: {
        value: obsData.value,
        unit: obsData.unit,
        system: 'http://unitsofmeasure.org'
      },
      referenceRange: []
    };

    if (obsData.refRangeLow !== undefined || obsData.refRangeHigh !== undefined) {
      const range: any = {};
      if (obsData.refRangeLow !== undefined) range.low = { value: obsData.refRangeLow, unit: obsData.unit };
      if (obsData.refRangeHigh !== undefined) range.high = { value: obsData.refRangeHigh, unit: obsData.unit };
      obs.referenceRange?.push(range);
    }

    if (obsData.interpretation) {
      obs.interpretation = [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation', code: obsData.interpretation }] }];
    }

    this.observations.push(obs);
    this.report.result?.push({ reference: `Observation/${obsId}` });
    
    return this;
  }

  addPresentedForm(url: string, contentType: string, size?: number, hash?: string): this {
    this.report.presentedForm?.push({
      url,
      contentType,
      size,
      hash
    });
    return this;
  }

  build(): { report: FHIRDiagnosticReport, observations: FHIRObservation[] } {
    return { report: this.report, observations: this.observations };
  }
}

export function diagnosticReportToFhir(dbReport: any): FHIRDiagnosticReport {
  const builder = new DiagnosticReportBuilder();
  if (dbReport.patientId) builder.setPatient(`Patient/${dbReport.patientId}`);
  // Campos do modelo Prisma: `loincCode`, `performedAt`, `issuedAt`.
  // A versão anterior lia `loinc` e `date`, que não existem — o recurso saía
  // sem código e sem datas.
  if (dbReport.loincCode) builder.setCode(dbReport.loincCode, dbReport.title);
  if (dbReport.status) builder.setStatus(String(dbReport.status).toLowerCase() as FHIRDiagnosticReport['status']);
  if (dbReport.category) builder.setCategory(dbReport.category);
  if (dbReport.conclusion) builder.setConclusion(dbReport.conclusion);
  if (dbReport.performedAt) builder.setEffective(new Date(dbReport.performedAt).toISOString());
  if (dbReport.issuedAt) builder.setIssued(new Date(dbReport.issuedAt).toISOString());
  if (dbReport.organizationId || dbReport.practitionerId) {
    builder.setPerformer(
      dbReport.organizationId ? `Organization/${dbReport.organizationId}` : undefined,
      dbReport.practitionerId ? `Practitioner/${dbReport.practitionerId}` : undefined,
    );
  }

  const recurso = builder.build().report;
  recurso.id = dbReport.id;
  if (Array.isArray(dbReport.observations) && dbReport.observations.length > 0) {
    recurso.result = dbReport.observations.map((o: any) => ({ reference: `Observation/${o.id}` }));
  }
  return recurso;
}

export function observationsToFhir(dbObservations: any[]): FHIRObservation[] {
  // A versão anterior lia `o.code` (o modelo tem `loincCode`) e descartava
  // valor, unidade e faixa de referência — sobrava um recurso sem resultado.
  return dbObservations.map((o) => {
    const obs: FHIRObservation = {
      resourceType: 'Observation',
      id: o.id,
      status: 'final',
      code: {
        coding: [{ system: 'http://loinc.org', code: o.loincCode, display: o.component }],
        text: o.component,
      },
    };

    if (o.diagnosticReport?.patientId) obs.subject = { reference: `Patient/${o.diagnosticReport.patientId}` };
    if (o.valueQuantity !== null && o.valueQuantity !== undefined) {
      obs.valueQuantity = { value: o.valueQuantity, unit: o.unit ?? undefined, system: 'http://unitsofmeasure.org' };
    } else if (o.valueString) {
      obs.valueString = o.valueString;
    }
    if (o.referenceRangeLow !== null || o.referenceRangeHigh !== null) {
      obs.referenceRange = [{
        low: o.referenceRangeLow !== null ? { value: o.referenceRangeLow, unit: o.unit ?? undefined } : undefined,
        high: o.referenceRangeHigh !== null ? { value: o.referenceRangeHigh, unit: o.unit ?? undefined } : undefined,
      }];
    }
    if (o.interpretation) obs.interpretation = [{ text: o.interpretation }];

    return obs;
  });
}
