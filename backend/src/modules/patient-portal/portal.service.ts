import prisma from '../../config/database.js';
import { AppError } from '../../middlewares/error-handler.js';

export interface TimelineEntry {
  id: string;
  type: 'DIAGNOSTIC_REPORT' | 'APPOINTMENT' | 'IMMUNIZATION';
  date: Date;
  title: string;
  description: string;
  status: string;
}

export interface PatientSummary {
  patient: any;
  totalReports: number;
  upcomingAppointments: number;
  activeConsents: number;
}

export class PatientPortalService {
  async getHealthTimeline(patientId: string, limit = 50, offset = 0): Promise<TimelineEntry[]> {
    // A versão anterior buscava `limit` laudos e `limit` agendamentos, juntava
    // e fatiava [offset, offset+limit]. Com isso a segunda página vinha de um
    // conjunto que nunca passava dos `limit` itens mais recentes de cada tipo:
    // nada mais antigo que isso era alcançável, por mais que se paginasse.
    // Agora cada consulta traz o suficiente para cobrir a página pedida.
    const janela = offset + limit;

    const [reports, appointments] = await Promise.all([
      prisma.diagnosticReport.findMany({
        where: { patientId },
        orderBy: { performedAt: 'desc' },
        take: janela,
      }),
      prisma.appointment.findMany({
        where: { patientId },
        orderBy: { scheduledStart: 'desc' },
        take: janela,
      }),
    ]);

    const timeline: TimelineEntry[] = [
      ...reports.map((r) => ({
        id: r.id,
        type: 'DIAGNOSTIC_REPORT' as const,
        date: r.performedAt,
        title: r.title || `Exame: ${r.category}`,
        description: r.loincCode,
        status: r.status,
      })),
      ...appointments.map((a) => ({
        id: a.id,
        type: 'APPOINTMENT' as const,
        date: a.scheduledStart,
        title: `Agendamento: ${a.serviceType}`,
        description: a.description || 'Consulta',
        status: a.status,
      })),
    ];

    timeline.sort((a, b) => b.date.getTime() - a.date.getTime());

    return timeline.slice(offset, offset + limit);
  }

  async getPatientSummary(patientId: string): Promise<PatientSummary> {
    const patient = await prisma.patient.findUnique({ where: { id: patientId } });
    if (!patient) throw new AppError(404, 'Paciente não encontrado');

    const totalReports = await prisma.diagnosticReport.count({ where: { patientId } });
    const upcomingAppointments = await prisma.appointment.count({
      where: { 
        patientId,
        status: 'BOOKED',
        scheduledStart: { gte: new Date() }
      }
    });
    
    let activeConsents = 0;
    try {
      activeConsents = await prisma.consent.count({
        where: { patientId, status: 'ACTIVE' }
      });
    } catch {
      // Ignored if model doesn't exist
    }

    return {
      patient,
      totalReports,
      upcomingAppointments,
      activeConsents,
    };
  }

  async getAccessHistory(patientId: string, limit: number = 20, offset: number = 0) {
    return prisma.auditEvent.findMany({
      where: { patientId },
      orderBy: { recorded: 'desc' },
      take: limit,
      skip: offset,
    });
  }
}
