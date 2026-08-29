import { FHIRPatient, BrazilianSystems, Identifier, ContactPoint, Address } from './types.js';
import { sanitizeIdentifier } from './validators.js';

export class PatientBuilder {
  private patient: FHIRPatient;

  constructor() {
    this.patient = {
      resourceType: 'Patient',
      meta: {
        profile: ['http://rnds.saude.gov.br/fhir/r4/StructureDefinition/br-core-patient']
      },
      identifier: [],
      name: [],
      telecom: [],
      address: [],
    };
  }

  setCpf(cpf: string): this {
    this.patient.identifier?.push({
      system: BrazilianSystems.CPF,
      value: sanitizeIdentifier(cpf),
      use: 'official'
    });
    return this;
  }

  setCns(cns: string): this {
    this.patient.identifier?.push({
      system: BrazilianSystems.CNS,
      value: sanitizeIdentifier(cns),
      use: 'official'
    });
    return this;
  }

  setName(fullName: string): this {
    const parts = fullName.split(' ');
    const family = parts.length > 1 ? parts.pop() : '';
    const given = parts;
    this.patient.name?.push({
      use: 'official',
      text: fullName,
      family,
      given
    });
    return this;
  }

  setBirthDate(date: string): this {
    this.patient.birthDate = date;
    return this;
  }

  setGender(gender: 'male' | 'female' | 'other' | 'unknown'): this {
    this.patient.gender = gender;
    return this;
  }

  setPhone(phone: string): this {
    this.patient.telecom?.push({
      system: 'phone',
      value: phone,
      use: 'mobile'
    });
    return this;
  }

  setEmail(email: string): this {
    this.patient.telecom?.push({
      system: 'email',
      value: email,
      use: 'home'
    });
    return this;
  }

  setAddress(addr: Address): this {
    this.patient.address?.push(addr);
    return this;
  }

  setActive(active: boolean): this {
    this.patient.active = active;
    return this;
  }

  build(): FHIRPatient {
    return this.patient;
  }
}

export function patientToFhir(dbPatient: any): FHIRPatient {
  const builder = new PatientBuilder();
  if (dbPatient.cpf) builder.setCpf(dbPatient.cpf);
  if (dbPatient.cns) builder.setCns(dbPatient.cns);
  // O modelo Prisma chama este campo de `fullName`; ler `name` devolvia
  // sempre `undefined` e o recurso saía sem nome.
  if (dbPatient.fullName) builder.setName(dbPatient.fullName);
  if (dbPatient.birthDate) builder.setBirthDate(new Date(dbPatient.birthDate).toISOString().split('T')[0]);
  if (dbPatient.gender) builder.setGender(dbPatient.gender);
  if (dbPatient.phone) builder.setPhone(dbPatient.phone);
  if (dbPatient.email) builder.setEmail(dbPatient.email);
  if (dbPatient.address) builder.setAddress(dbPatient.address as Address);
  builder.setActive(dbPatient.active ?? true);
  const recurso = builder.build();
  recurso.id = dbPatient.id;
  return recurso;
}

export function patientFromFhir(fhirPatient: FHIRPatient): any {
  const cpfId = fhirPatient.identifier?.find((i: Identifier) => i.system === BrazilianSystems.CPF);
  const cnsId = fhirPatient.identifier?.find((i: Identifier) => i.system === BrazilianSystems.CNS);
  const name = fhirPatient.name?.[0]?.text || '';
  const phone = fhirPatient.telecom?.find((t: ContactPoint) => t.system === 'phone')?.value;
  const email = fhirPatient.telecom?.find((t: ContactPoint) => t.system === 'email')?.value;

  return {
    cpf: cpfId?.value,
    cns: cnsId?.value,
    name,
    birthDate: fhirPatient.birthDate ? new Date(fhirPatient.birthDate) : undefined,
    gender: fhirPatient.gender,
    phone,
    email,
    active: fhirPatient.active
  };
}
