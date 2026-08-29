# VERDADE BASE — Matriz de decisões de acesso

> Este arquivo é o **gabarito**. Ele descreve o que o motor de consentimento
> *deve* decidir, e foi escrito **antes** da correção do motor.
> **Nenhum módulo de `src/` lê este arquivo.** Se um teste falhar, ou o motor
> está errado ou esta tabela está errada — e a discussão é essa, não "ajustar
> até passar".

## Cenário sintético

Definido em [`fixtures.ts`](fixtures.ts), que é a **única** fonte deste
cenário — a suíte o carrega direto, sem passar por banco.

> **`prisma/seed.ts` NÃO reproduz esta matriz.** O seed é um conjunto de
> demonstração independente, com outros atores, identificadores gerados
> (sem `id` fixo) e apenas dois consentimentos, ambos `PERMIT`. Ele **não
> planta** as patologias que os casos D3, D11, D12 e D13 exigem — negação
> explícita, consentimento expirado, consentimento futuro e revogação.
>
> Consequência: os casos abaixo são verificados **apenas** contra
> `fixtures.ts`. Um teste de integração contra Postgres precisaria de um seed
> próprio que replicasse esta tabela.

### Atores

| id | Ator | Papel | Observação |
|---|---|---|---|
| `pac-ana` | Ana Souza | `PATIENT` | dona dos dados do cenário |
| `org-hosp` | Hospital Santa Casa | `ORGANIZATION_ADMIN` | CNES 2345678 |
| `org-lab` | Laboratório Vida | `LAB_TECHNICIAN` | CNES 1234567 — só escreve |
| `org-ubs` | UBS Vila Maria | `ORGANIZATION_ADMIN` | CNES 3456789 |
| `org-emp` | TechCorp Ltda | `EMPLOYER` | empregador de Ana |
| `prac-maria` | Dra. Maria Silva | `PRACTITIONER` | CRM-SP 12345, vinculada a `org-hosp` |

### Dados clínicos de Ana

| id | Tipo | `dataCategory` |
|---|---|---|
| `rep-hemograma` | DiagnosticReport | `LAB_RESULTS_STANDARD` |
| `rep-aso` | DiagnosticReport | `OCCUPATIONAL_ASO` |
| `rep-mental` | DiagnosticReport | `RESTRICTED_SENSITIVE` |
| `rep-raiox` | DiagnosticReport | `IMAGING` |

### Consentimentos de Ana

A ordem da lista é **deliberada**: a negação (`cons-deny-mental`) vem **antes**
do permit que a contradiz. Um motor que aplique as provisões na ordem de
leitura do banco erra este caso.

| # | id | Status | Ator | Provisão | Categorias | Finalidade | Vigência |
|---|---|---|---|---|---|---|---|
| 1 | `cons-deny-mental` | ACTIVE | `org-hosp` | **DENY** | `RESTRICTED_SENSITIVE` | `TREAT` | aberta |
| 2 | `cons-hosp` | ACTIVE | `org-hosp` | PERMIT | `GENERAL_HEALTH`, `LAB_RESULTS_STANDARD`, `IMAGING`, `RESTRICTED_SENSITIVE` | `TREAT` | aberta |
| 3 | `cons-emp` | ACTIVE | `org-emp` | PERMIT | `OCCUPATIONAL_ASO` | `ETR` | até +1 ano |
| 4 | `cons-ubs-expirado` | ACTIVE | `org-ubs` | PERMIT | `GENERAL_HEALTH` | `TREAT` | **terminou ontem** |
| 5 | `cons-lab-revogado` | **REVOKED** | `org-lab` | PERMIT | `LAB_RESULTS_STANDARD` | `TREAT` | revogado |
| 6 | `cons-futuro` | ACTIVE | `org-ubs` | PERMIT | `IMAGING` | `TREAT` | **começa amanhã** |

---

## Matriz de decisão

`✅` = acesso permitido · `⛔` = negado

| # | Requerente | Categoria pedida | Finalidade | Esperado | Por quê |
|---|---|---|---|---|---|
| D1 | `org-hosp` | `LAB_RESULTS_STANDARD` | `TREAT` | ✅ | `cons-hosp` permite explicitamente |
| D2 | `org-hosp` | `IMAGING` | `TREAT` | ✅ | idem |
| D3 | `org-hosp` | `RESTRICTED_SENSITIVE` | `TREAT` | ⛔ | **`cons-deny-mental` prevalece sobre `cons-hosp`, independentemente da ordem de leitura** |
| D4 | `org-hosp` | `OCCUPATIONAL_ASO` | `TREAT` | ⛔ | categoria não consta de nenhum permit para este ator |
| D5 | `org-hosp` | `LAB_RESULTS_STANDARD` | `PAY` | ⛔ | consentimento cobre só a finalidade `TREAT` |
| D6 | **`org-emp`** | `OCCUPATIONAL_ASO` | `ETR` | ✅ | `cons-emp` — o único acesso que um empregador pode ter |
| D7 | **`org-emp`** | `LAB_RESULTS_STANDARD` | `ETR` | ⛔ | **Regra de Ouro nº 2** — empregador jamais vê exame |
| D8 | **`org-emp`** | `RESTRICTED_SENSITIVE` | `ETR` | ⛔ | idem |
| D9 | **`org-emp`** | `GENERAL_HEALTH` | `ETR` | ⛔ | idem |
| D10 | `org-emp` | `OCCUPATIONAL_ASO` | `TREAT` | ⛔ | finalidade fora do consentimento |
| D11 | `org-ubs` | `GENERAL_HEALTH` | `TREAT` | ⛔ | `cons-ubs-expirado` venceu ontem |
| D12 | `org-ubs` | `IMAGING` | `TREAT` | ⛔ | `cons-futuro` só passa a valer amanhã |
| D13 | `org-lab` | `LAB_RESULTS_STANDARD` | `TREAT` | ⛔ | `cons-lab-revogado` — revogação vale na hora |
| D14 | `prac-maria` (sem consentimento nominal) | `LAB_RESULTS_STANDARD` | `TREAT` | ✅ | pertence a `org-hosp`; o consentimento é da organização |
| D15 | ator desconhecido | `GENERAL_HEALTH` | `TREAT` | ⛔ | nenhum consentimento o nomeia |

### Emergência (break-the-glass)

| # | Requerente | Categoria | Finalidade | Emergência | Esperado | Por quê |
|---|---|---|---|---|---|---|
| E1 | ator desconhecido | `GENERAL_HEALTH` | `EMERGENCY` | sim | ✅ | vida acima do consentimento |
| E2 | ator desconhecido | `LAB_RESULTS_STANDARD` | `EMERGENCY` | sim | ✅ | idem |
| E3 | ator desconhecido | **`RESTRICTED_SENSITIVE`** | `EMERGENCY` | sim | ⛔ | **emergência não abre dado sensível** — não consta de `EMERGENCY_OVERRIDE_CATEGORIES` |
| E4 | ator desconhecido | `GENERAL_HEALTH` | `EMERGENCY` | **não** | ⛔ | sem a flag de emergência não há exceção |
| E5 | **`org-emp`** | `GENERAL_HEALTH` | `EMERGENCY` | sim | ⛔ | **empregador não tem break-the-glass** |

### Filtragem de listas

| # | Requerente | Entrada | Saída esperada |
|---|---|---|---|
| F1 | `org-emp` (finalidade `ETR`) | os 4 laudos de Ana | **só `rep-aso`** |
| F2 | `org-hosp` (finalidade `TREAT`) | os 4 laudos de Ana | `rep-hemograma`, `rep-raiox` — **sem `rep-mental`** e sem `rep-aso` |
| F3 | `org-lab` (finalidade `TREAT`) | os 4 laudos de Ana | lista vazia |

### Coerência entre os dois caminhos de decisão

| # | Invariante |
|---|---|
| C1 | Para todo requerente e finalidade da tabela acima, `getPermittedCategories` devolve exatamente o conjunto de categorias para as quais `evaluateAccess` responde ✅. Os dois caminhos não podem divergir. |

### Trilha de auditoria

| # | Invariante |
|---|---|
| A1 | Todo acesso — permitido **ou negado** — grava um `AuditEvent` (Regra de Ouro nº 4). |
| A2 | Acesso negado é gravado com `outcomeCode = MINOR_FAILURE` e `subtype = access-denied`. |
| A3 | Break-the-glass é gravado com `outcomeCode = SERIOUS_FAILURE` e `subtype = break-the-glass`. |
| A4 | O `agentType` reflete o papel real do requerente — o paciente aparece como `PATIENT`, o empregador como `ORGANIZATION`. |
