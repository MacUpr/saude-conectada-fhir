# 🏥 Plataforma Unificada de Saúde Conectada

Health Information Exchange centrado no paciente, com motor de consentimento
LGPD, superfície HL7 FHIR R4 e trilha de auditoria.

O desenho está em [PLANO_ARQUITETURA.md](PLANO_ARQUITETURA.md). Este arquivo
descreve **o que existe de fato**, como rodar, e — na última seção — o que
ainda não existe.

---

## O que este protótipo demonstra

O diferencial não é a interface: é a garantia ser **verificável**. As Regras de
Ouro do plano (seção 4) estão escritas como matriz de decisão em
[`backend/tests/VERDADE_BASE.md`](backend/tests/VERDADE_BASE.md), e cada linha
dessa matriz é um teste automatizado. Nenhum módulo do motor lê esse arquivo.

O caso central: **um empregador autorizado a ver o ASO não recebe nenhum outro
laudo** — nem sob consentimento amplo, nem sob emergência — e a tentativa
negada aparece na tela "Quem viu meus dados?" do paciente.

```bash
cd backend && npm test
```

---

## Rodando

### Com Docker (tudo de uma vez)

```bash
docker compose up -d --build
```

Sobe Postgres, Keycloak (banco próprio, realm importado), MinIO (bucket criado
automaticamente), Redis e o backend, que aplica as migrations no start.

### Sem Docker

Precisa de um Postgres alcançável em `DATABASE_URL`.

```bash
cd backend
cp .env.example .env      # preencha JWT_SECRET e S3_SECRET_KEY
npm install
npx prisma migrate deploy
npm run db:seed
npm run dev               # http://localhost:3000
```

```bash
cd frontend-patient
npm install
npm run dev               # http://localhost:5175
```

Entre no app com o CPF `12345678900` (João da Silva Santos, do seed).

---

## Verificando as garantias

```bash
cd backend && npm test              # 116 testes: motor, validadores, agenda, rotas
cd frontend-patient && npm test     # 17 testes: telas e contrato de endpoint dos portais
```

Roteiro manual do cenário que define o produto:

O seed gera os ids por UUID, então descubra o do paciente pelo próprio token:

```bash
API=localhost:3000

TOKEN_PAC=$(curl -s $API/api/v1/auth/dev-token -H 'Content-Type: application/json' \
  -d '{"identifier":"12345678900"}' | jq -r .access_token)
PAC=$(curl -s $API/api/v1/auth/me -H "Authorization: Bearer $TOKEN_PAC" | jq -r .patientId)

TOKEN_EMP=$(curl -s $API/api/v1/auth/dev-token -H 'Content-Type: application/json' \
  -d '{"identifier":"9999999"}' | jq -r .access_token)

# 1. empregador pede os laudos → devolve SÓ o ASO
curl -s $API/api/v1/employer/patients/$PAC/aso \
  -H "Authorization: Bearer $TOKEN_EMP" -H 'X-Purpose-Of-Use: ETR'

# 2. o mesmo pela superfície FHIR → mesmo conjunto, mesmo motor
curl -s "$API/fhir/DiagnosticReport?patient=$PAC" \
  -H "Authorization: Bearer $TOKEN_EMP" -H 'X-Purpose-Of-Use: ETR'

# 3. o acesso e a negação aparecem para o paciente
curl -s $API/api/v1/portal/access-history -H "Authorization: Bearer $TOKEN_PAC"
```

Sem token, nada responde:

```bash
curl -si 'localhost:3000/api/v1/labs/reports?patientId=pac-ana' | head -1   # 401
```

---

## Estrutura

```
fhir/
├── backend/              Fastify + Prisma + PostgreSQL
│   ├── prisma/           schema, migrations, seed determinístico
│   ├── src/
│   │   ├── fhir/         conversores para FHIR R4 (perfis BR)
│   │   ├── middlewares/  autenticação, PEP de consentimento, auditoria
│   │   └── modules/      auth, consent, labs, scheduling, portal,
│   │                     audit, patients, employer, fhir-api
│   └── tests/            VERDADE_BASE.md + suíte automatizada
├── frontend-patient/     App do Cidadão (Vite + React + Tailwind)
├── infra/                init do Postgres e realm do Keycloak
└── docs/                 conformidade, integração e terminologias
```

### Duas superfícies de API

| Superfície | Para quem | Formato |
|---|---|---|
| `/api/v1/...` | App do Cidadão e portais | JSON de conveniência |
| `/fhir/...` | Integradores (labs, hospitais, RNDS) | FHIR R4 (`Bundle`, `OperationOutcome`, `CapabilityStatement`, paginação `_count`/`_offset`) |

### Rotas por ator

| Ator | Rota | Gate |
|---|---|---|
| Paciente | `/api/v1/portal/*`, `/api/v1/consents/*` | token do próprio paciente |
| Profissional / estabelecimento | `/api/v1/clinical/patients/:id/reports` | permissão + `ConsentEngine` |
| Empregador | `/api/v1/employer/patients/:id/aso` | permissão + PEP com categoria `OCCUPATIONAL_ASO` |
| Laboratório | `POST /api/v1/labs/results` | permissão de escrita, sem leitura |
| Integrador | `/fhir/:resourceType?patient=` | `ConsentEngine`, filtragem por item |

### Cabeçalhos de contexto clínico

| Cabeçalho | Efeito |
|---|---|
| `X-Purpose-Of-Use` | `TREAT` (padrão), `EMERGENCY`, `ETR`, `PAY`, `RESEARCH` |
| `X-Emergency-Override: true` | break-the-glass |
| `X-Emergency-Reason` | **obrigatório** com o override, mínimo 10 caracteres — vai para o `AuditEvent` |

Emergência sem justificativa devolve **400**: acesso sem consentimento precisa
de um motivo que a auditoria possa cobrar depois.

As duas passam pelo **mesmo** `ConsentEngine`. Nenhum controller tem regra de
acesso própria — se as duas divergissem, uma estaria contornando o
consentimento.

---

## Premissas do modelo

Tudo abaixo é escolha de modelagem que sustenta os números e o comportamento.
Se alguma delas não valer no mundo real, o resultado muda.

1. **A categoria LGPD do dado é declarada pela origem.** O motor decide sobre
   `dataCategory` (`OCCUPATIONAL_ASO`, `RESTRICTED_SENSITIVE`, …), gravado junto
   de cada laudo, observação e documento. Quem envia o dado é quem o classifica.
   Um laboratório que envie um exame de saúde mental sem `data_category` verá o
   registro rotulado como exame comum pelo mapa LOINC de reserva — que é
   **ilustrativo e cobre oito códigos**. A classificação errada na origem
   derruba a garantia inteira; não há verificação semântica do conteúdo.

2. **O consentimento nomeia a organização, não o profissional.** Um médico
   herda o consentimento dado ao hospital em que atua (caso D14 do gabarito).
   Consentimento por profissional individual existe no modelo (`actorType:
   PRACTITIONER`) mas não há tela para criá-lo.

3. **Consentimento por categoria de ator (`actorType: CATEGORY`) casa por
   papel**, não é curinga, e **nunca** concede categoria sensível — só um
   consentimento que nomeie o ator concede dado sensível (LGPD Art. 11 §1º).

4. **Emergência (break-the-glass) abre histórico geral, exames, prescrições,
   vacinas e imagens — nunca dado sensível, e nunca para empregador.** É uma
   escolha de política, não uma exigência legal literal.

5. **Empregador tem teto absoluto.** A restrição a ASO é avaliada *antes* de
   qualquer consentimento e antes da emergência. Mesmo que o paciente autorize
   tudo, o empregador continua vendo só o ASO. Defendido em duas camadas
   (motor + consulta filtrada no serviço).

6. **O empregador é cadastrado como `Organization` com CNES sintético.** O
   schema exige CNES único em toda organização, mas empregador não tem CNES —
   é cadastro de estabelecimento de saúde. O valor no seed é inventado.

7. **A marcação "fora da faixa" no visualizador de exame é calculada no app**,
   a partir da faixa de referência enviada pelo laboratório. Não é
   interpretação clínica e não vem do laudo.

8. **Todos os dados do seed são sintéticos.** CPFs e CNS são válidos no dígito
   verificador e não pertencem a ninguém.

---

## Limites conhecidos

O que o plano de arquitetura descreve e **não está implementado**. Nada abaixo
é "quase pronto".

### Segurança e identidade

- **Não há login Gov.br.** O plano prevê OIDC nível Prata/Ouro com MFA. O que
  existe é `POST /api/v1/auth/dev-token`, que emite token a partir de um
  cadastro semeado, **sem senha**, e é **desabilitado quando
  `NODE_ENV=production`**. O Keycloak sobe no compose com um realm importado,
  mas o backend ainda não valida token contra o JWKS dele — assina e verifica
  com `JWT_SECRET` próprio (HS256).
- **Não há mTLS.** Laboratórios e hospitais deveriam se autenticar por
  certificado institucional. Hoje é o mesmo Bearer token de todo mundo.
- **Não há validação de assinatura ICP-Brasil (PAdES)** nos laudos em PDF. O
  passo 2 do Fluxo 1 armazena o hash SHA-256 do arquivo e nada mais.
- **Não há OPA/Rego.** O PDP é o `ConsentEngine` em TypeScript. Auditável e
  testado, mas não é o motor de políticas externo do plano.
- **Escopos SMART on FHIR não são aplicados.** `validateSmartOnFhirScopes`
  existe e é testável, mas nenhuma rota a consulta — a autorização é por papel
  e consentimento.
- **Sem certificate pinning**, sem WAF, sem rate limiting diferenciado por
  cliente institucional (o limite é global por IP).

### Dados

- **Sem criptografia de campo.** O plano prevê AES-256-GCM por campo sensível e
  TDE no Postgres. Hoje o banco guarda em claro; só o object storage tem
  cifragem em repouso (SSE-S3, não SSE-KMS com rotação).
- **Auditoria não é WORM.** `AuditEvent` é uma tabela comum: quem tem acesso de
  escrita ao banco pode alterá-la. O plano pede armazenamento imutável com
  retenção de 5 anos.
- **Sem integração RNDS/Datasus.** Os perfis BR Core aparecem como
  `NamingSystem` nos identificadores; não há envio nem recebimento.
- **Terminologias são mapas ilustrativos.** LOINC, TUSS e a categoria LGPD são
  dicionários com poucos códigos em `labs.parser.ts`. Não há servidor de
  terminologia nem validação contra ValueSet.
- **Sem `ImagingStudy`/DICOMweb, `MedicationRequest`, `Immunization`,
  `Condition`, `AllergyIntolerance`.** As categorias existem no motor; os
  recursos não existem no schema.

### Funcionalidades

- **Notificação é in-app.** Fica no banco e aparece no app. Não há push
  (APNs/FCM) nem e-mail — o Redis do compose ainda não é usado para nada.
- **Não há Portal Clínico** (médicos / UBS / hospitais). O Portal do Empregador
  existe; o clínico consome a superfície `/fhir/` sem interface própria.
- **A superfície FHIR é somente leitura**, com `read` e `search-type` por
  paciente. Não há `create`, `update`, `_include`, paginação nem `_history`.
- **Cadastro de cidadão pela API é rota administrativa.** Em produção o
  cadastro nasce da federação Gov.br.
- **O token do app fica em `sessionStorage`.** Reduz a janela, não protege
  contra XSS.
- **A busca de paciente por CPF/CNS permite enumeração.** `/api/v1/clinical/patients/lookup`
  confirma que uma pessoa está cadastrada. Está limitada a 20 consultas por
  minuto e **toda busca bem-sucedida entra na trilha do paciente**, mas isso
  mitiga, não impede.
- **O Keycloak sobe com realm importado e não é usado para autenticar.** O
  backend assina e verifica com `JWT_SECRET` próprio (HS256); validar contra o
  JWKS do Keycloak continua pendente.

### Verificação

- **As migrations e o seed não foram executados contra um Postgres real** nesta
  máquina — não havia Docker nem Postgres disponível. A migration inicial foi
  gerada offline (`prisma migrate diff`) e o schema valida, mas a suíte
  automatizada exercita o motor de consentimento com um duplo de banco em
  memória, não o banco de verdade. **Não há ainda teste de integração
  ponta a ponta contra Postgres.**
- **O seed é um conjunto de demonstração, não o gabarito.**
  `prisma/seed.ts` cria dois pacientes, quatro estabelecimentos, três
  profissionais, um hemograma, um ASO, trilha de auditoria e notificações —
  o bastante para navegar o app. Ele **não** reproduz o cenário de
  [`backend/tests/VERDADE_BASE.md`](backend/tests/VERDADE_BASE.md): tem apenas
  dois consentimentos, ambos `PERMIT`, sem negação explícita, sem revogado e
  sem expirado. Os casos D3, D11, D12 e D13 são verificados somente contra
  `backend/tests/fixtures.ts`.
- **Os CPFs e CNS do seed não passam no dígito verificador.** Como o seed grava
  direto pelo Prisma, ele contorna os validadores de `patients.service.ts` —
  que rejeitariam esses mesmos valores se viessem pela API. O dado de
  demonstração é, portanto, inconsistente com a regra que a própria plataforma
  aplica no cadastro.

---

## Documentação

- [Conformidade LGPD](docs/LGPD_CONFORMIDADE.md)
- [Integração RNDS / Datasus](docs/RNDS_INTEGRACAO.md)
- [API para Laboratórios](docs/API_LABORATORIOS.md)
- [Glossário de terminologias](docs/GLOSSARIO_TERMINOLOGIAS.md)
