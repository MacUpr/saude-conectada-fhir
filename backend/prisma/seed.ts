import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Iniciando carga de dados de demonstração (Seed do Ecossistema de Saúde FHIR)...');

  // Limpeza de tabelas na ordem de dependência
  await prisma.notification.deleteMany();
  await prisma.auditEvent.deleteMany();
  await prisma.documentReference.deleteMany();
  await prisma.observation.deleteMany();
  await prisma.diagnosticReport.deleteMany();
  await prisma.appointment.deleteMany();
  await prisma.slot.deleteMany();
  await prisma.schedule.deleteMany();
  await prisma.consent.deleteMany();
  await prisma.practitioner.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.patient.deleteMany();

  console.log('🧹 Banco limpo com sucesso.');

  // 1. Organizações de Saúde e Empregadores
  const santaCasa = await prisma.organization.create({
    data: {
      name: 'Hospital Santa Casa de Misericórdia de São Paulo',
      cnes: '2077485',
      cnpj: '43.202.472/0001-30',
      type: 'HOSPITAL',
      phone: '(11) 2176-7000',
      email: 'contato@santacasasp.org.br',
      address: {
        logradouro: 'Rua Cesário Mota Júnior, 112',
        bairro: 'Vila Buarque',
        cidade: 'São Paulo',
        uf: 'SP',
        cep: '01221-020',
      },
    },
  });

  const ubsVilaMaria = await prisma.organization.create({
    data: {
      name: 'UBS Vila Maria Baixa - SUS',
      cnes: '2077507',
      cnpj: '46.392.130/0001-18',
      type: 'UBS',
      phone: '(11) 2954-1234',
      email: 'ubs.vilamaria@saude.prefeitura.sp.gov.br',
      address: {
        logradouro: 'Praça Santo Eduardo, 162',
        bairro: 'Vila Maria',
        cidade: 'São Paulo',
        uf: 'SP',
        cep: '02115-000',
      },
    },
  });

  const fleury = await prisma.organization.create({
    data: {
      name: 'Laboratório Fleury Medicina Diagnóstica',
      cnes: '2077523',
      cnpj: '60.448.431/0001-89',
      type: 'LABORATORY',
      phone: '(11) 3179-0822',
      email: 'atendimento@grupofleury.com.br',
      address: {
        logradouro: 'Av. Brasil, 437',
        bairro: 'Jardim Paulista',
        cidade: 'São Paulo',
        uf: 'SP',
        cep: '01431-000',
      },
    },
  });

  const techCorp = await prisma.organization.create({
    data: {
      name: 'TechCorp Inovações Digitais Ltda',
      cnes: '9999999',
      cnpj: '12.345.678/0001-90',
      type: 'EMPLOYER',
      phone: '(11) 4002-8922',
      email: 'rh@techcorp.com.br',
      address: {
        logradouro: 'Av. Paulista, 1000, 15º andar',
        bairro: 'Bela Vista',
        cidade: 'São Paulo',
        uf: 'SP',
        cep: '01310-100',
      },
    },
  });

  console.log('✅ Organizações cadastradas (Hospital, UBS, Laboratório, Empregador).');

  // 2. Profissionais de Saúde (Practitioners)
  const draAna = await prisma.practitioner.create({
    data: {
      cpf: '11122233344',
      cns: '700000000011111',
      fullName: 'Dra. Ana Paula Costa',
      registryType: 'CRM',
      registryNumber: '123456',
      registryState: 'SP',
      specialty: 'Clínica Geral / Saúde da Família',
      organizationId: ubsVilaMaria.id,
    },
  });

  const drCarlos = await prisma.practitioner.create({
    data: {
      cpf: '22233344455',
      cns: '700000000022222',
      fullName: 'Dr. Carlos Eduardo Mendes',
      registryType: 'CRM',
      registryNumber: '654321',
      registryState: 'SP',
      specialty: 'Cardiologia',
      organizationId: santaCasa.id,
    },
  });

  const drRoberto = await prisma.practitioner.create({
    data: {
      cpf: '33344455566',
      cns: '700000000033333',
      fullName: 'Dr. Roberto Tanaka',
      registryType: 'CRM',
      registryNumber: '998877',
      registryState: 'SP',
      specialty: 'Medicina do Trabalho',
      organizationId: techCorp.id,
    },
  });

  console.log('✅ Profissionais médicos cadastrados com CRM e Especialidade.');

  // 3. Pacientes (Cidadãos)
  const joao = await prisma.patient.create({
    data: {
      cpf: '123.456.789-00',
      cns: '700000000000001',
      fullName: 'João da Silva Santos',
      birthDate: new Date('1990-05-15T00:00:00Z'),
      gender: 'male',
      phone: '(11) 98765-4321',
      email: 'joao.santos@email.com',
      address: {
        logradouro: 'Rua das Flores, 123, Apto 42',
        bairro: 'Vila Mariana',
        cidade: 'São Paulo',
        uf: 'SP',
        cep: '04013-000',
      },
    },
  });

  const maria = await prisma.patient.create({
    data: {
      cpf: '987.654.321-09',
      cns: '700000000000002',
      fullName: 'Maria Oliveira Souza',
      birthDate: new Date('1985-11-20T00:00:00Z'),
      gender: 'female',
      phone: '(11) 91234-5678',
      email: 'maria.souza@email.com',
      address: {
        logradouro: 'Av. Radial Leste, 500',
        bairro: 'Tatuapé',
        cidade: 'São Paulo',
        uf: 'SP',
        cep: '03070-000',
      },
    },
  });

  console.log('✅ Pacientes titulares cadastrados com CPF e CNS.');

  // 4. Consentimentos LGPD (Regras Granulares)
  // Consentimento para o Hospital Santa Casa (Histórico Geral + Exames)
  await prisma.consent.create({
    data: {
      patientId: joao.id,
      status: 'ACTIVE',
      scope: 'patient-privacy',
      actorType: 'ORGANIZATION',
      actorId: santaCasa.id,
      actorDisplay: santaCasa.name,
      dataCategories: ['GENERAL_HEALTH', 'LAB_RESULTS_STANDARD', 'IMAGING'],
      purposes: ['TREAT', 'EMERGENCY'],
      periodStart: new Date('2026-01-01T00:00:00Z'),
      periodEnd: new Date('2027-01-01T00:00:00Z'),
      provisionType: 'PERMIT',
    },
  });

  // Consentimento Restrito para o Empregador TechCorp (Apenas ASO)
  await prisma.consent.create({
    data: {
      patientId: joao.id,
      status: 'ACTIVE',
      scope: 'patient-privacy',
      actorType: 'ORGANIZATION',
      actorId: techCorp.id,
      actorDisplay: techCorp.name,
      dataCategories: ['OCCUPATIONAL_ASO'],
      purposes: ['ETR'],
      periodStart: new Date('2026-01-01T00:00:00Z'),
      periodEnd: new Date('2027-01-01T00:00:00Z'),
      provisionType: 'PERMIT',
    },
  });

  console.log('✅ Políticas de Consentimento LGPD criadas.');

  // 5. Exames Laboratoriais (DiagnosticReports + Observations + PDFs)
  // Hemograma Completo (Fleury)
  const relHemograma = await prisma.diagnosticReport.create({
    data: {
      patientId: joao.id,
      organizationId: fleury.id,
      status: 'FINAL',
      category: 'Hematologia',
      dataCategory: 'LAB_RESULTS_STANDARD',
      loincCode: '58410-2',
      title: 'Hemograma Completo com Contagem de Plaquetas',
      conclusion: 'Série vermelha e série branca dentro dos limites de normalidade.',
      performedAt: new Date('2026-08-20T08:00:00Z'),
      issuedAt: new Date('2026-08-20T14:30:00Z'),
    },
  });

  await prisma.observation.createMany({
    data: [
      {
        diagnosticReportId: relHemograma.id,
        dataCategory: 'LAB_RESULTS_STANDARD',
        loincCode: '718-7',
        component: 'Hemoglobina',
        valueQuantity: 14.8,
        unit: 'g/dL',
        referenceRangeLow: 12.0,
        referenceRangeHigh: 17.5,
        interpretation: 'Normal',
      },
      {
        diagnosticReportId: relHemograma.id,
        dataCategory: 'LAB_RESULTS_STANDARD',
        loincCode: '6690-2',
        component: 'Leucócitos Totais',
        valueQuantity: 6500,
        unit: '/mm³',
        referenceRangeLow: 4000,
        referenceRangeHigh: 11000,
        interpretation: 'Normal',
      },
      {
        diagnosticReportId: relHemograma.id,
        dataCategory: 'LAB_RESULTS_STANDARD',
        loincCode: '777-3',
        component: 'Plaquetas',
        valueQuantity: 245000,
        unit: '/mm³',
        referenceRangeLow: 150000,
        referenceRangeHigh: 450000,
        interpretation: 'Normal',
      },
    ],
  });

  await prisma.documentReference.create({
    data: {
      patientId: joao.id,
      diagnosticReportId: relHemograma.id,
      type: 'LAB_REPORT',
      dataCategory: 'LAB_RESULTS_STANDARD',
      s3Key: `labs/${joao.id}/${relHemograma.id}.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: 154200,
      hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    },
  });

  // Atestado de Saúde Ocupacional (ASO) - Emitido pelo Dr. Roberto
  const docAso = await prisma.documentReference.create({
    data: {
      patientId: joao.id,
      type: 'ASO',
      dataCategory: 'OCCUPATIONAL_ASO',
      s3Key: `aso/${joao.id}/aso-periodico-2026.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: 98400,
      hash: 'ca978112ca1bbdcafac231b39a23dc4da786081442f0b7849e7b25e1a38de8e2',
      digitalSignature: 'Assinado digitalmente por Dr. Roberto Tanaka (CRM-SP 998877) - ICP-Brasil A1',
    },
  });

  console.log('✅ Exames laboratoriais e Laudos ASO populados.');

  // 6. Agendas e Horários (Schedules & Slots)
  const agendaUbs = await prisma.schedule.create({
    data: {
      organizationId: ubsVilaMaria.id,
      practitionerId: draAna.id,
      serviceType: 'CONSULTATION',
      active: true,
      planningHorizonStart: new Date('2026-09-01T08:00:00Z'),
      planningHorizonEnd: new Date('2026-09-30T17:00:00Z'),
    },
  });

  const slot1 = await prisma.slot.create({
    data: {
      scheduleId: agendaUbs.id,
      organizationId: ubsVilaMaria.id,
      practitionerId: draAna.id,
      status: 'BUSY',
      serviceType: 'CONSULTATION',
      start: new Date('2026-09-05T09:00:00Z'),
      end: new Date('2026-09-05T09:30:00Z'),
    },
  });

  await prisma.slot.create({
    data: {
      scheduleId: agendaUbs.id,
      organizationId: ubsVilaMaria.id,
      practitionerId: draAna.id,
      status: 'FREE',
      serviceType: 'CONSULTATION',
      start: new Date('2026-09-05T10:00:00Z'),
      end: new Date('2026-09-05T10:30:00Z'),
    },
  });

  // Agendamento Confirmado com QR Code
  await prisma.appointment.create({
    data: {
      patientId: joao.id,
      organizationId: ubsVilaMaria.id,
      practitionerId: draAna.id,
      slotId: slot1.id,
      status: 'BOOKED',
      serviceType: 'CONSULTATION',
      serviceCategory: 'SUS',
      specialty: 'Clínica Geral',
      scheduledStart: slot1.start,
      scheduledEnd: slot1.end,
      description: 'Consulta de rotina e renovação de receita',
      qrCode: `CHK-IN-${joao.id.substring(0, 6).toUpperCase()}-20260905`,
    },
  });

  console.log('✅ Agendas, horários (Slots) e Agendamentos cadastrados.');

  // 7. Eventos de Auditoria LGPD (AuditEvents)
  await prisma.auditEvent.createMany({
    data: [
      {
        type: 'rest',
        subtype: 'access',
        action: 'READ',
        outcomeCode: 'SUCCESS',
        outcomeDesc: 'Acesso autorizado pelo consentimento ativo do Hospital Santa Casa.',
        agentType: 'PRACTITIONER',
        agentId: drCarlos.id,
        agentDisplay: `${drCarlos.fullName} (${drCarlos.registryType}-${drCarlos.registryState} ${drCarlos.registryNumber})`,
        agentOrganizationId: santaCasa.id,
        entityType: 'DiagnosticReport',
        entityId: relHemograma.id,
        entityDisplay: 'Hemograma Completo (20/08/2026)',
        patientId: joao.id,
        sourceIp: '189.120.45.10',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ProntuarioEletronico/3.2',
        recorded: new Date('2026-08-21T10:15:00Z'),
      },
      {
        type: 'rest',
        subtype: 'access',
        action: 'READ',
        outcomeCode: 'SUCCESS',
        outcomeDesc: 'Consulta de ASO ocupacional autorizada pelo consentimento da empresa.',
        agentType: 'ORGANIZATION',
        agentId: techCorp.id,
        agentDisplay: `${techCorp.name} (Medicina do Trabalho)`,
        agentOrganizationId: techCorp.id,
        entityType: 'DocumentReference',
        entityId: docAso.id,
        entityDisplay: 'Atestado de Saúde Ocupacional (ASO)',
        patientId: joao.id,
        sourceIp: '200.180.12.5',
        recorded: new Date('2026-08-22T14:30:00Z'),
      },
      {
        type: 'consent-enforcement',
        subtype: 'blocked',
        action: 'READ',
        outcomeCode: 'MINOR_FAILURE',
        outcomeDesc: 'Bloqueio LGPD: Tentativa de consulta a hemograma pelo RH da TechCorp rejeitada pelo motor de políticas.',
        agentType: 'ORGANIZATION',
        agentId: techCorp.id,
        agentDisplay: `${techCorp.name} (RH)`,
        entityType: 'DiagnosticReport',
        patientId: joao.id,
        sourceIp: '200.180.12.5',
        recorded: new Date('2026-08-22T14:32:00Z'),
      },
    ],
  });

  // 8. Notificações do Cidadão
  await prisma.notification.createMany({
    data: [
      {
        patientId: joao.id,
        type: 'LAB_RESULT',
        title: 'Novo Laudo Disponível',
        body: 'Seu exame de Hemograma Completo realizado no Fleury já está disponível.',
        entityId: relHemograma.id,
        read: false,
      },
      {
        patientId: joao.id,
        type: 'APPOINTMENT',
        title: 'Consulta Agendada na UBS',
        body: 'Consulta com Dra. Ana Paula Costa confirmada para 05/09 às 09:00.',
        read: true,
      },
    ],
  });

  console.log('✅ Trilha de Auditoria e Notificações populadas com sucesso!');
  console.log('🎉 Carga inicial finalizada!');
}

main()
  .catch((e) => {
    console.error('❌ Erro no seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
