import prisma from '../../config/database.js';
import type { NotificationType } from '@prisma/client';

/**
 * Notificações do app do cidadão.
 *
 * Passaram a viver no banco. Antes eram um array em memória do módulo,
 * perdido a cada reinício do processo e invisível para qualquer outra
 * instância — o passo 6 do Fluxo 1 ("dispara notificação push ao paciente")
 * não acontecia de fato.
 *
 * LIMITE CONHECIDO: isto é a fila de notificações in-app. Não há entrega
 * push (APNs/FCM) nem e-mail — ver README.
 */
export class NotificationService {
  async notifyNewLabResult(patientId: string, reportTitle: string, reportId?: string): Promise<void> {
    await this.criar(patientId, 'LAB_RESULT', 'Novo resultado de exame',
      `Seu resultado de ${reportTitle} já está disponível.`, reportId);
  }

  async notifyAppointmentBooked(patientId: string, detalhes: string, appointmentId?: string): Promise<void> {
    await this.criar(patientId, 'APPOINTMENT', 'Consulta agendada',
      `Você tem um agendamento: ${detalhes}`, appointmentId);
  }

  async notifyAppointmentReminder(patientId: string, appointmentId: string): Promise<void> {
    await this.criar(patientId, 'REMINDER', 'Lembrete de consulta',
      'Não se esqueça da sua consulta amanhã.', appointmentId);
  }

  async notifyConsentRevoked(patientId: string, consentId: string, organizacao: string): Promise<void> {
    await this.criar(patientId, 'CONSENT', 'Consentimento revogado',
      `O acesso de ${organizacao} aos seus dados foi revogado.`, consentId);
  }

  async notifyAccessAttempt(patientId: string, quem: string, permitido: boolean): Promise<void> {
    await this.criar(patientId, 'SECURITY', 'Aviso de segurança',
      `${quem} ${permitido ? 'acessou' : 'tentou acessar'} seus dados de saúde.`);
  }

  async getPatientNotifications(patientId: string, limit = 20) {
    return prisma.notification.findMany({
      where: { patientId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  async markAsRead(notificationId: string, patientId: string) {
    return prisma.notification.updateMany({
      where: { id: notificationId, patientId },
      data: { read: true },
    });
  }

  private async criar(
    patientId: string,
    type: NotificationType,
    title: string,
    body: string,
    entityId?: string,
  ) {
    await prisma.notification.create({ data: { patientId, type, title, body, entityId } });
  }
}

export default NotificationService;
