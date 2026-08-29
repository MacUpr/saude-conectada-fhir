import { FHIRAppointment, FHIRSlot, FHIRSchedule } from './types.js';

export class AppointmentBuilder {
  private apt: FHIRAppointment;

  constructor() {
    this.apt = {
      resourceType: 'Appointment',
      status: 'proposed',
      participant: []
    };
  }

  setPatient(ref: string): this {
    this.addParticipant(ref, 'patient', 'accepted');
    return this;
  }

  setStatus(status: FHIRAppointment['status']): this {
    this.apt.status = status;
    return this;
  }

  setServiceCategory(category: string): this {
    this.apt.serviceCategory = [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/service-category', code: category }] }];
    return this;
  }

  setServiceType(type: string): this {
    this.apt.serviceType = [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/service-type', code: type }] }];
    return this;
  }

  setSpecialty(spec: string): this {
    this.apt.specialty = [{ coding: [{ system: 'http://snomed.info/sct', code: spec }] }];
    return this;
  }

  setStart(date: string): this {
    this.apt.start = date;
    return this;
  }

  setEnd(date: string): this {
    this.apt.end = date;
    return this;
  }

  addParticipant(actor: string, role?: string, status: FHIRAppointment['participant'][0]['status'] = 'accepted'): this {
    // O papel era recebido e descartado: o participante saía sem `type`, e
    // não dava para distinguir o profissional do local no recurso gerado.
    this.apt.participant.push({
      actor: { reference: actor },
      ...(role
        ? {
            type: [{
              coding: [{
                system: 'http://terminology.hl7.org/CodeSystem/v3-ParticipationType',
                code: role,
              }],
            }],
          }
        : {}),
      status,
    });
    return this;
  }

  build(): FHIRAppointment {
    return this.apt;
  }
}

export class SlotBuilder {
  private slot: FHIRSlot;

  constructor() {
    this.slot = {
      resourceType: 'Slot',
      schedule: { reference: '' },
      status: 'free',
      start: '',
      end: ''
    };
  }

  setSchedule(ref: string): this {
    this.slot.schedule = { reference: ref };
    return this;
  }

  setStatus(status: FHIRSlot['status']): this {
    this.slot.status = status;
    return this;
  }

  setStart(date: string): this {
    this.slot.start = date;
    return this;
  }

  setEnd(date: string): this {
    this.slot.end = date;
    return this;
  }

  setServiceType(type: string): this {
    this.slot.serviceType = [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/service-type', code: type }] }];
    return this;
  }

  build(): FHIRSlot {
    return this.slot;
  }
}

export class ScheduleBuilder {
  private schedule: FHIRSchedule;

  constructor() {
    this.schedule = {
      resourceType: 'Schedule',
      actor: []
    };
  }

  setActor(ref: string): this {
    this.schedule.actor.push({ reference: ref });
    return this;
  }

  setActive(active: boolean): this {
    this.schedule.active = active;
    return this;
  }

  setPlanningHorizon(start: string, end: string): this {
    this.schedule.planningHorizon = { start, end };
    return this;
  }

  setServiceType(type: string): this {
    this.schedule.serviceType = [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/service-type', code: type }] }];
    return this;
  }

  build(): FHIRSchedule {
    return this.schedule;
  }
}

/** Enums do Prisma (MAIÚSCULAS) → códigos do FHIR R4 (minúsculas). */
const STATUS_APPOINTMENT: Record<string, FHIRAppointment['status']> = {
  PROPOSED: 'proposed', PENDING: 'pending', BOOKED: 'booked', ARRIVED: 'arrived',
  FULFILLED: 'fulfilled', CANCELLED: 'cancelled', NOSHOW: 'noshow',
};

const STATUS_SLOT: Record<string, FHIRSlot['status']> = {
  FREE: 'free', BUSY: 'busy', BUSY_UNAVAILABLE: 'busy-unavailable',
};

export function appointmentToFhir(dbApt: any): FHIRAppointment {
  const b = new AppointmentBuilder();
  if (dbApt.patientId) b.setPatient(`Patient/${dbApt.patientId}`);
  if (dbApt.practitionerId) b.addParticipant(`Practitioner/${dbApt.practitionerId}`, 'practitioner', 'accepted');
  if (dbApt.organizationId) b.addParticipant(`Organization/${dbApt.organizationId}`, 'location', 'accepted');
  if (dbApt.status) b.setStatus(STATUS_APPOINTMENT[dbApt.status] ?? 'proposed');
  if (dbApt.serviceType) b.setServiceType(dbApt.serviceType);
  if (dbApt.serviceCategory) b.setServiceCategory(dbApt.serviceCategory);
  if (dbApt.specialty) b.setSpecialty(dbApt.specialty);
  // Campos do modelo: `scheduledStart` / `scheduledEnd`. A versão anterior lia
  // `start` / `end`, que não existem em Appointment — o recurso saía sem horário.
  if (dbApt.scheduledStart) b.setStart(new Date(dbApt.scheduledStart).toISOString());
  if (dbApt.scheduledEnd) b.setEnd(new Date(dbApt.scheduledEnd).toISOString());
  const recurso = b.build();
  recurso.id = dbApt.id;
  return recurso;
}

export function slotToFhir(dbSlot: any): FHIRSlot {
  const b = new SlotBuilder();
  if (dbSlot.scheduleId) b.setSchedule(`Schedule/${dbSlot.scheduleId}`);
  if (dbSlot.status) b.setStatus(STATUS_SLOT[dbSlot.status] ?? 'free');
  if (dbSlot.serviceType) b.setServiceType(dbSlot.serviceType);
  if (dbSlot.start) b.setStart(new Date(dbSlot.start).toISOString());
  if (dbSlot.end) b.setEnd(new Date(dbSlot.end).toISOString());
  const recurso = b.build();
  recurso.id = dbSlot.id;
  return recurso;
}

export function scheduleToFhir(dbSchedule: any): FHIRSchedule {
  const b = new ScheduleBuilder();
  // O modelo referencia a organização por `organizationId`; não existe
  // `actorId`, então o `actor` — campo obrigatório do recurso — saía vazio.
  if (dbSchedule.organizationId) b.setActor(`Organization/${dbSchedule.organizationId}`);
  if (dbSchedule.practitionerId) b.setActor(`Practitioner/${dbSchedule.practitionerId}`);
  if (dbSchedule.serviceType) b.setServiceType(dbSchedule.serviceType);
  if (dbSchedule.planningHorizonStart && dbSchedule.planningHorizonEnd) {
    b.setPlanningHorizon(
      new Date(dbSchedule.planningHorizonStart).toISOString(),
      new Date(dbSchedule.planningHorizonEnd).toISOString(),
    );
  }
  b.setActive(dbSchedule.active ?? true);
  const recurso = b.build();
  recurso.id = dbSchedule.id;
  return recurso;
}
