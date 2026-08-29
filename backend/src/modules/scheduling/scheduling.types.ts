import { z } from 'zod';

export enum ServiceType {
  CONSULTATION = 'CONSULTATION',
  LAB_COLLECTION = 'LAB_COLLECTION',
  IMAGING = 'IMAGING',
  VACCINATION = 'VACCINATION',
  TELEMEDICINE = 'TELEMEDICINE',
}

export enum ServiceCategory {
  SUS = 'SUS',
  PRIVATE = 'PRIVATE',
  INSURANCE = 'INSURANCE',
}

export enum AppointmentStatus {
  PROPOSED = 'PROPOSED',
  PENDING = 'PENDING',
  BOOKED = 'BOOKED',
  ARRIVED = 'ARRIVED',
  FULFILLED = 'FULFILLED',
  CANCELLED = 'CANCELLED',
  NOSHOW = 'NOSHOW',
}

export enum SlotStatus {
  FREE = 'FREE',
  BUSY = 'BUSY',
  BUSY_UNAVAILABLE = 'BUSY_UNAVAILABLE',
}

export const SearchSlotsInputSchema = z.object({
  organizationId: z.string().optional(),
  practitionerId: z.string().optional(),
  serviceType: z.nativeEnum(ServiceType).optional(),
  serviceCategory: z.nativeEnum(ServiceCategory).optional(),
  dateFrom: z.string(),
  dateTo: z.string(),
  specialty: z.string().optional(),
});

export const CreateAppointmentInputSchema = z.object({
  slotId: z.string(),
  serviceType: z.nativeEnum(ServiceType),
  serviceCategory: z.nativeEnum(ServiceCategory),
  specialty: z.string().optional(),
  description: z.string().optional(),
});

export const CreateScheduleInputSchema = z.object({
  organizationId: z.string(),
  practitionerId: z.string().optional(),
  serviceType: z.nativeEnum(ServiceType),
  planningHorizonStart: z.string(),
  planningHorizonEnd: z.string(),
  slotDurationMinutes: z.number().int().positive(),
  workingHoursStart: z.string(),
  workingHoursEnd: z.string(),
});

export type SearchSlotsInput = z.infer<typeof SearchSlotsInputSchema>;
export type CreateAppointmentInput = z.infer<typeof CreateAppointmentInputSchema>;
export type CreateScheduleInput = z.infer<typeof CreateScheduleInputSchema>;
