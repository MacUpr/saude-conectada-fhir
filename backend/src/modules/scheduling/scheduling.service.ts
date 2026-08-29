import prisma from '../../config/database.js';
import { AppError } from '../../middlewares/error-handler.js';
import { 
  SearchSlotsInput, 
  CreateAppointmentInput, 
  CreateScheduleInput,
  AppointmentStatus,
  SlotStatus 
} from './scheduling.types.js';
import crypto from 'crypto';

/** 'HH:MM' -> { horas, minutos }; `null` quando o formato não bate. */
function analisarHora(valor: string): { horas: number; minutos: number } | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(valor.trim());
  if (!m) return null;
  return { horas: Number(m[1]), minutos: Number(m[2]) };
}

/**
 * Gera as janelas de atendimento de uma agenda.
 *
 * Função pura de propósito: o horário de funcionamento é a regra que estava
 * sendo ignorada, e regra ignorada precisa de teste — não de banco.
 */
export function gerarVagas(input: {
  planningHorizonStart: string | Date;
  planningHorizonEnd: string | Date;
  workingHoursStart: string;
  workingHoursEnd: string;
  slotDurationMinutes: number;
  /** Dias da semana atendidos (0 = domingo). Padrão: segunda a sexta. */
  diasAtendidos?: number[];
}): Array<{ start: Date; end: Date }> {
  const inicioHorizonte = new Date(input.planningHorizonStart);
  const fimHorizonte = new Date(input.planningHorizonEnd);

  if (fimHorizonte <= inicioHorizonte) {
    throw new AppError(400, 'O fim do horizonte de planejamento deve ser posterior ao início.');
  }

  const abertura = analisarHora(input.workingHoursStart);
  const fechamento = analisarHora(input.workingHoursEnd);
  if (!abertura || !fechamento) {
    throw new AppError(400, 'Horário de funcionamento deve estar no formato HH:MM.');
  }
  if (fechamento.horas * 60 + fechamento.minutos <= abertura.horas * 60 + abertura.minutos) {
    throw new AppError(400, 'O horário de fechamento deve ser posterior ao de abertura.');
  }
  if (input.slotDurationMinutes <= 0) {
    throw new AppError(400, 'A duração da vaga deve ser positiva.');
  }

  const diasAtendidos = input.diasAtendidos ?? [1, 2, 3, 4, 5];
  const passoMs = input.slotDurationMinutes * 60_000;
  const vagas: Array<{ start: Date; end: Date }> = [];

  const dia = new Date(inicioHorizonte);
  dia.setHours(0, 0, 0, 0);

  while (dia <= fimHorizonte) {
    if (diasAtendidos.includes(dia.getDay())) {
      const abre = new Date(dia);
      abre.setHours(abertura.horas, abertura.minutos, 0, 0);
      const fecha = new Date(dia);
      fecha.setHours(fechamento.horas, fechamento.minutos, 0, 0);

      for (let ms = abre.getTime(); ms + passoMs <= fecha.getTime(); ms += passoMs) {
        const start = new Date(ms);
        const end = new Date(ms + passoMs);
        if (start < inicioHorizonte || end > fimHorizonte) continue;
        vagas.push({ start, end });
      }
    }
    dia.setDate(dia.getDate() + 1);
  }

  return vagas;
}

export class SchedulingService {
  async searchAvailableSlots(params: SearchSlotsInput) {
    const where: any = {
      status: SlotStatus.FREE,
      start: {
        gte: new Date(params.dateFrom),
        lte: new Date(params.dateTo),
      },
    };
    if (params.organizationId) {
      where.schedule = { organizationId: params.organizationId };
    }
    if (params.practitionerId) {
      where.schedule = { ...where.schedule, practitionerId: params.practitionerId };
    }

    return prisma.slot.findMany({
      where,
      include: { schedule: true },
      orderBy: { start: 'asc' },
    });
  }

  async bookAppointment(patientId: string, input: CreateAppointmentInput) {
    return prisma.$transaction(async (tx) => {
      const slot = await tx.slot.findUnique({
        where: { id: input.slotId },
        include: { schedule: true },
      });

      if (!slot) throw new AppError(404, 'Slot not found');
      if (slot.status !== SlotStatus.FREE) throw new AppError(409, 'Slot is no longer available');

      const qrCode = crypto.randomUUID();

      const appointment = await tx.appointment.create({
        data: {
          patientId,
          slotId: slot.id,
          organizationId: slot.schedule.organizationId,
          status: AppointmentStatus.BOOKED,
          serviceType: input.serviceType,
          serviceCategory: input.serviceCategory,
          description: input.description,
          qrCode,
          scheduledStart: slot.start,
          scheduledEnd: slot.end,
        },
      });

      await tx.slot.update({
        where: { id: slot.id },
        data: { status: SlotStatus.BUSY },
      });

      return appointment;
    });
  }

  async cancelAppointment(appointmentId: string, patientId: string, reason?: string) {
    return prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.findFirst({
        where: { id: appointmentId, patientId },
      });

      if (!appointment) throw new AppError(404, 'Appointment not found');

      const updated = await tx.appointment.update({
        where: { id: appointmentId },
        data: {
          status: AppointmentStatus.CANCELLED,
          cancelledAt: new Date(),
          description: reason ?? appointment.description,
        },
      });

      if (appointment.slotId) {
        await tx.slot.update({
          where: { id: appointment.slotId },
          data: { status: SlotStatus.FREE },
        });
      }

      return updated;
    });
  }

  async getPatientAppointments(patientId: string, status?: string, dateFrom?: string, dateTo?: string) {
    const where: any = { patientId };
    if (status) where.status = status;
    if (dateFrom || dateTo) {
      where.scheduledStart = {};
      if (dateFrom) where.scheduledStart.gte = new Date(dateFrom);
      if (dateTo) where.scheduledStart.lte = new Date(dateTo);
    }

    return prisma.appointment.findMany({
      where,
      include: { slot: { include: { schedule: true } } },
      orderBy: { scheduledStart: 'asc' },
    });
  }

  async getAppointmentById(appointmentId: string, patientId: string) {
    const appointment = await prisma.appointment.findFirst({
      where: { id: appointmentId, patientId },
      include: { slot: { include: { schedule: true } }, organization: true },
    });
    if (!appointment) throw new AppError(404, 'Agendamento não encontrado');
    return appointment;
  }

  async createSchedule(input: CreateScheduleInput) {
    // `workingHoursStart`/`workingHoursEnd` eram declarados no schema de
    // entrada e nunca usados: as vagas saíam em sequência contínua por todo o
    // horizonte, então uma agenda de 30 dias oferecia horário às 3h da manhã
    // e no fim de semana.
    const vagas = gerarVagas(input);

    if (vagas.length === 0) {
      throw new AppError(
        400,
        'Nenhuma vaga cabe nos parâmetros informados — verifique horizonte, horário de funcionamento e duração.',
      );
    }

    // Agenda e vagas na mesma transação: antes, uma falha em `createMany`
    // deixava a agenda órfã, sem vaga nenhuma.
    return prisma.$transaction(async (tx) => {
      const schedule = await tx.schedule.create({
        data: {
          organizationId: input.organizationId,
          practitionerId: input.practitionerId,
          serviceType: input.serviceType,
          planningHorizonStart: new Date(input.planningHorizonStart),
          planningHorizonEnd: new Date(input.planningHorizonEnd),
        },
      });

      await tx.slot.createMany({
        data: vagas.map((v) => ({
          scheduleId: schedule.id,
          organizationId: schedule.organizationId,
          practitionerId: schedule.practitionerId,
          serviceType: schedule.serviceType,
          status: SlotStatus.FREE,
          start: v.start,
          end: v.end,
        })),
      });

      return { schedule, slotsCreated: vagas.length };
    });
  }

  generateQrCode(appointmentId: string): string {
    return `qr_app_${appointmentId}_${crypto.randomBytes(4).toString('hex')}`;
  }

  async checkIn(appointmentId: string, qrCode: string) {
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
    });

    if (!appointment) throw new AppError(404, 'Appointment not found');
    if (appointment.qrCode !== qrCode) throw new AppError(400, 'Invalid QR code');
    if (appointment.status !== AppointmentStatus.BOOKED) throw new AppError(400, 'Appointment is not in BOOKED state');

    return prisma.appointment.update({
      where: { id: appointmentId },
      data: { status: AppointmentStatus.ARRIVED },
    });
  }
}
