# 🧪 API de Integração para Laboratórios (LIS / Análises Clínicas)

> **Padrão:** RESTful JSON + HL7 FHIR R4  
> **Finalidade:** Eliminar a entrega de laudos em papel através de upload digital direto no prontuário do paciente  
> **Autenticação:** API Key (Bearer Token) / mTLS Institucional

---

## 1. Visão Geral da Integração

Laboratórios de análises clínicas e centros de diagnóstico por imagem utilizam este endpoint para fazer o upload automático de laudos assim que o exame for assinado pelo bioquímico ou patologista.

Ao receber o exame, a plataforma:
1. Valida o paciente via **CPF** (ou CNS).
2. Valida o laboratório via **CNES**.
3. Armazena o **PDF assinado digitalmente** em repositório criptografado (S3 AES-256).
4. Converte os resultados estruturados em recursos **`DiagnosticReport`** e **`Observation`** FHIR R4.
5. Emite **notificação push instantânea** no aplicativo do cidadão.

---

## 2. Autenticação

Todas as chamadas à API devem conter o header de autorização:

```http
Authorization: Bearer <SEU_TOKEN_LABORATORIO>
Content-Type: application/json
```

---

## 3. Especificação do Endpoint

### `POST /api/v1/labs/results`

#### Parâmetros do Payload (JSON):

| Campo | Tipo | Obrigatório | Descrição |
|---|---|---|---|
| `patient_cpf` | string | **Sim** | CPF do paciente (com ou sem pontuação) |
| `lab_cnes` | string | **Sim** | Código CNES de 7 dígitos do laboratório |
| `exam_type` | string | **Sim** | Identificador do exame (ex: `hemograma_completo`, `glicemia`) |
| `loinc_code` | string | **Sim** | Código internacional LOINC do painel |
| `performed_date` | string (ISO-8601) | **Sim** | Data e hora da coleta/realização |
| `practitioner_crm` | string | **Sim** | Registro do responsável técnico (ex: `CRF-SP 12345` ou `CRM-SP 98765`) |
| `pdf_file` | string (Base64) | **Sim** | Arquivo PDF do laudo original assinado digitalmente |
| `results` | array | **Sim** | Lista de observações/analitos quantitativos e qualitativos |
| `results[].component` | string | **Sim** | Nome do analito (ex: `Hemoglobina`, `Glicose de Jejum`) |
| `results[].loinc` | string | **Sim** | Código LOINC individual do analito |
| `results[].value` | number \| string | **Sim** | Valor numérico ou texto do resultado |
| `results[].unit` | string | **Sim** | Unidade de medida (ex: `g/dL`, `mg/dL`, `milhões/mm³`) |
| `results[].reference_range` | string | Não | Faixa de referência esperada (ex: `12.0 - 17.5`, `< 99`) |

---

## 4. Exemplo Completo de Requisição (cURL)

```bash
curl -X POST https://api.saudeconectada.gov.br/api/v1/labs/results \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6..." \
  -H "Content-Type: application/json" \
  -d '{
    "patient_cpf": "123.456.789-00",
    "lab_cnes": "1234567",
    "exam_type": "hemograma_completo",
    "loinc_code": "58410-2",
    "performed_date": "2026-08-29T08:30:00-03:00",
    "practitioner_crm": "CRF-SP 45678",
    "pdf_file": "JVBERi0xLjQKJcOkw7zDtsOfCjIgMCBvYmoKPDwvTGVuZ3RoIDMgMCBSL0ZpbHRlci9GbGF0ZURlY29kZT4+CnN0cmVhbQp4nG2Q...",
    "results": [
      {
        "component": "Hemoglobina",
        "loinc": "718-7",
        "value": 14.5,
        "unit": "g/dL",
        "reference_range": "12.0-17.5"
      },
      {
        "component": "Leucócitos Totais",
        "loinc": "6690-2",
        "value": 6800,
        "unit": "/mm³",
        "reference_range": "4000-11000"
      },
      {
        "component": "Plaquetas",
        "loinc": "777-3",
        "value": 240000,
        "unit": "/mm³",
        "reference_range": "150000-450000"
      }
    ]
  }'
```

---

## 5. Respostas da API

### Sucesso (`HTTP 201 Created`):
```json
{
  "reportId": "d3b07384-d113-4f9e-8c3b-b2c3d4e5f6a7",
  "patientId": "a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d",
  "observationCount": 3,
  "message": "Laudo importado com sucesso. Notificação enviada ao paciente."
}
```

### Paciente Não Encontrado (`HTTP 404 Not Found`):
```json
{
  "statusCode": 404,
  "error": "Not Found",
  "message": "Patient not found. CPF informado não possui cadastro na plataforma."
}
```

### Erro de Validação de Schema (`HTTP 400 Bad Request`):
```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Validation failed: 'loinc_code' is required; 'pdf_file' must be valid base64."
}
```
