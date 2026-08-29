import { FHIRConsent, ConsentProvision } from './types.js';

export class ConsentBuilder {
  private consent: FHIRConsent;

  constructor() {
    this.consent = {
      resourceType: 'Consent',
      status: 'active',
      scope: {
        coding: [{ system: 'http://terminology.hl7.org/CodeSystem/consentscope', code: 'patient-privacy' }]
      },
      category: [
        { coding: [{ system: 'http://loinc.org', code: '59284-0' }] }
      ],
      provision: {
        type: 'deny',
        provision: []
      }
    };
  }

  setPatient(patientRef: string): this {
    this.consent.patient = { reference: patientRef };
    return this;
  }

  setStatus(status: FHIRConsent['status']): this {
    this.consent.status = status;
    return this;
  }

  setDateTime(dt: string): this {
    this.consent.dateTime = dt;
    return this;
  }

  setOrganization(orgRef: string): this {
    this.consent.organization = [{ reference: orgRef }];
    return this;
  }

  setDefaultDeny(): this {
    if (!this.consent.provision) {
      this.consent.provision = {};
    }
    this.consent.provision.type = 'deny';
    return this;
  }

  addPermission(params: { actor?: string, role?: string, dataCategories?: string[], purposes?: string[], period?: { start?: string, end?: string } }): this {
    const provision: ConsentProvision = { type: 'permit' };
    
    if (params.actor && params.role) {
      provision.actor = [{
        role: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v3-ParticipationType', code: params.role }] },
        reference: { reference: params.actor }
      }];
    }
    
    if (params.dataCategories && params.dataCategories.length > 0) {
      provision.class = params.dataCategories.map(c => ({ system: 'http://example.org/datacategory', code: c }));
    }

    if (params.purposes && params.purposes.length > 0) {
      provision.purpose = params.purposes.map(p => ({ system: 'http://terminology.hl7.org/CodeSystem/v3-ActReason', code: p }));
    }

    if (params.period) {
      provision.period = params.period;
    }

    this.consent.provision?.provision?.push(provision);
    return this;
  }

  addDenial(params: { actor?: string, role?: string, dataCategories?: string[], purposes?: string[] }): this {
    const provision: ConsentProvision = { type: 'deny' };
    
    if (params.actor && params.role) {
      provision.actor = [{
        role: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v3-ParticipationType', code: params.role }] },
        reference: { reference: params.actor }
      }];
    }
    
    if (params.dataCategories && params.dataCategories.length > 0) {
      provision.class = params.dataCategories.map(c => ({ system: 'http://example.org/datacategory', code: c }));
    }

    if (params.purposes && params.purposes.length > 0) {
      provision.purpose = params.purposes.map(p => ({ system: 'http://terminology.hl7.org/CodeSystem/v3-ActReason', code: p }));
    }

    this.consent.provision?.provision?.push(provision);
    return this;
  }

  build(): FHIRConsent {
    return this.consent;
  }
}

export function consentToFhir(dbConsent: any): FHIRConsent {
  const builder = new ConsentBuilder();
  if (dbConsent.patientId) builder.setPatient(`Patient/${dbConsent.patientId}`);
  builder.setStatus(dbConsent.status || 'active');
  if (dbConsent.createdAt) builder.setDateTime(dbConsent.createdAt.toISOString());
  
  builder.setDefaultDeny();
  
  if (dbConsent.permissions && Array.isArray(dbConsent.permissions)) {
    for (const p of dbConsent.permissions) {
      builder.addPermission({
        actor: p.actor,
        role: p.role,
        dataCategories: p.categories,
        purposes: p.purposes
      });
    }
  }
  
  return builder.build();
}

export function consentFromFhir(fhirConsent: FHIRConsent): any {
  return {
    patientId: fhirConsent.patient?.reference?.replace('Patient/', ''),
    status: fhirConsent.status,
    createdAt: fhirConsent.dateTime ? new Date(fhirConsent.dateTime) : new Date(),
  };
}
