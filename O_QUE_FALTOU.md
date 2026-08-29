# Estado real do projeto

> **Plataforma:** Saúde Conectada — prontuário unificado FHIR R4 · LGPD
> **Atualizado em:** 29/08/2026
>
> Este documento diz o que **existe e foi verificado**, o que existe **com
> ressalva**, e o que **não existe**. Onde ele e o [README](README.md)
> divergirem, o README é a fonte — os limites lá são mais detalhados.

---

## 1. O que existe e está coberto por teste

**133 testes automatizados** (116 no backend, 17 no frontend), `tsc` limpo nos
dois pacotes.

### Motor de consentimento LGPD

A decisão de acesso é tomada sobre a **categoria LGPD do dado**
(`dataCategory`), não sobre o tipo de recurso FHIR. A matriz de decisões
esperadas está em [`backend/tests/VERDADE_BASE.md`](backend/tests/VERDADE_BASE.md)
e nenhum módulo de `src/` a lê.

| Garantia | Verificação |
|---|---|
| Empregador vê só o ASO, mesmo com consentimento amplo | D6–D10, F1, teste de regressão dedicado |
| Negação explícita prevalece sobre permissão | D3, mais o teste que roda as duas ordens de leitura |
| Consentimento revogado, expirado ou futuro não autoriza | D11, D12, D13 |
| Emergência não abre dado sensível nem vale para empregador | E3, E5 |
| Consentimento por papel não é curinga e não concede dado sensível | teste dedicado |
| Nenhuma rota clínica responde sem token | 24 rotas × 401 |
| `?patientId=` não devolve dado de terceiro | 6 tentativas |
| Token forjado é recusado | assinatura verificada por `@fastify/jwt` |

### Portais

- **App do Cidadão** — Minha Saúde, Meus Consentimentos, Agendamentos,
  Quem viu meus dados, visualizador de exame.
- **Portal Clínico** — busca por CPF/CNS, laudos filtrados por consentimento,
  break-the-glass **com justificativa obrigatória** (mínimo 10 caracteres,
  gravada no `AuditEvent`).
- **Portal do Empregador** — ASO, mais duas demonstrações que dizem cada uma o
  que de fato é: filtragem pelo motor (pede todos os laudos pela API FHIR e
  recebe só o ASO) e bloqueio por papel (403 da matriz de permissões, que **não**
  gera evento na trilha do paciente porque a requisição não nomeia paciente).
- **Portal do Laboratório** — envio de laudo com seleção explícita da categoria
  LGPD.

A navegação é filtrada por papel: cada seção declara quem pode usá-la, e o
token decide o que aparece.

### Duas superfícies de API

`/api/v1/...` para os portais e `/fhir/...` para integradores, ambas passando
pelo **mesmo** `ConsentEngine`. A superfície FHIR tem `CapabilityStatement`,
`OperationOutcome` e paginação (`_count`/`_offset` com `Bundle.link`).

---

## 2. O que existe com ressalva

| Item | Ressalva |
|---|---|
| **Seed** | É demonstração, não gabarito. Dois consentimentos, ambos `PERMIT` — não planta negação, revogação nem expiração, então não reproduz o cenário da VERDADE_BASE. Os CPFs e CNS **não passam no dígito verificador** e só entram porque o seed grava direto pelo Prisma, contornando os validadores da API. |
| **Migrations** | Geradas offline (`prisma migrate diff`) e **nunca aplicadas a um Postgres real** — não há Docker nem banco nesta máquina. O schema valida. |
| **Testes** | Exercitam o motor com duplo de banco em memória e as rotas via `fastify.inject()`. **Não há teste de integração ponta a ponta contra Postgres.** |
| **Autenticação** | `POST /auth/dev-token` emite token a partir de um cadastro semeado, **sem senha**, e é desregistrado quando `NODE_ENV=production`. O Keycloak sobe com realm importado, mas o backend ainda assina e verifica com `JWT_SECRET` próprio (HS256) — não valida contra o JWKS dele. |
| **Terminologias** | LOINC, TUSS e o mapa LOINC→categoria LGPD são dicionários com poucos códigos. Sem servidor de terminologia e sem validação contra ValueSet. |
| **Classificação do dado** | Depende de a origem declarar `data_category` corretamente. Quando omitida, cai num mapa de oito códigos LOINC com `LAB_RESULTS_STANDARD` como padrão — um exame sensível enviado sem o campo fica visível a quem tem consentimento de exame comum. |

---

## 3. O que NÃO existe

Nada abaixo está "quase pronto". São ausências de **código**, não pendências
burocráticas.

### Segurança

- **mTLS institucional** — laboratórios e hospitais usam o mesmo Bearer token
  de todo mundo.
- **Assinatura ICP-Brasil (PAdES)** — o laudo em PDF é armazenado com hash
  SHA-256 e nada mais; nenhuma assinatura é gerada ou verificada.
- **OPA / Rego** — o PDP é TypeScript auditável, não o motor de políticas
  externo do plano.
- **Escopos SMART on FHIR** — `validateSmartOnFhirScopes` existe e nenhuma rota
  a consulta; a autorização é por papel e consentimento.
- **Gov.br OIDC** — nenhum fluxo de federação implementado.
- **Certificate pinning, WAF.**

### Dados

- **Criptografia de campo** — o banco guarda em claro. Só o object storage tem
  cifragem em repouso (SSE-S3, não SSE-KMS com rotação).
- **Auditoria WORM** — `AuditEvent` é tabela comum: quem tem escrita no banco
  pode alterá-la. O plano pede imutabilidade com retenção de 5 anos.
- **Integração RNDS/Datasus** — os `NamingSystem` da RNDS aparecem nos
  identificadores; não há envio nem recebimento, e nenhum leiaute foi
  homologado.
- **Recursos FHIR ausentes do schema** — `ImagingStudy`, `MedicationRequest`,
  `Immunization`, `Condition`, `AllergyIntolerance`, `Encounter`.

### Funcionalidades

- **Push real** — as notificações ficam no banco e aparecem no app. Sem
  APNs/FCM, sem e-mail, sem SMS. O Redis do compose não é usado por nada.
- **Escrita pela superfície FHIR** — `/fhir/` é somente leitura (`read` e
  `search-type`); sem `create`, `update`, `_include` ou `_history`.
- **Direito à eliminação e portabilidade** (LGPD Art. 18) — sem rota.
- **Política de retenção e descarte** — nada é expurgado.
- **RIPD** (Art. 38) e **encarregado/DPO** — não redigido, não designado.

---

## 4. Como executar

```bash
docker compose up -d --build     # Postgres, Keycloak, MinIO, Redis, backend
```

Sem Docker:

```bash
cd backend
cp .env.example .env             # preencha JWT_SECRET e S3_SECRET_KEY
npm install && npx prisma migrate deploy && npm run db:seed && npm run dev
```

```bash
cd frontend-patient && npm install && npm run dev    # http://localhost:5175
```

Entre com um dos atores do seed — o papel vem do cadastro e define quais
seções aparecem:

| Identificador | Ator | Seções |
|---|---|---|
| `12345678900` | João da Silva (paciente) | app do cidadão |
| `11122233344` | Dra. Ana Paula | Portal Clínico |
| `2077523` | Lab Fleury | envio de laudos |
| `9999999` | TechCorp | Portal do Empregador |
