# 🏥 Plataforma Unificada de Saúde Conectada — Plano de Arquitetura

> **Padrão:** HL7 FHIR R4 · **Integração Gov:** RNDS / Datasus / Gov.br  
> **Conformidade:** LGPD (Lei 13.709/2018) — Dados Pessoais Sensíveis (Art. 11)  
> **Versão:** 1.0 · **Data:** 28/08/2026

---

## Sumário

1. [Visão Geral](#1-visão-geral)
2. [Problemas que a Plataforma Resolve](#2-problemas-que-a-plataforma-resolve)
3. [Arquitetura de Alto Nível](#3-arquitetura-de-alto-nível)
4. [Atores e Níveis de Acesso](#4-atores-e-níveis-de-acesso)
5. [Conformidade LGPD — Motor de Consentimento Granular](#5-conformidade-lgpd--motor-de-consentimento-granular)
6. [Modelo de Dados FHIR R4 (Perfis Brasileiros)](#6-modelo-de-dados-fhir-r4-perfis-brasileiros)
7. [Fluxo 1 — Upload de Exame pelo Laboratório (Fim do Papel)](#7-fluxo-1--upload-de-exame-pelo-laboratório-fim-do-papel)
8. [Fluxo 2 — Agendamento Unificado pelo App](#8-fluxo-2--agendamento-unificado-pelo-app)
9. [Fluxo 3 — Controle de Consentimento pelo Paciente](#9-fluxo-3--controle-de-consentimento-pelo-paciente)
10. [Fluxo 4 — Acesso do Empregador (ASO / Medicina do Trabalho)](#10-fluxo-4--acesso-do-empregador-aso--medicina-do-trabalho)
11. [Stack Tecnológico](#11-stack-tecnológico)
12. [Estrutura do Projeto](#12-estrutura-do-projeto)
13. [Segurança & Criptografia](#13-segurança--criptografia)
14. [Roadmap de Implementação](#14-roadmap-de-implementação)
15. [Glossário](#15-glossário)

---

## 1. Visão Geral

A plataforma atua como um **Health Information Exchange (HIE)** centrado no paciente, conectando de forma unificada:

- **Cidadão / Paciente** — dono dos seus dados, com controle total de consentimento.
- **SUS (RNDS)** — interoperabilidade com a Rede Nacional de Dados em Saúde do Ministério da Saúde.
- **Hospitais & Clínicas** — acesso ao histórico clínico autorizado pelo paciente.
- **Postos de Saúde (UBS)** — agendamentos e prontuário eletrônico integrado.
- **Laboratórios** — upload digital de exames e laudos eliminando a entrega em papel.
- **Empregadores** — acesso restrito exclusivamente a ASO e atestados de aptidão ocupacional.

A interoperabilidade semântica e sintática é garantida pelo padrão **HL7 FHIR R4** com perfis brasileiros (BR Core / RNDS).

---

## 2. Problemas que a Plataforma Resolve

| # | Problema Atual | Solução da Plataforma |
|---|---|---|
| 1 | Paciente precisa ir buscar exames impressos no laboratório | Laboratório faz upload digital → notificação instantânea no app |
| 2 | Dados de saúde fragmentados entre múltiplos hospitais e postos | Repositório FHIR centralizado com histórico unificado |
| 3 | Empregador acessa dados clínicos sensíveis sem autorização | Motor de consentimento LGPD bloqueia tudo que não seja ASO/Aptidão |
| 4 | Paciente não sabe quem acessou seus dados | Módulo "Quem viu meus dados?" com auditoria em tempo real |
| 5 | Agendamento fragmentado — cada lugar com seu sistema | Agendamento unificado (UBS, hospital, laboratório) em um único app |
| 6 | Falta de padrão nos dados entre sistemas diferentes | HL7 FHIR R4 + terminologias brasileiras (LOINC, TUSS, CID-10, SIGTAP) |
| 7 | Dificuldade de integração com sistemas governamentais | Perfis compatíveis com RNDS / Datasus / Gov.br |

---

## 3. Arquitetura de Alto Nível

```
┌─────────────────────────────────────────────────────────────────────┐
│                     CAMADA DE CLIENTES / FRONT-END                  │
│                                                                     │
│  ┌──────────────┐ ┌───────────────┐ ┌──────────┐ ┌──────────────┐  │
│  │  📱 App do   │ │ 💻 Portal     │ │ 🏥 LIS / │ │ 🏢 Portal    │  │
│  │   Cidadão    │ │   Clínico     │ │   HIS    │ │  Empregador  │  │
│  │  (Mobile +   │ │  (Médicos /   │ │ (Labs /  │ │  (Medicina   │  │
│  │    Web)      │ │  UBS / Hosp)  │ │ Hospita) │ │  do Trab.)   │  │
│  └──────┬───────┘ └───────┬───────┘ └────┬─────┘ └──────┬───────┘  │
│         │                 │              │               │          │
└─────────┼─────────────────┼──────────────┼───────────────┼──────────┘
          │                 │              │               │
          ▼                 ▼              ▼               ▼
┌─────────────────────────────────────────────────────────────────────┐
│              🔐 API GATEWAY & SEGURANÇA (Kong / Envoy)              │
│                                                                     │
│  • Rate Limiting & WAF           • mTLS (Labs / Hospitais)          │
│  • Terminação TLS                • Roteamento Inteligente           │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐    │
│  │ 🛡️ IDENTITY & AUTH ENGINE (Keycloak / Gov.br OIDC)          │    │
│  │   • SMART on FHIR v2 / OAuth 2.1                           │    │
│  │   • Login Gov.br (Prata/Ouro) + MFA                         │    │
│  │   • RBAC + ABAC (Attribute-Based Access Control)            │    │
│  └─────────────────────────────────────────────────────────────┘    │
└─────────────────────────────┬───────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│               MICROSSERVIÇOS — CORE ENGINES                         │
│                                                                     │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌───────────┐  │
│  │ ⚖️ CONSENT    │ │ 🔥 FHIR      │ │ 📅 SCHEDU-   │ │ 🧪 LAB    │  │
│  │   ENGINE     │ │   SERVER     │ │   LING       │ │ INGESTION │  │
│  │              │ │              │ │   ENGINE     │ │  ENGINE   │  │
│  │ • PEP / PDP  │ │ • HAPI FHIR  │ │              │ │           │  │
│  │ • OPA Rego   │ │ • BR Core    │ │ • Slot /     │ │ • LOINC   │  │
│  │ • Filtragem  │ │ • Validação  │ │   Appoint.   │ │ • TUSS    │  │
│  │   granular   │ │   perfis     │ │ • SUS /      │ │ • PDF +   │  │
│  │ • Masking    │ │ • Search     │ │   Privado    │ │   FHIR    │  │
│  └──────┬───────┘ └──────┬───────┘ └──────┬───────┘ └─────┬─────┘  │
│         │                │               │               │          │
│  ┌──────┴────────────────┴───────────────┴───────────────┴───────┐  │
│  │ 📜 AUDIT & COMPLIANCE LOGGER (AuditEvent FHIR — Imutável)    │  │
│  └───────────────────────────────────────────────────────────────┘  │
└─────────────────────────────┬───────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                PERSISTÊNCIA SEGURA (Criptografia em Repouso)        │
│                                                                     │
│  ┌────────────────┐  ┌─────────────────┐  ┌───────────────────┐    │
│  │ 🗄️ PostgreSQL   │  │ 📦 Object Store  │  │ 🔒 Audit Store    │    │
│  │   + JSONB       │  │  (S3 c/ SSE-KMS) │  │  (WORM / Immut.)  │    │
│  │ (Dados FHIR)    │  │ (PDFs / DICOM)   │  │  (AuditEvents)    │    │
│  └────────────────┘  └─────────────────┘  └───────────────────┘    │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 4. Atores e Níveis de Acesso

### Matriz de Permissões por Papel (Role-Based + Attribute-Based)

| Ator | Autenticação | Dados Acessíveis (com consentimento) | Dados NUNCA Acessíveis |
|---|---|---|---|
| **Paciente / Cidadão** | Gov.br (Prata/Ouro) + MFA | Todos os seus próprios dados (100%) | N/A — é o dono |
| **Médico Assistente** | CRM + SMART on FHIR | Prontuário completo (se autorizado) | Dados de medicina do trabalho (ASO) |
| **UBS / Posto de Saúde** | CNES + mTLS Institucional | Dados do território / agendamentos | Dados sensíveis sem consentimento explícito |
| **Hospital** | CNES + mTLS Institucional | Prontuário de emergência (break-the-glass) + dados autorizados | Dados de empregador |
| **Laboratório** | CNES + mTLS Institucional | **Apenas escrita (upload)** — não lê dados de outros labs | Prontuário, dados pessoais fora do escopo de exame |
| **Empregador** | CNPJ + Certificado A1/A3 | **Exclusivamente** ASO e atestados de aptidão | Exames laboratoriais, prontuário, diagnósticos, saúde mental |
| **Administrador da Plataforma** | MFA forte + IP restrito | Logs e métricas operacionais | Conteúdo clínico (zero-knowledge design) |

### Regras de Ouro de Acesso

```
1. NENHUM dado é compartilhado sem consentimento ativo do paciente
   (exceto emergência vital — com auditoria severa e justificativa).

2. O empregador JAMAIS acessa exames, diagnósticos ou histórico clínico.
   Apenas: ASO (Apto / Inapto) emitido pelo médico do trabalho.

3. O laboratório APENAS faz upload (escrita) — nunca leitura de dados de terceiros.

4. Todo acesso gera um AuditEvent imutável visível ao paciente.

5. Dados sensíveis (saúde mental, ISTs, genômica, oncologia)
   exigem consentimento EXPLÍCITO SEPARADO — Art. 11 §1º LGPD.
```

---

## 5. Conformidade LGPD — Motor de Consentimento Granular

### 5.1 As 4 Dimensões do Consentimento

O paciente controla cada dimensão independentemente:

```
┌─────────────────────────────────────────────────────────────────┐
│                    MODELO DE CONSENTIMENTO LGPD                  │
│                                                                  │
│   1. QUEM pode acessar? (Actor)                                  │
│      ├── Organização específica (ex: Hospital Santa Casa)        │
│      ├── Profissional individual (ex: Dr. CRM 12345)             │
│      └── Categoria (ex: Médicos do Trabalho da empresa X)        │
│                                                                  │
│   2. QUAL informação? (Data Category / Security Label)           │
│      ├── GENERAL_HEALTH — Sinais vitais, alergias, tipo sanguí.  │
│      ├── LAB_RESULTS_STANDARD — Hemograma, glicemia, colesterol  │
│      ├── OCCUPATIONAL_ASO — Atestado de Saúde Ocupacional        │
│      ├── IMAGING — Raio-X, Tomografia, Ressonância               │
│      └── RESTRICTED_SENSITIVE — Saúde mental, ISTs, genômica     │
│          ⚠️  (Exige consentimento explícito separado)             │
│                                                                  │
│   3. PARA QUÊ? (Purpose of Use)                                  │
│      ├── TREAT — Tratamento / Cuidado Clínico                    │
│      ├── EMERGENCY — Break-the-Glass (emergência vital)          │
│      ├── ETR — Exame Admissional / Demissional / Periódico       │
│      ├── PAY — Faturamento e Convênio                            │
│      └── RESEARCH — Pesquisa Científica (anonimizado)            │
│                                                                  │
│   4. POR QUANTO TEMPO? (Period)                                   │
│      ├── Permanente (até revogação)                               │
│      ├── Temporário (ex: "válido por 7 dias durante internação") │
│      └── Evento único (ex: "apenas para esta consulta")          │
│                                                                  │
│   ⚡ Revogação instantânea com 1 clique no app a qualquer momento │
└─────────────────────────────────────────────────────────────────┘
```

### 5.2 Recurso FHIR `Consent` — Exemplo Prático

```json
{
  "resourceType": "Consent",
  "id": "consent-emp-aso-only",
  "status": "active",
  "scope": {
    "coding": [{ "system": "http://terminology.hl7.org/CodeSystem/consentscope", "code": "patient-privacy" }]
  },
  "patient": {
    "reference": "Patient/cpf-12345678900"
  },
  "dateTime": "2026-08-28T12:00:00-03:00",
  "organization": [{ "reference": "Organization/empregador-tech-corp" }],
  "provision": {
    "type": "deny",
    "provision": [
      {
        "type": "permit",
        "actor": [
          {
            "role": { "coding": [{ "code": "EMPLOYER", "display": "Empregador" }] },
            "reference": { "reference": "Organization/empregador-tech-corp" }
          }
        ],
        "class": [
          { "system": "http://saude-conectada.gov.br/category", "code": "OCCUPATIONAL_ASO" }
        ],
        "purpose": [
          { "system": "http://terminology.hl7.org/CodeSystem/v3-ActReason", "code": "ETR" }
        ],
        "period": { "start": "2026-08-28", "end": "2027-08-28" }
      }
    ]
  }
}
```

> **Tradução:** "Negar TUDO ao empregador Tech Corp, EXCETO dados de categoria ASO/Aptidão Ocupacional, para finalidade de Exame Admissional/Periódico, válido por 1 ano."

### 5.3 Módulo "Quem Viu Meus Dados?" (Transparência LGPD)

Cada acesso gera um `AuditEvent` imutável:

```json
{
  "resourceType": "AuditEvent",
  "type": { "code": "rest", "display": "RESTful Operation" },
  "subtype": [{ "code": "read", "display": "read" }],
  "recorded": "2026-08-28T14:32:15-03:00",
  "agent": [
    {
      "who": { "reference": "Practitioner/crm-sp-12345", "display": "Dr. Maria Silva" },
      "requestor": true
    },
    {
      "who": { "reference": "Organization/hospital-santa-casa", "display": "Hospital Santa Casa" },
      "requestor": false
    }
  ],
  "entity": [
    {
      "what": { "reference": "DiagnosticReport/hemograma-2026-08" },
      "type": { "code": "DiagnosticReport" },
      "name": "Hemograma Completo — Resultado de 15/08/2026"
    }
  ],
  "outcomeDesc": "Acesso autorizado pelo consentimento consent-medico-hosp-santa-casa"
}
```

No app do paciente, isso aparece como:

```
📋 Histórico de Acessos aos Meus Dados
─────────────────────────────────────────
🕐 28/08/2026 às 14:32
👤 Dra. Maria Silva (CRM-SP 12345)
🏥 Hospital Santa Casa
📄 Acessou: Hemograma Completo (15/08/2026)
✅ Autorizado pelo consentimento: "Médicos do Hospital Santa Casa"
─────────────────────────────────────────
```

---

## 6. Modelo de Dados FHIR R4 (Perfis Brasileiros)

### Mapeamento Completo de Recursos

| Domínio | Recurso FHIR R4 | Identificadores / Terminologias BR |
|---|---|---|
| **Identificação do Cidadão** | `Patient` | CPF (`rnds.saude.gov.br/fhir/r4/NamingSystem/cpf`), CNS (`cns`), RG |
| **Gestão de Consentimento** | `Consent` | Categorias customizadas (GENERAL_HEALTH, LAB_RESULTS, ASO, RESTRICTED) |
| **Exames Laboratoriais** | `DiagnosticReport` + `Observation` | LOINC (internacional), TUSS (saúde suplementar), SIGTAP (SUS) |
| **Laudos em PDF / Imagem** | `DocumentReference` + `Binary` | Assinatura digital ICP-Brasil (PAdES) |
| **Imagens Médicas** | `ImagingStudy` + `DocumentReference` | DICOM (Raio-X, TC, RM) via DICOMweb |
| **Prescrições** | `MedicationRequest` | ANVISA (código EAN/CMED), DCB (Denominação Comum Brasileira) |
| **Vacinas** | `Immunization` | CVE / SI-PNI / RNDS (Campanha Nacional de Imunização) |
| **Alergias** | `AllergyIntolerance` | SNOMED CT, CID-10 |
| **Condições / Diagnósticos** | `Condition` | CID-10 (Classificação Internacional de Doenças), CID-11 |
| **Estabelecimentos** | `Organization` + `Location` | CNES (Cadastro Nacional), CNPJ |
| **Profissionais** | `Practitioner` + `PractitionerRole` | CRM, CRF, COREN, CBO (Classificação Brasileira de Ocupações) |
| **Agendamento** | `Schedule` + `Slot` + `Appointment` | Especialidade TUSS/SIGTAP, Tipo (presencial/tele/coleta) |
| **Trilha de Auditoria** | `AuditEvent` | Rastreabilidade de cada operação REST (read, search, create, update) |

### Exemplo: Patient (Paciente Brasileiro)

```json
{
  "resourceType": "Patient",
  "id": "pac-001",
  "meta": {
    "profile": ["http://rnds.saude.gov.br/fhir/r4/StructureDefinition/BRIndividuo-1.0"]
  },
  "identifier": [
    {
      "system": "http://rnds.saude.gov.br/fhir/r4/NamingSystem/cpf",
      "value": "123.456.789-00"
    },
    {
      "system": "http://rnds.saude.gov.br/fhir/r4/NamingSystem/cns",
      "value": "700000000000001"
    }
  ],
  "active": true,
  "name": [{ "use": "official", "text": "João da Silva Santos" }],
  "telecom": [
    { "system": "phone", "value": "+55 11 99999-0000" },
    { "system": "email", "value": "joao.santos@email.com" }
  ],
  "gender": "male",
  "birthDate": "1990-05-15",
  "address": [
    {
      "use": "home",
      "line": ["Rua das Flores, 123"],
      "city": "São Paulo",
      "state": "SP",
      "postalCode": "01234-567",
      "country": "BR"
    }
  ]
}
```

---

## 7. Fluxo 1 — Upload de Exame pelo Laboratório (Fim do Papel)

```
  Sistema do                                               App do
  Laboratório (LIS)          Plataforma                    Paciente
  ─────────────────   ─────────────────────────   ─────────────────
        │                      │                         │
   1.   │──── POST /api/v1/lab/results ────>│             │
        │    (CPF, LOINC, PDF assinado)      │             │
        │                      │                          │
   2.   │              Valida token mTLS     │             │
        │              Valida assinatura     │             │
        │              ICP-Brasil do PDF     │             │
        │                      │                          │
   3.   │              Grava PDF no S3       │             │
        │              (criptografia AES-256)│             │
        │                      │                          │
   4.   │              Cria FHIR Bundle:     │             │
        │              • DiagnosticReport    │             │
        │              • Observation(s)      │             │
        │              • DocumentReference   │             │
        │              (link para o PDF)     │             │
        │                      │                          │
   5.   │<─── 201 Created ────│              │             │
        │    (ID do laudo)     │              │             │
        │                      │                          │
   6.   │              Dispara notificação ───────────────>│
        │              push ao paciente      │             │
        │                      │                          │
   7.   │                      │<── Abre exame no app ────│
        │                      │    (DiagnosticReport     │
        │                      │     + visualiza PDF)     │
        │                      │                          │
```

### Payload de Upload (Simplificado)

```json
{
  "patient_cpf": "123.456.789-00",
  "lab_cnes": "1234567",
  "exam_type": "hemograma_completo",
  "loinc_code": "58410-2",
  "results": [
    { "component": "Hemoglobina", "loinc": "718-7", "value": 14.2, "unit": "g/dL", "reference_range": "12.0-17.5" },
    { "component": "Leucócitos",  "loinc": "6690-2", "value": 7500, "unit": "/uL", "reference_range": "4000-11000" },
    { "component": "Plaquetas",   "loinc": "777-3", "value": 250000, "unit": "/uL", "reference_range": "150000-450000" }
  ],
  "pdf_file": "<base64 do PDF assinado digitalmente>",
  "performed_date": "2026-08-28T10:00:00-03:00",
  "practitioner_crm": "CRM-SP 54321"
}
```

---

## 8. Fluxo 2 — Agendamento Unificado pelo App

```
  Paciente (App)             Scheduling Service           UBS / Hospital / Lab
  ────────────────   ────────────────────────────   ──────────────────────────
        │                       │                            │
   1.   │── Buscar vagas ──────>│                            │
        │   (UBS próxima,       │                            │
        │    especialidade,     │                            │
        │    SUS ou convênio)   │                            │
        │                       │                            │
   2.   │                       │── GET /Slot?              │
        │                       │   schedule.actor=          │
        │                       │   Location/ubs-123&        │
        │                       │   status=free&             │
        │                       │   start=ge2026-09-01 ─────>│
        │                       │                            │
   3.   │                       │<── Slots disponíveis ─────│
        │                       │                            │
   4.   │<── Lista de horários ─│                            │
        │    e locais           │                            │
        │                       │                            │
   5.   │── Confirma slot ─────>│                            │
        │   (escolhe horário)   │                            │
        │                       │                            │
   6.   │                       │── Transação FHIR:         │
        │                       │   • Appointment(booked)    │
        │                       │   • Slot(busy) ───────────>│
        │                       │                            │
   7.   │                       │<── Confirmado ────────────│
        │                       │                            │
   8.   │<── Confirmação ──────│                            │
        │    + QR Code check-in │                            │
        │    + lembrete push    │                            │
        │                       │                            │
```

### Tipos de Agendamento Suportados

| Tipo | Exemplo | Recurso FHIR |
|---|---|---|
| **Consulta Médica SUS** | Clínica Geral na UBS Vila Maria | `Appointment` + `Slot` (serviceCategory: SUS) |
| **Consulta Especialista** | Cardiologista no Hospital Municipal | `Appointment` + referral `ServiceRequest` |
| **Coleta Laboratorial** | Hemograma no Laboratório Fleury | `Appointment` (serviceType: laboratory) |
| **Exame de Imagem** | Raio-X no Hospital São Paulo | `Appointment` (serviceType: imaging) |
| **Vacinação** | Campanha de Gripe na UBS | `Appointment` (serviceType: immunization) |
| **Telemedicina** | Teleconsulta com Dermatologista | `Appointment` (serviceType: telemed, link de vídeo) |

---

## 9. Fluxo 3 — Controle de Consentimento pelo Paciente

```
  Paciente (App)                 Consent Engine                 Banco de Dados
  ────────────────────   ─────────────────────────────   ─────────────────────
        │                          │                              │
   1.   │── Abre tela de ────────>│                              │
        │   "Meus Consentimentos" │                              │
        │                          │                              │
   2.   │<── Lista de autorizações │                              │
        │    ativas e inativas     │                              │
        │                          │                              │
   ╔════════════════════════════════════════════════════════════╗
   ║  TELA DO APP — "Meus Consentimentos"                       ║
   ║                                                            ║
   ║  🏥 Hospital Santa Casa               [✅ Ativo]           ║
   ║     📋 Dados autorizados:                                  ║
   ║        ✅ Histórico geral    ✅ Exames laboratoriais       ║
   ║        ✅ Imagens médicas    ❌ Saúde mental               ║
   ║     🎯 Finalidade: Tratamento clínico                      ║
   ║     ⏰ Válido até: 28/08/2027                              ║
   ║     [🔄 Editar]  [🗑️ Revogar]                             ║
   ║                                                            ║
   ║  ─────────────────────────────────────────                 ║
   ║                                                            ║
   ║  🏢 TechCorp Ltda (Empregador)        [✅ Ativo]           ║
   ║     📋 Dados autorizados:                                  ║
   ║        ✅ ASO / Aptidão Ocupacional                        ║
   ║        ❌ Exames    ❌ Diagnósticos   ❌ Tudo mais         ║
   ║     🎯 Finalidade: Exame admissional/periódico             ║
   ║     ⏰ Válido até: 28/02/2027                              ║
   ║     [🔄 Editar]  [🗑️ Revogar]                             ║
   ║                                                            ║
   ║  ─────────────────────────────────────────                 ║
   ║                                                            ║
   ║  🔬 Laboratório Fleury                 [⚪ Inativo]        ║
   ║     📋 Acesso: Apenas upload de exames (escrita)           ║
   ║     ⏰ Revogado em: 15/07/2026                             ║
   ║                                                            ║
   ║  [➕ Adicionar nova autorização]                            ║
   ╚════════════════════════════════════════════════════════════╝
        │                          │                              │
   3.   │── Revoga consentimento──>│                              │
        │   do Hospital Santa Casa │                              │
        │                          │                              │
   4.   │                          │── UPDATE Consent ───────────>│
        │                          │   status: "inactive"         │
        │                          │                              │
   5.   │                          │── LOG AuditEvent ───────────>│
        │                          │   "Paciente revogou..."      │
        │                          │                              │
   6.   │<── Confirmação: ────────│                              │
        │    "Acesso revogado      │                              │
        │     com sucesso"         │                              │
```

---

## 10. Fluxo 4 — Acesso do Empregador (ASO / Medicina do Trabalho)

```
  Empregador (Portal)          Consent Engine              FHIR Server
  ─────────────────────   ──────────────────────────   ─────────────────
        │                        │                           │
   1.   │── GET /patient/{cpf}/ ─>│                           │
        │   diagnostic-reports    │                           │
        │                        │                           │
   2.   │                   Verifica consentimento:           │
        │                   • Actor = Organization/empregador │
        │                   • Category = OCCUPATIONAL_ASO     │
        │                   • Purpose = ETR                   │
        │                   • Period = vigente?               │
        │                        │                           │
   3a.  │  [SE AUTORIZADO]       │                           │
        │                        │── Busca APENAS ──────────>│
        │                        │   DiagnosticReport onde   │
        │                        │   category = ASO          │
        │                        │                           │
   3b.  │                        │<── Retorna ASO ──────────│
        │                        │   (Apto / Inapto)         │
        │                        │                           │
   4.   │<── Resposta filtrada: ─│                           │
        │    APENAS o ASO         │                           │
        │    (nada mais)          │                           │
        │                        │                           │
   3c.  │  [SE NÃO AUTORIZADO]   │                           │
        │                        │                           │
   4c.  │<── HTTP 403 Forbidden ─│                           │
        │    "Consentimento não   │                           │
        │     encontrado ou       │                           │
        │     revogado"           │                           │
        │                        │── LOG AuditEvent: ───────>│
        │                        │   "Acesso negado para     │
        │                        │    Organization/empregador"│
```

---

## 11. Stack Tecnológico

### Backend

| Camada | Tecnologia | Justificativa |
|---|---|---|
| **Runtime** | Node.js 20 LTS + TypeScript 5.x | Tipagem forte, ecossistema maduro para APIs REST/FHIR |
| **Framework API** | Fastify (ou Express) | Performance superior, schema validation nativo |
| **FHIR Engine** | HAPI FHIR (JPA) ou Medplum (Node) | Servidor FHIR R4 completo com search, validation, profiles |
| **Auth / Identity** | Keycloak 24+ | SMART on FHIR, OIDC, SAML2, Gov.br federation |
| **Policy Engine** | Open Policy Agent (OPA) | ABAC granular para consentimento LGPD (políticas Rego) |
| **Banco de Dados** | PostgreSQL 16 + JSONB | Dados FHIR semi-estruturados, TDE (criptografia em repouso) |
| **Object Storage** | MinIO (dev) / AWS S3 (prod) | Laudos PDF, imagens DICOM, com SSE-KMS |
| **Message Broker** | Redis Streams ou RabbitMQ | Notificações assíncronas (novo exame, lembrete de consulta) |
| **Audit Log** | OpenSearch (append-only / WORM) | Logs imutáveis de AuditEvent para conformidade LGPD |
| **Containerização** | Docker + Docker Compose | Ambiente reproduzível para desenvolvimento |

### Frontend (App do Cidadão)

| Camada | Tecnologia | Justificativa |
|---|---|---|
| **Framework** | Next.js 15 (React 19) ou React Native (mobile nativo) | SSR para portal web + potencial PWA mobile |
| **UI Library** | shadcn/ui + Tailwind CSS 4 | Design system acessível, rápido de montar |
| **State** | Zustand ou TanStack Query | Gerenciamento de estado e cache de requisições |
| **Auth Client** | SMART on FHIR Client JS | Fluxo OAuth 2.1 padronizado para FHIR |

---

## 12. Estrutura do Projeto

```
fhir/
├── PLANO_ARQUITETURA.md          ← Este documento
│
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   ├── database.ts               # Conexão PostgreSQL (pool, TLS, criptografia)
│   │   │   ├── env.ts                     # Variáveis de ambiente tipadas (zod)
│   │   │   ├── fhir-server.ts             # Configuração do servidor FHIR
│   │   │   └── storage.ts                 # Configuração S3/MinIO
│   │   │
│   │   ├── fhir/                          # Schemas e Builders FHIR R4 (BR Core)
│   │   │   ├── types.ts                   # Tipos TypeScript dos recursos FHIR
│   │   │   ├── patient.ts                 # Patient builder (CPF, CNS, BR profile)
│   │   │   ├── consent.ts                 # Consent builder (LGPD provisions)
│   │   │   ├── diagnostic-report.ts       # DiagnosticReport + Observation
│   │   │   ├── document-reference.ts      # DocumentReference (link para PDFs)
│   │   │   ├── appointment.ts             # Appointment + Slot + Schedule
│   │   │   ├── audit-event.ts             # AuditEvent (trilha de auditoria)
│   │   │   └── validators.ts              # Validação de perfis RNDS
│   │   │
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   │   ├── auth.controller.ts     # Endpoints de login/logout
│   │   │   │   ├── auth.service.ts        # Integração Keycloak / Gov.br OIDC
│   │   │   │   ├── smart-on-fhir.ts       # Fluxo SMART on FHIR v2
│   │   │   │   └── roles.ts              # Definição de papéis (RBAC)
│   │   │   │
│   │   │   ├── consent/
│   │   │   │   ├── consent.controller.ts  # CRUD de consentimentos
│   │   │   │   ├── consent.service.ts     # Lógica de consentimento LGPD
│   │   │   │   ├── consent.engine.ts      # PEP/PDP — avalia se acesso é permitido
│   │   │   │   └── consent.policies.ts    # Regras de filtragem por categoria
│   │   │   │
│   │   │   ├── labs/
│   │   │   │   ├── labs.controller.ts     # Endpoint de upload de exames
│   │   │   │   ├── labs.service.ts        # Processamento e normalização
│   │   │   │   ├── labs.parser.ts         # Parser LOINC/TUSS → FHIR Observation
│   │   │   │   └── labs.storage.ts        # Gravação segura de PDFs no S3
│   │   │   │
│   │   │   ├── scheduling/
│   │   │   │   ├── scheduling.controller.ts  # Buscar vagas / Agendar
│   │   │   │   ├── scheduling.service.ts     # Lógica de agendamento
│   │   │   │   └── scheduling.types.ts       # Tipos: SUS/Convênio/Particular
│   │   │   │
│   │   │   ├── patient-portal/
│   │   │   │   ├── portal.controller.ts   # Endpoints do app do cidadão
│   │   │   │   ├── portal.service.ts      # Timeline de saúde, exames, auditoria
│   │   │   │   └── portal.notifications.ts # Push notifications
│   │   │   │
│   │   │   └── audit/
│   │   │       ├── audit.controller.ts    # Consulta de AuditEvents pelo paciente
│   │   │       ├── audit.service.ts       # Gravação imutável de logs
│   │   │       └── audit.interceptor.ts   # Interceptor global (todas as requisições)
│   │   │
│   │   ├── middlewares/
│   │   │   ├── consent-enforcement.ts     # Middleware: filtra dados conforme consentimento
│   │   │   ├── audit-logger.ts            # Middleware: grava AuditEvent em cada request
│   │   │   ├── rate-limiter.ts            # Rate limiting por API key / IP
│   │   │   └── error-handler.ts           # Handler global de erros
│   │   │
│   │   └── server.ts                      # Entrypoint da aplicação
│   │
│   ├── prisma/
│   │   └── schema.prisma                  # Schema do banco (Patient, Consent, Appointment, etc.)
│   │
│   ├── tests/
│   │   ├── consent.test.ts                # Testes: bloqueio de dados não autorizados
│   │   ├── labs-upload.test.ts            # Testes: upload de exame pelo lab
│   │   ├── scheduling.test.ts            # Testes: agendamento
│   │   └── audit.test.ts                 # Testes: trilha de auditoria
│   │
│   ├── package.json
│   ├── tsconfig.json
│   └── Dockerfile
│
├── frontend-patient/                      # App do Cidadão (Next.js / React)
│   ├── src/
│   │   ├── app/                           # App Router (Next.js 15)
│   │   │   ├── page.tsx                   # Home / Dashboard
│   │   │   ├── minha-saude/
│   │   │   │   └── page.tsx               # Timeline de saúde + exames
│   │   │   ├── consentimentos/
│   │   │   │   └── page.tsx               # Gestão de consentimentos LGPD
│   │   │   ├── agendamentos/
│   │   │   │   └── page.tsx               # Agendar consulta / exame
│   │   │   ├── auditoria/
│   │   │   │   └── page.tsx               # "Quem viu meus dados?"
│   │   │   └── layout.tsx                 # Layout com navegação
│   │   │
│   │   ├── components/
│   │   │   ├── ConsentCard.tsx            # Card de consentimento (toggle por categoria)
│   │   │   ├── ExamTimeline.tsx           # Timeline cronológica de exames
│   │   │   ├── AppointmentPicker.tsx      # Seletor de horário/local
│   │   │   ├── AuditLog.tsx              # Lista de acessos (quem viu meus dados)
│   │   │   └── ExamViewer.tsx             # Visualizador de laudo (PDF + dados estruturados)
│   │   │
│   │   └── services/
│   │       ├── api.ts                     # Cliente HTTP com interceptor de auth
│   │       ├── fhir-client.ts             # SMART on FHIR client
│   │       └── auth.ts                    # Fluxo de autenticação Gov.br
│   │
│   ├── package.json
│   └── next.config.ts
│
├── docs/
│   ├── LGPD_CONFORMIDADE.md               # Documentação de conformidade LGPD
│   ├── RNDS_INTEGRACAO.md                 # Guia de integração com RNDS/Datasus
│   ├── API_LABORATORIOS.md                # Documentação da API para Laboratórios
│   └── GLOSSARIO_TERMINOLOGIAS.md         # LOINC, TUSS, SIGTAP, CID-10, CNES, CBO
│
└── docker-compose.yml                     # PostgreSQL, Keycloak, MinIO, Redis
```

---

## 13. Segurança & Criptografia

### Camadas de Proteção

```
┌────────────────────────────────────────────────────────────┐
│ CAMADA 1 — TRANSPORTE (Em Trânsito)                        │
│ • TLS 1.3 em todas as conexões                             │
│ • mTLS obrigatório para integrações institucionais         │
│   (Laboratórios, Hospitais, Postos)                        │
│ • Certificate Pinning no app mobile                        │
└────────────────────────────────────────────────────────────┘
┌────────────────────────────────────────────────────────────┐
│ CAMADA 2 — AUTENTICAÇÃO & AUTORIZAÇÃO                      │
│ • OAuth 2.1 + PKCE (sem client secret no frontend)         │
│ • SMART on FHIR v2 (escopos granulares por recurso)        │
│ • Autenticação Gov.br nível Prata/Ouro + MFA               │
│ • RBAC (Role) + ABAC (Attribute) via OPA                   │
└────────────────────────────────────────────────────────────┘
┌────────────────────────────────────────────────────────────┐
│ CAMADA 3 — CONSENTIMENTO (LGPD Art. 11)                    │
│ • Consent Enforcement Middleware (PEP)                     │
│ • Policy Decision Point (PDP) com OPA Rego                 │
│ • Filtragem de campos sensíveis em tempo real              │
│ • Mascaramento / pseudonimização quando necessário         │
└────────────────────────────────────────────────────────────┘
┌────────────────────────────────────────────────────────────┐
│ CAMADA 4 — DADOS (Em Repouso)                              │
│ • PostgreSQL TDE (Transparent Data Encryption)             │
│ • JSONB criptografado por campo sensível (AES-256-GCM)     │
│ • S3 com SSE-KMS (Server-Side Encryption)                  │
│ • Chaves rotacionadas automaticamente (KMS)                │
└────────────────────────────────────────────────────────────┘
┌────────────────────────────────────────────────────────────┐
│ CAMADA 5 — AUDITORIA (Imutável)                            │
│ • AuditEvent FHIR para cada operação                       │
│ • Armazenamento WORM (Write-Once, Read-Many)               │
│ • Retenção mínima de 5 anos (LGPD + CFM)                   │
│ • Alerta automático para acessos suspeitos                 │
└────────────────────────────────────────────────────────────┘
```

---

## 14. Roadmap de Implementação

### Fase 1 — Fundação (Semanas 1-4)

- [x] Documento de Arquitetura (este documento)
- [ ] Setup do projeto (monorepo, TypeScript, Docker Compose)
- [ ] Modelos FHIR R4 tipados (Patient, Consent, DiagnosticReport, Appointment, AuditEvent)
- [ ] Banco de dados PostgreSQL com schema Prisma
- [ ] Servidor API básico (Fastify + rotas FHIR)
- [ ] Autenticação com Keycloak (JWT / OIDC)

### Fase 2 — Motor de Consentimento LGPD (Semanas 5-8)

- [ ] Consent Engine (PEP/PDP) com filtragem granular
- [ ] Middleware de enforcement (intercepta toda requisição)
- [ ] API de gestão de consentimento pelo paciente (CRUD)
- [ ] Auditoria automática (AuditEvent em cada acesso)
- [ ] Testes de cenários LGPD (empregador bloqueado, médico autorizado, etc.)

### Fase 3 — Labs & Agendamento (Semanas 9-12)

- [ ] API de ingestão de exames laboratoriais (upload PDF + FHIR)
- [ ] Notificações push (novo exame disponível)
- [ ] API de agendamento unificado (Slot/Appointment)
- [ ] Integração com terminologias (LOINC, TUSS, SIGTAP, CID-10)

### Fase 4 — Frontend do Cidadão (Semanas 13-16)

- [ ] Dashboard "Minha Saúde" (timeline de exames e consultas)
- [ ] Tela de Gestão de Consentimentos (autorizar/revogar por entidade e categoria)
- [ ] Módulo de Agendamento (buscar vagas, confirmar, QR code check-in)
- [ ] Tela "Quem viu meus dados?" (auditoria de acessos)
- [ ] Visualizador de exames (PDF + dados estruturados)

### Fase 5 — Integrações & Hardening (Semanas 17-20)

- [ ] Portal do Empregador (acesso restrito a ASO)
- [ ] Portal Clínico (médicos / UBS / hospitais)
- [ ] Integração RNDS / Datasus (perfis BR Core)
- [ ] Autenticação Gov.br (OIDC federation)
- [ ] Penetration testing & hardening de segurança
- [ ] Documentação de conformidade LGPD (RIPD — Relatório de Impacto)

---

## 15. Glossário

| Termo | Significado |
|---|---|
| **FHIR** | Fast Healthcare Interoperability Resources — padrão HL7 para troca de dados de saúde |
| **RNDS** | Rede Nacional de Dados em Saúde — plataforma nacional do Ministério da Saúde |
| **LGPD** | Lei Geral de Proteção de Dados (Lei 13.709/2018) |
| **SMART on FHIR** | Padrão de autorização para apps de saúde sobre servidores FHIR |
| **LOINC** | Logical Observation Identifiers Names and Codes — vocabulário internacional para exames |
| **TUSS** | Terminologia Unificada da Saúde Suplementar (ANS) |
| **SIGTAP** | Sistema de Gerenciamento da Tabela de Procedimentos do SUS |
| **CID-10/11** | Classificação Internacional de Doenças |
| **CNES** | Cadastro Nacional de Estabelecimentos de Saúde |
| **CBO** | Classificação Brasileira de Ocupações |
| **CNS** | Cartão Nacional de Saúde (número do SUS do cidadão) |
| **CPF** | Cadastro de Pessoa Física |
| **ASO** | Atestado de Saúde Ocupacional |
| **PEP** | Policy Enforcement Point — ponto que aplica a decisão de política de acesso |
| **PDP** | Policy Decision Point — ponto que decide se o acesso é permitido |
| **ABAC** | Attribute-Based Access Control — controle de acesso baseado em atributos |
| **mTLS** | Mutual TLS — autenticação mútua via certificados |
| **ICP-Brasil** | Infraestrutura de Chaves Públicas Brasileira (assinatura digital) |
| **WORM** | Write-Once, Read-Many — armazenamento imutável |
| **RIPD** | Relatório de Impacto à Proteção de Dados Pessoais (LGPD Art. 38) |

---

> **Próximo passo:** Após aprovação deste plano, iniciaremos a implementação da **Fase 1 — Fundação** com setup do projeto, modelos FHIR tipados e servidor API.
