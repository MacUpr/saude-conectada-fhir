import { FHIRDocumentReference } from './types.js';

export class DocumentReferenceBuilder {
  private doc: FHIRDocumentReference;

  constructor() {
    this.doc = {
      resourceType: 'DocumentReference',
      status: 'current',
      content: []
    };
  }

  setPatient(ref: string): this {
    this.doc.subject = { reference: ref };
    return this;
  }

  setType(type: string): this {
    this.doc.type = { coding: [{ system: 'http://loinc.org', code: type }] };
    return this;
  }

  setDate(date: string): this {
    this.doc.date = date;
    return this;
  }

  setAuthor(ref: string): this {
    this.doc.author = [{ reference: ref }];
    return this;
  }

  setContent(url: string, contentType: string, size?: number, hash?: string): this {
    this.doc.content.push({
      attachment: { url, contentType, size, hash }
    });
    return this;
  }

  setDigitalSignature(sig: string): this {
    // Basic representation, in R4 usually via Provenance or Signature datatype
    (this.doc as any).authenticator = { display: sig };
    return this;
  }

  build(): FHIRDocumentReference {
    return this.doc;
  }
}

export function documentReferenceToFhir(dbDoc: any): FHIRDocumentReference {
  const builder = new DocumentReferenceBuilder();
  if (dbDoc.patientId) builder.setPatient(`Patient/${dbDoc.patientId}`);
  if (dbDoc.type) builder.setType(dbDoc.type);
  // Campos do modelo: `createdAt`, `s3Key`, `mimeType`. A versão anterior lia
  // `date`, `url` e `contentType`, e o anexo saía vazio.
  if (dbDoc.createdAt) builder.setDate(new Date(dbDoc.createdAt).toISOString());
  if (dbDoc.s3Key) {
    // Referência interna: o binário só é entregue por URL pré-assinada de
    // vida curta, nunca como link permanente.
    builder.setContent(`Binary/${dbDoc.id}`, dbDoc.mimeType ?? 'application/pdf', dbDoc.sizeBytes, dbDoc.hash);
  }
  if (dbDoc.digitalSignature) builder.setDigitalSignature(dbDoc.digitalSignature);
  const recurso = builder.build();
  recurso.id = dbDoc.id;
  return recurso;
}

export function documentReferenceFromFhir(fhirDoc: FHIRDocumentReference): any {
  return {
    patientId: fhirDoc.subject?.reference?.replace('Patient/', ''),
    type: fhirDoc.type?.coding?.[0]?.code,
    date: fhirDoc.date ? new Date(fhirDoc.date) : undefined,
    url: fhirDoc.content?.[0]?.attachment?.url,
    contentType: fhirDoc.content?.[0]?.attachment?.contentType,
  };
}
