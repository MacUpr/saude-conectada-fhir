-- CreateEnum
CREATE TYPE "ConsentStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'REVOKED');

-- CreateEnum
CREATE TYPE "ConsentActorType" AS ENUM ('ORGANIZATION', 'PRACTITIONER', 'CATEGORY');

-- CreateEnum
CREATE TYPE "ConsentProvisionType" AS ENUM ('DENY', 'PERMIT');

-- CreateEnum
CREATE TYPE "OrganizationType" AS ENUM ('HOSPITAL', 'UBS', 'LABORATORY', 'EMPLOYER', 'CLINIC');

-- CreateEnum
CREATE TYPE "RegistryType" AS ENUM ('CRM', 'CRF', 'COREN', 'CRO');

-- CreateEnum
CREATE TYPE "DataCategory" AS ENUM ('GENERAL_HEALTH', 'LAB_RESULTS_STANDARD', 'OCCUPATIONAL_ASO', 'IMAGING', 'RESTRICTED_SENSITIVE', 'PRESCRIPTION', 'VACCINATION');

-- CreateEnum
CREATE TYPE "DiagnosticReportStatus" AS ENUM ('REGISTERED', 'PARTIAL', 'PRELIMINARY', 'FINAL', 'AMENDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DocumentReferenceType" AS ENUM ('LAB_REPORT', 'IMAGING', 'PRESCRIPTION', 'ASO', 'ATESTADO', 'OTHER');

-- CreateEnum
CREATE TYPE "AppointmentStatus" AS ENUM ('PROPOSED', 'PENDING', 'BOOKED', 'ARRIVED', 'FULFILLED', 'CANCELLED', 'NOSHOW');

-- CreateEnum
CREATE TYPE "ServiceType" AS ENUM ('CONSULTATION', 'LAB_COLLECTION', 'IMAGING', 'VACCINATION', 'TELEMEDICINE');

-- CreateEnum
CREATE TYPE "ServiceCategory" AS ENUM ('SUS', 'PRIVATE', 'INSURANCE');

-- CreateEnum
CREATE TYPE "SlotStatus" AS ENUM ('FREE', 'BUSY', 'BUSY_UNAVAILABLE');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('CREATE', 'READ', 'UPDATE', 'DELETE', 'SEARCH');

-- CreateEnum
CREATE TYPE "AuditOutcomeCode" AS ENUM ('SUCCESS', 'MINOR_FAILURE', 'SERIOUS_FAILURE', 'MAJOR_FAILURE');

-- CreateEnum
CREATE TYPE "AuditAgentType" AS ENUM ('PATIENT', 'PRACTITIONER', 'ORGANIZATION', 'SYSTEM');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('LAB_RESULT', 'APPOINTMENT', 'REMINDER', 'CONSENT', 'SECURITY');

-- CreateTable
CREATE TABLE "Patient" (
    "id" TEXT NOT NULL,
    "cpf" TEXT NOT NULL,
    "cns" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "birthDate" TIMESTAMP(3) NOT NULL,
    "gender" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "address" JSONB,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Patient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Consent" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "status" "ConsentStatus" NOT NULL,
    "scope" TEXT NOT NULL,
    "actorType" "ConsentActorType" NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorDisplay" TEXT NOT NULL,
    "dataCategories" TEXT[],
    "purposes" TEXT[],
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3),
    "provisionType" "ConsentProvisionType" NOT NULL,
    "provisions" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "Consent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "cnes" TEXT NOT NULL,
    "cnpj" TEXT NOT NULL,
    "type" "OrganizationType" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "phone" TEXT,
    "email" TEXT,
    "address" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Practitioner" (
    "id" TEXT NOT NULL,
    "cpf" TEXT NOT NULL,
    "cns" TEXT,
    "fullName" TEXT NOT NULL,
    "registryType" "RegistryType" NOT NULL,
    "registryNumber" TEXT NOT NULL,
    "registryState" TEXT NOT NULL,
    "specialty" TEXT,
    "organizationId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Practitioner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiagnosticReport" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "practitionerId" TEXT,
    "organizationId" TEXT NOT NULL,
    "status" "DiagnosticReportStatus" NOT NULL,
    "category" TEXT NOT NULL,
    "dataCategory" "DataCategory" NOT NULL,
    "loincCode" TEXT NOT NULL,
    "tussCode" TEXT,
    "sigtapCode" TEXT,
    "title" TEXT NOT NULL,
    "conclusion" TEXT,
    "performedAt" TIMESTAMP(3) NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DiagnosticReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Observation" (
    "id" TEXT NOT NULL,
    "diagnosticReportId" TEXT NOT NULL,
    "dataCategory" "DataCategory" NOT NULL,
    "loincCode" TEXT NOT NULL,
    "component" TEXT NOT NULL,
    "valueQuantity" DOUBLE PRECISION,
    "valueString" TEXT,
    "unit" TEXT,
    "referenceRangeLow" DOUBLE PRECISION,
    "referenceRangeHigh" DOUBLE PRECISION,
    "interpretation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Observation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentReference" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "diagnosticReportId" TEXT,
    "type" "DocumentReferenceType" NOT NULL,
    "dataCategory" "DataCategory" NOT NULL,
    "s3Key" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "hash" TEXT NOT NULL,
    "digitalSignature" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentReference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Appointment" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "practitionerId" TEXT,
    "slotId" TEXT,
    "status" "AppointmentStatus" NOT NULL,
    "serviceType" "ServiceType" NOT NULL,
    "serviceCategory" "ServiceCategory" NOT NULL,
    "specialty" TEXT,
    "scheduledStart" TIMESTAMP(3) NOT NULL,
    "scheduledEnd" TIMESTAMP(3) NOT NULL,
    "description" TEXT,
    "qrCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "Appointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Slot" (
    "id" TEXT NOT NULL,
    "scheduleId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "practitionerId" TEXT,
    "status" "SlotStatus" NOT NULL,
    "start" TIMESTAMP(3) NOT NULL,
    "end" TIMESTAMP(3) NOT NULL,
    "serviceType" "ServiceType" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Slot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Schedule" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "practitionerId" TEXT,
    "serviceType" "ServiceType" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "planningHorizonStart" TIMESTAMP(3) NOT NULL,
    "planningHorizonEnd" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Schedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "subtype" TEXT NOT NULL,
    "action" "AuditAction" NOT NULL,
    "recorded" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "outcomeCode" "AuditOutcomeCode" NOT NULL,
    "outcomeDesc" TEXT,
    "agentType" "AuditAgentType" NOT NULL,
    "agentId" TEXT NOT NULL,
    "agentDisplay" TEXT NOT NULL,
    "agentOrganizationId" TEXT,
    "entityType" TEXT,
    "entityId" TEXT,
    "entityDisplay" TEXT,
    "consentId" TEXT,
    "patientId" TEXT,
    "sourceIp" TEXT,
    "userAgent" TEXT,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "entityId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Patient_cpf_key" ON "Patient"("cpf");

-- CreateIndex
CREATE UNIQUE INDEX "Patient_cns_key" ON "Patient"("cns");

-- CreateIndex
CREATE INDEX "Patient_cpf_idx" ON "Patient"("cpf");

-- CreateIndex
CREATE INDEX "Patient_cns_idx" ON "Patient"("cns");

-- CreateIndex
CREATE INDEX "Consent_patientId_idx" ON "Consent"("patientId");

-- CreateIndex
CREATE INDEX "Consent_status_idx" ON "Consent"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Organization_cnes_key" ON "Organization"("cnes");

-- CreateIndex
CREATE UNIQUE INDEX "Organization_cnpj_key" ON "Organization"("cnpj");

-- CreateIndex
CREATE INDEX "Organization_cnes_idx" ON "Organization"("cnes");

-- CreateIndex
CREATE INDEX "Organization_cnpj_idx" ON "Organization"("cnpj");

-- CreateIndex
CREATE UNIQUE INDEX "Practitioner_cpf_key" ON "Practitioner"("cpf");

-- CreateIndex
CREATE INDEX "Practitioner_cpf_idx" ON "Practitioner"("cpf");

-- CreateIndex
CREATE INDEX "Practitioner_organizationId_idx" ON "Practitioner"("organizationId");

-- CreateIndex
CREATE INDEX "DiagnosticReport_patientId_performedAt_idx" ON "DiagnosticReport"("patientId", "performedAt");

-- CreateIndex
CREATE INDEX "DiagnosticReport_organizationId_idx" ON "DiagnosticReport"("organizationId");

-- CreateIndex
CREATE INDEX "DiagnosticReport_status_idx" ON "DiagnosticReport"("status");

-- CreateIndex
CREATE INDEX "DiagnosticReport_dataCategory_idx" ON "DiagnosticReport"("dataCategory");

-- CreateIndex
CREATE INDEX "Observation_diagnosticReportId_idx" ON "Observation"("diagnosticReportId");

-- CreateIndex
CREATE INDEX "Observation_dataCategory_idx" ON "Observation"("dataCategory");

-- CreateIndex
CREATE INDEX "DocumentReference_patientId_idx" ON "DocumentReference"("patientId");

-- CreateIndex
CREATE INDEX "DocumentReference_diagnosticReportId_idx" ON "DocumentReference"("diagnosticReportId");

-- CreateIndex
CREATE INDEX "DocumentReference_dataCategory_idx" ON "DocumentReference"("dataCategory");

-- CreateIndex
CREATE UNIQUE INDEX "Appointment_slotId_key" ON "Appointment"("slotId");

-- CreateIndex
CREATE INDEX "Appointment_patientId_scheduledStart_idx" ON "Appointment"("patientId", "scheduledStart");

-- CreateIndex
CREATE INDEX "Appointment_organizationId_idx" ON "Appointment"("organizationId");

-- CreateIndex
CREATE INDEX "Appointment_status_idx" ON "Appointment"("status");

-- CreateIndex
CREATE INDEX "Slot_scheduleId_idx" ON "Slot"("scheduleId");

-- CreateIndex
CREATE INDEX "Slot_organizationId_idx" ON "Slot"("organizationId");

-- CreateIndex
CREATE INDEX "Slot_status_start_idx" ON "Slot"("status", "start");

-- CreateIndex
CREATE INDEX "Schedule_organizationId_idx" ON "Schedule"("organizationId");

-- CreateIndex
CREATE INDEX "AuditEvent_agentId_idx" ON "AuditEvent"("agentId");

-- CreateIndex
CREATE INDEX "AuditEvent_entityId_idx" ON "AuditEvent"("entityId");

-- CreateIndex
CREATE INDEX "AuditEvent_recorded_idx" ON "AuditEvent"("recorded");

-- CreateIndex
CREATE INDEX "AuditEvent_patientId_recorded_idx" ON "AuditEvent"("patientId", "recorded");

-- CreateIndex
CREATE INDEX "Notification_patientId_createdAt_idx" ON "Notification"("patientId", "createdAt");

-- AddForeignKey
ALTER TABLE "Consent" ADD CONSTRAINT "Consent_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Practitioner" ADD CONSTRAINT "Practitioner_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiagnosticReport" ADD CONSTRAINT "DiagnosticReport_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiagnosticReport" ADD CONSTRAINT "DiagnosticReport_practitionerId_fkey" FOREIGN KEY ("practitionerId") REFERENCES "Practitioner"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiagnosticReport" ADD CONSTRAINT "DiagnosticReport_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Observation" ADD CONSTRAINT "Observation_diagnosticReportId_fkey" FOREIGN KEY ("diagnosticReportId") REFERENCES "DiagnosticReport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentReference" ADD CONSTRAINT "DocumentReference_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentReference" ADD CONSTRAINT "DocumentReference_diagnosticReportId_fkey" FOREIGN KEY ("diagnosticReportId") REFERENCES "DiagnosticReport"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_practitionerId_fkey" FOREIGN KEY ("practitionerId") REFERENCES "Practitioner"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "Slot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Slot" ADD CONSTRAINT "Slot_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Slot" ADD CONSTRAINT "Slot_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Slot" ADD CONSTRAINT "Slot_practitionerId_fkey" FOREIGN KEY ("practitionerId") REFERENCES "Practitioner"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Schedule" ADD CONSTRAINT "Schedule_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Schedule" ADD CONSTRAINT "Schedule_practitionerId_fkey" FOREIGN KEY ("practitionerId") REFERENCES "Practitioner"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

