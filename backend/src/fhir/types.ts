export interface Meta {
  profile?: string[];
  lastUpdated?: string;
  versionId?: string;
}

export interface FHIRResource {
  resourceType: string;
  id?: string;
  meta?: Meta;
}

export interface Identifier {
  system?: string;
  value?: string;
  use?: 'usual' | 'official' | 'temp' | 'secondary' | 'old';
  type?: CodeableConcept;
}

export interface HumanName {
  use?: 'usual' | 'official' | 'temp' | 'nickname' | 'anonymous' | 'old' | 'maiden';
  text?: string;
  family?: string;
  given?: string[];
}

export interface ContactPoint {
  system?: 'phone' | 'fax' | 'email' | 'pager' | 'url' | 'sms' | 'other';
  value?: string;
  use?: 'home' | 'work' | 'temp' | 'old' | 'mobile';
}

export interface Address {
  use?: 'home' | 'work' | 'temp' | 'old' | 'billing';
  line?: string[];
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

export interface Coding {
  system?: string;
  code?: string;
  display?: string;
}

export interface CodeableConcept {
  coding?: Coding[];
  text?: string;
}

export interface Reference {
  reference?: string;
  display?: string;
  type?: string;
}

export interface Period {
  start?: string;
  end?: string;
}

export interface Quantity {
  value?: number;
  unit?: string;
  system?: string;
  code?: string;
}

export interface Annotation {
  text: string;
  authorReference?: Reference;
  time?: string;
}

export interface FHIRPatient extends FHIRResource {
  resourceType: 'Patient';
  identifier?: Identifier[];
  active?: boolean;
  name?: HumanName[];
  telecom?: ContactPoint[];
  gender?: 'male' | 'female' | 'other' | 'unknown';
  birthDate?: string;
  address?: Address[];
}

export interface ConsentProvisionActor {
  role: CodeableConcept;
  reference: Reference;
}

export interface ConsentProvision {
  type?: 'deny' | 'permit';
  actor?: ConsentProvisionActor[];
  class?: Coding[];
  purpose?: Coding[];
  period?: Period;
  provision?: ConsentProvision[];
}

export interface FHIRConsent extends FHIRResource {
  resourceType: 'Consent';
  status: 'draft' | 'proposed' | 'active' | 'rejected' | 'inactive' | 'entered-in-error';
  scope: CodeableConcept;
  category: CodeableConcept[];
  patient?: Reference;
  dateTime?: string;
  organization?: Reference[];
  provision?: ConsentProvision;
}

export interface FHIRDiagnosticReport extends FHIRResource {
  resourceType: 'DiagnosticReport';
  status: 'registered' | 'partial' | 'preliminary' | 'final' | 'amended' | 'corrected' | 'appended' | 'cancelled' | 'entered-in-error' | 'unknown';
  category?: CodeableConcept[];
  code: CodeableConcept;
  subject?: Reference;
  effectiveDateTime?: string;
  issued?: string;
  performer?: Reference[];
  result?: Reference[];
  presentedForm?: any[]; // Attachment
}

export interface FHIRObservation extends FHIRResource {
  resourceType: 'Observation';
  status: 'registered' | 'preliminary' | 'final' | 'amended' | 'corrected' | 'cancelled' | 'entered-in-error' | 'unknown';
  category?: CodeableConcept[];
  code: CodeableConcept;
  subject?: Reference;
  valueQuantity?: Quantity;
  valueString?: string;
  referenceRange?: any[];
  interpretation?: CodeableConcept[];
}

export interface FHIRDocumentReference extends FHIRResource {
  resourceType: 'DocumentReference';
  status: 'current' | 'superseded' | 'entered-in-error';
  type?: CodeableConcept;
  subject?: Reference;
  date?: string;
  author?: Reference[];
  content: {
    attachment: {
      url?: string;
      contentType?: string;
      size?: number;
      hash?: string;
    };
  }[];
}

export interface FHIRAppointment extends FHIRResource {
  resourceType: 'Appointment';
  status: 'proposed' | 'pending' | 'booked' | 'arrived' | 'fulfilled' | 'cancelled' | 'noshow' | 'entered-in-error' | 'checked-in' | 'waitlist';
  serviceCategory?: CodeableConcept[];
  serviceType?: CodeableConcept[];
  specialty?: CodeableConcept[];
  start?: string;
  end?: string;
  participant: {
    actor?: Reference;
    type?: CodeableConcept[];
    status: 'accepted' | 'declined' | 'tentative' | 'needs-action';
  }[];
}

export interface FHIRSlot extends FHIRResource {
  resourceType: 'Slot';
  schedule: Reference;
  status: 'busy' | 'free' | 'busy-unavailable' | 'busy-tentative' | 'entered-in-error';
  start: string;
  end: string;
  serviceType?: CodeableConcept[];
}

export interface FHIRSchedule extends FHIRResource {
  resourceType: 'Schedule';
  active?: boolean;
  actor: Reference[];
  planningHorizon?: Period;
  serviceType?: CodeableConcept[];
}

export interface FHIRAuditEvent extends FHIRResource {
  resourceType: 'AuditEvent';
  type: Coding;
  subtype?: Coding[];
  action?: 'C' | 'R' | 'U' | 'D' | 'E';
  recorded: string;
  outcome?: '0' | '4' | '8' | '12';
  outcomeDesc?: string;
  agent: {
    who?: Reference;
    requestor: boolean;
    role?: CodeableConcept[];
    network?: { address?: string; type?: '1' | '2' | '3' | '4' | '5' };
    extension?: { url: string; valueString?: string }[];
  }[];
  entity?: {
    what?: Reference;
    type?: Coding;
    name?: string;
  }[];
}

export const DataCategory = {
  GENERAL_HEALTH: 'GENERAL_HEALTH',
  LAB_RESULTS_STANDARD: 'LAB_RESULTS_STANDARD',
  OCCUPATIONAL_ASO: 'OCCUPATIONAL_ASO',
  IMAGING: 'IMAGING',
  RESTRICTED_SENSITIVE: 'RESTRICTED_SENSITIVE',
  PRESCRIPTION: 'PRESCRIPTION',
  VACCINATION: 'VACCINATION',
} as const;

export const PurposeOfUse = {
  TREAT: 'TREAT',
  EMERGENCY: 'EMERGENCY',
  ETR: 'ETR',
  PAY: 'PAY',
  RESEARCH: 'RESEARCH',
} as const;

export const ActorRole = {
  PATIENT: 'PATIENT',
  PRACTITIONER: 'PRACTITIONER',
  ORGANIZATION: 'ORGANIZATION',
  EMPLOYER: 'EMPLOYER',
  LABORATORY: 'LABORATORY',
} as const;

export const BrazilianSystems = {
  CPF: 'http://rnds.saude.gov.br/fhir/r4/NamingSystem/cpf',
  CNS: 'http://rnds.saude.gov.br/fhir/r4/NamingSystem/cns',
  CNES: 'http://rnds.saude.gov.br/fhir/r4/NamingSystem/cnes',
  CRM: 'http://rnds.saude.gov.br/fhir/r4/NamingSystem/crm',
  LOINC: 'http://loinc.org',
  TUSS: 'http://rnds.saude.gov.br/fhir/r4/NamingSystem/tuss',
  SIGTAP: 'http://rnds.saude.gov.br/fhir/r4/NamingSystem/sigtap',
  CID10: 'http://hl7.org/fhir/sid/icd-10',
  CBO: 'http://rnds.saude.gov.br/fhir/r4/NamingSystem/cbo',
  CBHPM: 'http://rnds.saude.gov.br/fhir/r4/NamingSystem/cbhpm',
} as const;
