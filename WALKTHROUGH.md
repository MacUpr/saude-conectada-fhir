# 🏥 Saúde Conectada — Full Codebase Audit Report

> **Audited on:** 29/08/2026 · **Auditors:** 3 parallel agents (Backend, Frontend, Infrastructure)  
> **Verification:** `tsc --noEmit` ✅ · 133 tests passing ✅ · Frontend production build ✅

---

## Executive Summary

The platform is a **fully functional prototype** of a unified healthcare information exchange (HIE) built on HL7 FHIR R4, with LGPD-compliant granular consent enforcement. It compiles cleanly, all 133 tests pass, and the frontend builds for production.

### Codebase Statistics

| Layer | Files | Lines of Code |
|---|---|---|
| Backend (`src/`) | 47 `.ts` files | 4,826 |
| Backend Tests | 5 files | 792 |
| Prisma (Schema + Seed) | 2 files | 853 |
| Frontend (`src/`) | 17 `.tsx`/`.ts` files | 2,517 |
| Documentation | 6 `.md` files | 1,415 |
| Infrastructure | 4 files (Docker, Keycloak, init) | ~250 |
| **Total** | **~81 files** | **~10,650** |

### Test Results

| Suite | Tests | Status |
|---|---|---|
| `motor-consentimento.test.ts` — Consent engine PDP decisions | 31 | ✅ All pass |
| `rotas-protegidas.test.ts` — HTTP auth/authz integration | 35 | ✅ All pass |
| `validadores.test.ts` — CPF/CNS/CNES validators | 27 | ✅ All pass |
| `agenda.test.ts` — Scheduling slot generation | 12 | ✅ All pass |
| `paginas.test.tsx` — Patient portal pages | 6 | ✅ All pass |
| `portais.test.tsx` — Clinical/Employer/Lab portals | 11 | ✅ All pass |
| Frontend production build (`tsc -b && vite build`) | — | ✅ 245 KB gzipped |

---

## What Was Done — Complete Inventory

### 1. Backend API (Fastify + TypeScript + Prisma)

#### Configuration & Infrastructure
- **`config/env.ts`** — Zod-validated environment variables (DB, S3, Keycloak, Gov.br, Redis)
- **`config/database.ts`** — PrismaClient singleton with dev hot-reload
- **`config/storage.ts`** — S3/MinIO client with upload, presigned URLs, and delete
- **`prisma/schema.prisma`** — 12 models, 16 enums, full relation graph
- **`prisma/seed.ts`** — Realistic SUS demo data (hospitals, UBS, labs, employer, patients, exams, consents, audit trail)

#### FHIR R4 Type System (7 builders + validators)
- **`fhir/types.ts`** — All FHIR R4 interfaces + Brazilian NamingSystems
- **`fhir/patient.ts`** — Patient builder with CPF/CNS identifiers (RNDS BR Core profile)
- **`fhir/consent.ts`** — Consent builder with LGPD provisions
- **`fhir/diagnostic-report.ts`** — DiagnosticReport + Observation builder
- **`fhir/document-reference.ts`** — DocumentReference builder (PDF links)
- **`fhir/appointment.ts`** — Appointment + Slot + Schedule builder
- **`fhir/audit-event.ts`** — AuditEvent builder
- **`fhir/validators.ts`** — Real check-digit algorithms for CPF, CNS, CNES, LOINC

#### Security & Middleware (5 layers)
- **`middlewares/authenticate.ts`** — JWT verification with issuer/audience enforcement
- **`middlewares/consent-enforcement.ts`** — PEP (Policy Enforcement Point) intercepting all clinical requests
- **`middlewares/audit-logger.ts`** — Request metadata capture and UUID tracing
- **`middlewares/rate-limiter.ts`** — Per-route rate limiting (auth: 10/min, labs: 30/min)
- **`middlewares/error-handler.ts`** — Centralized error handler hiding DB internals

#### Business Modules (10 controllers, 10 API route groups)

| Module | Routes | What It Does |
|---|---|---|
| **Auth** | `/api/v1/auth/*` | Dev token issuance, `/me`, SMART-on-FHIR `.well-known` |
| **Consent** | `/api/v1/consents/*` | CRUD for patient consent policies with audit logging |
| **Consent Engine** | (internal) | PDP with two-pass DENY-overrides-PERMIT, employer ceiling, emergency override |
| **Labs** | `/api/v1/labs/*` | Lab result ingestion, PDF upload to S3, patient notification |
| **Scheduling** | `/api/v1/scheduling/*` | Slot search, booking, cancellation, QR code check-in |
| **Patient Portal** | `/api/v1/portal/*` | Health timeline, summary dashboard, notifications, audit history |
| **Audit** | `/api/v1/audit/*` | Patient access history (LGPD Art. 9), system audit logs |
| **Patients** | `/api/v1/patients/*` | Patient profile, actor registration (Organization, Practitioner) |
| **Employer** | `/api/v1/employer/*` | ASO-only access wrapped in FHIR Bundle searchset |
| **Clinical** | `/api/v1/clinical/*` | Patient lookup by CPF/CNS, consent-filtered report access |
| **FHIR API** | `/fhir/*` | RESTful FHIR R4 endpoints (metadata, search, read) with pagination |

#### Key Architectural Decisions ✅
- **Zero-knowledge admin**: `SYSTEM_ADMIN` is blocked from all clinical endpoints
- **Two-pass consent**: DENY provisions override PERMIT provisions
- **Employer hard ceiling**: Code-level block (not just policy) restricting employers to ASO only
- **Break-the-glass**: Requires minimum 10-char justification, creates critical AuditEvent, notifies patient
- **Resource enumeration prevention**: Denied reads return 404 instead of 403 on FHIR endpoints

---

### 2. Frontend (React 18 + Tailwind v4 + Vite)

#### Patient-Facing Pages (6)
- **Minha Saúde** — Health dashboard with timeline merging reports + appointments
- **Meus Consentimentos** — Granular LGPD consent management (grant/revoke per category per actor)
- **Agendamentos** — Appointment booking with QR code check-in
- **Quem Viu Meus Dados?** — Real-time audit trail (who accessed, when, why, was it allowed)
- **Visualizador de Exame** — Lab result detail with out-of-range highlighting and PDF download
- **Login (Entrar)** — Dev login with role switcher (Patient, Doctor, Lab, Employer)

#### Multi-Actor Portals (3)
- **Portal Clínico** — Doctor/hospital patient lookup with Break-the-Glass emergency access
- **Portal Empregador** — ASO-only view with live demonstration of LGPD blocking
- **Portal Laboratório** — Digital lab report upload form (structured LOINC + PDF)

#### UI Components Library (`Base.tsx`)
- `Cartao`, `Etiqueta`, `Botao`, `Entrada`, `Carregando`, `Vazio`, `Erro`
- Category/purpose label dictionaries in Portuguese
- Date formatting utilities for Brazilian locale

#### Architecture
- Role-based navigation (menu items filter by authenticated role)
- `@tanstack/react-query` for data fetching with cache invalidation
- Vite proxy to backend (`/api` and `/fhir` → `localhost:3000`)
- LGPD headers (`X-Purpose-Of-Use`, `X-Emergency-Override`) sent from clinical portals

---

### 3. Infrastructure & Documentation

| File | Status |
|---|---|
| `docker-compose.yml` — PostgreSQL 16, Keycloak 24, MinIO, Redis, Backend | ✅ Complete |
| `backend/Dockerfile` — Multi-stage build, non-root user | ✅ Complete |
| `infra/keycloak/saude-conectada-realm.json` — Realm with 6 roles, 2 clients, SMART scopes | ✅ Complete |
| `infra/postgres-init/01-keycloak-db.sh` — Keycloak DB isolation | ✅ Complete |
| `docs/LGPD_CONFORMIDADE.md` — RIPD, legal bases, privacy-by-design | ✅ Complete |
| `docs/RNDS_INTEGRACAO.md` — mTLS guide, Bundle examples, homologation steps | ✅ Complete |
| `docs/API_LABORATORIOS.md` — REST API spec for lab systems (LIS) | ✅ Complete |
| `docs/GLOSSARIO_TERMINOLOGIAS.md` — LOINC, TUSS, SIGTAP, CID, CNES, CBO tables | ✅ Complete |
| `PLANO_ARQUITETURA.md` — Full architecture plan (811 lines) | ✅ Complete |

---

## What Is Missing — Gap Analysis

### 🔴 Critical for Production (Must-Have Before Deploy)

| # | Gap | Impact | Effort |
|---|---|---|---|
| 1 | **Real Gov.br OIDC integration** — Currently uses dev-token (HS256 JWT signed locally). Production requires federating with Gov.br OIDC (Prata/Ouro accounts with MFA). | Auth is fake | High |
| 2 | **Keycloak JWKS validation** — Backend signs/verifies JWTs locally via `JWT_SECRET` instead of validating against Keycloak's public JWKS endpoint. | Token forgery risk | Medium |
| 3 | **mTLS for institutional clients** — Labs and hospitals should authenticate via mutual TLS certificates, not Bearer tokens. | B2B auth gap | High |
| 4 | **ICP-Brasil PDF signature validation** — `labs.storage.ts` computes SHA-256 hash but doesn't verify PAdES digital signatures on uploaded PDFs. | Integrity gap | Medium |
| 5 | **LGPD Art. 18 endpoints** — No routes for data deletion (right to erasure) or data portability (right to receive copy in machine-readable format). | Legal compliance | Medium |
| 6 | **Immutable audit storage (WORM)** — AuditEvents live in regular PostgreSQL table. Production needs append-only/WORM storage (OpenSearch or S3 Object Lock). | Audit integrity | High |
| 7 | **Push notifications** — `portal.notifications.ts` stores in-app only. No Firebase Cloud Messaging, APNs, SMS, or WhatsApp integration. | UX gap | Medium |

### 🟡 Important but Non-Blocking

| # | Gap | Notes |
|---|---|---|
| 8 | **CNPJ check digit validation** — `patients.service.ts` checks length (14) but not check digits. | Minor validation gap |
| 9 | **FHIR Consent mapper mismatch** — `fhir/consent.ts` reads `dbConsent.permissions` but Prisma stores `dataCategories[]` / `purposes[]` flat. The consent engine itself is correct; only the FHIR serializer is off. | Cosmetic; consent enforcement works |
| 10 | **Patient FHIR mapper** — `patientFromFhir` outputs `name` instead of `fullName` (Prisma field name). | Only affects FHIR→DB import path |
| 11 | **Observation IDs** — `DiagnosticReportBuilder.addObservation` generates IDs via `Math.random()` instead of UUIDs. | Non-critical; DB assigns real UUIDs |
| 12 | **SMART-on-FHIR scope enforcement** — Scopes are registered in Keycloak realm but not validated in backend route guards. | Feature gap |
| 13 | **Redis not consumed** — Docker Compose runs Redis 7, but no service connects to it (no BullMQ queues, no cache layer). | Wasted container |
| 14 | **Terminology validation** — LOINC/TUSS codes validated against small hardcoded maps, not a FHIR terminology server. | Acceptable for MVP |
| 15 | **PLANO_ARQUITETURA.md checkboxes** — Roadmap shows only 1/~20 items checked despite most being implemented. | Doc is stale |

### 🟢 Nice-to-Have (Post-MVP)

| # | Item |
|---|---|
| 16 | OPA/Rego policy engine (currently PDP is in TypeScript — works fine but less auditable) |
| 17 | RNDS live sync (Bundle submission to Datasus staging/production) |
| 18 | DICOMweb integration for medical imaging |
| 19 | Formal RIPD document signed by DPO |
| 20 | Penetration testing & OWASP hardening |
| 21 | Mobile app (React Native or Flutter) alongside the web PWA |

---

## Architecture Diagram (As Built)

```
                    ┌──────────────────────────────────────────────────┐
                    │              FRONTEND (Vite + React 18)          │
                    │                                                  │
                    │  Patient Portal ─ Clinical ─ Employer ─ Lab     │
                    │  6 patient pages + 3 multi-actor portals         │
                    │  17 files · 2,517 lines · 17 tests               │
                    └──────────────────────┬───────────────────────────┘
                                           │ /api/v1/* and /fhir/*
                                           ▼
┌──────────────────────────────────────────────────────────────────────┐
│                  BACKEND (Fastify 4 + TypeScript)                     │
│                                                                      │
│  ┌────────────┐ ┌──────────────┐ ┌────────────┐ ┌───────────────┐  │
│  │ Auth       │ │ Consent      │ │ FHIR API   │ │ Rate Limiter  │  │
│  │ (JWT/Dev)  │ │ Engine (PDP) │ │ (R4 REST)  │ │ + Helmet      │  │
│  └─────┬──────┘ └──────┬───────┘ └─────┬──────┘ └───────────────┘  │
│        │               │               │                            │
│  ┌─────┴───────────────┴───────────────┴──────────────────────────┐ │
│  │ PEP Middleware (consent-enforcement.ts) — every clinical req   │ │
│  └────────────────────────────────────────────────────────────────┘ │
│        │               │               │               │            │
│  ┌─────┴──┐ ┌──────────┴──┐ ┌──────────┴──┐ ┌─────────┴────────┐  │
│  │ Labs   │ │ Scheduling  │ │ Clinical    │ │ Patient Portal   │  │
│  │ Upload │ │ Slots/Appts │ │ Lookup      │ │ Timeline/Notify  │  │
│  └────────┘ └─────────────┘ └─────────────┘ └──────────────────┘  │
│  ┌──────────┐ ┌───────────┐ ┌─────────────┐                       │
│  │ Employer │ │ Patients  │ │ Audit Trail │                       │
│  │ ASO Only │ │ Registry  │ │ (AuditEvent)│                       │
│  └──────────┘ └───────────┘ └─────────────┘                       │
│                                                                      │
│  47 files · 4,826 lines · 116 tests                                 │
└──────────────────────┬──────────────────┬────────────────────────────┘
                       │                  │
              ┌────────┴──────┐   ┌───────┴────────┐
              │ PostgreSQL 16 │   │ MinIO (S3)     │
              │ 12 models     │   │ PDFs/Laudos    │
              │ 16 enums      │   │ AES-256        │
              └───────────────┘   └────────────────┘
```

---

## Bottom Line

**What works today:** A developer can `docker compose up`, run `npm run db:seed`, start both backend and frontend, and walk through the complete healthcare workflow: patient logs in → sees health timeline → manages granular LGPD consents → lab uploads exam → patient gets notified → doctor searches patient (consent-gated) → employer sees only ASO → every access is audited and visible to the patient.

**What's needed for real deployment:** Gov.br OIDC, Keycloak JWKS, mTLS for institutions, ICP-Brasil signature validation, LGPD Art. 18 deletion/portability, WORM audit storage, and real push notifications.
