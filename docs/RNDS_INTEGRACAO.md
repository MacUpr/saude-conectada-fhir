# 🇧🇷 Guia de Integração com a RNDS (Rede Nacional de Dados em Saúde / Datasus)

> **Padrão:** HL7 FHIR R4 (Perfis BR Core / RNDS)  
> **Ministério da Saúde:** Datasus / Conecte SUS  
> **Ambientes:** Homologação (`rnds-ehr-staging.saude.gov.br`) / Produção (`rnds-ehr.saude.gov.br`)

---

## 1. Visão Geral da RNDS

A **Rede Nacional de Dados em Saúde (RNDS)** é a plataforma nacional de interoperabilidade em saúde do Brasil, instituída pela Portaria GM/MS nº 1.434/2020. A nossa plataforma integra-se como um **Sistema de Informação em Saúde (SIS)** homologado.

### Modelos de Informação Suportados

1. **RAC (Registro de Atendimento Clínico):** Consultas na Atenção Primária (UBS) e Especializada.
2. **REL (Resultado de Exame Laboratorial):** Laudos de análises clínicas (Covid-19, Dengue, Hemograma, Bioquímica).
3. **RIA (Registro de Imunobiológico Administrado):** Histórico vacinal integrado ao SI-PNI.
4. **RAD (Registro de Atendimento Domiciliar):** Saúde da Família e SAD.
5. **Sumário de Alta (Internação Hospitalar):** Epicrise e desfecho de internações.

---

## 2. Fluxo de Autenticação & Conectividade Segura

A comunicação com a RNDS exige dupla camada de segurança:

```
┌─────────────────┐           ┌──────────────────┐           ┌─────────────────┐
│ Plataforma FHIR │           │ RNDS Auth Server │           │    RNDS FHIR    │
│ (Nosso Backend) │           │ (e-Saude Auth)   │           │ Endpoint (EHR)  │
└────────┬────────┘           └────────┬─────────┘           └────────┬────────┘
         │                             │                              │
         │ 1. TLS com Certificado      │                              │
         │    ICP-Brasil PJ (mTLS)     │                              │
         │────────────────────────────>│                              │
         │                             │                              │
         │ 2. POST /api/v1/token       │                              │
         │    (OAuth 2.0 Client Cred.) │                              │
         │────────────────────────────>│                              │
         │                             │                              │
         │ 3. Retorna Bearer Token     │                              │
         │<────────────────────────────│                              │
         │                                                            │
         │ 4. POST /api/fhir/r4/Bundle (com Bearer Token + mTLS)      │
         │───────────────────────────────────────────────────────────>│
         │                                                            │
         │ 5. 201 Created (com identificador nacional do registro)    │
         │<───────────────────────────────────────────────────────────│
```

---

## 3. Perfil de Paciente (BR Individuo R4)

Na RNDS, o cidadão brasileiro é identificado primordialmente pelo **CPF** e secundariamente pelo **CNS (Cartão Nacional de Saúde)**:

```json
{
  "resourceType": "Patient",
  "meta": {
    "profile": [
      "http://rnds.saude.gov.br/fhir/r4/StructureDefinition/BRIndividuo-1.0"
    ]
  },
  "identifier": [
    {
      "use": "official",
      "system": "http://rnds.saude.gov.br/fhir/r4/NamingSystem/cpf",
      "value": "12345678900"
    },
    {
      "use": "secondary",
      "system": "http://rnds.saude.gov.br/fhir/r4/NamingSystem/cns",
      "value": "700000000000001"
    }
  ],
  "name": [
    {
      "use": "official",
      "text": "João da Silva Santos"
    }
  ],
  "gender": "male",
  "birthDate": "1990-05-15",
  "address": [
    {
      "use": "home",
      "city": "São Paulo",
      "state": "SP",
      "country": "BR"
    }
  ]
}
```

---

## 4. Envio de Exames Laboratoriais (REL FHIR Bundle)

Para transmitir exames para a RNDS, nossa plataforma empacota um `Bundle` do tipo `document` ou `transaction`:

```json
{
  "resourceType": "Bundle",
  "type": "document",
  "meta": {
    "profile": [
      "http://rnds.saude.gov.br/fhir/r4/StructureDefinition/BRResultadoExameLaboratorial-1.0"
    ]
  },
  "timestamp": "2026-08-29T10:00:00-03:00",
  "entry": [
    {
      "fullUrl": "urn:uuid:composition-01",
      "resource": {
        "resourceType": "Composition",
        "status": "final",
        "type": {
          "coding": [
            {
              "system": "http://www.saude.gov.br/fhir/r4/CodeSystem/BRTipoDocumento",
              "code": "REL",
              "display": "Resultado de Exame Laboratorial"
            }
          ]
        },
        "subject": { "reference": "urn:uuid:patient-01" },
        "author": [{ "reference": "urn:uuid:org-lab-01" }],
        "title": "Laudo Laboratorial de Análises Clínicas",
        "section": [
          {
            "title": "Hemograma Completo",
            "entry": [
              { "reference": "urn:uuid:report-01" }
            ]
          }
        ]
      }
    }
  ]
}
```

---

## 5. Requisitos para Homologação junto ao Datasus

1. **Certificado Digital:** Certificado digital ICP-Brasil e-CNPJ (tipo A1 ou A3) emitido para o CNPJ do estabelecimento.
2. **Cadastro no CNES:** Código CNES ativo e atualizado no portal do Ministério da Saúde.
3. **Credenciamento no Portal de Serviços do Datasus:** Criação do projeto de software e obtenção das chaves `client_id` e `client_secret`.
4. **Bateria de Testes em Staging:** Execução com sucesso do conjunto de testes obrigatórios de envio de RAC e REL.
