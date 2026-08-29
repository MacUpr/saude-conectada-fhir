# 🛡️ Relatório de Conformidade LGPD & Governança de Dados Sensíveis de Saúde

> **Classificação:** Documento Técnico de Conformidade Legal  
> **Legislação Aplicável:** Lei Geral de Proteção de Dados Pessoais (Lei Federal nº 13.709/2018)  
> **Aplicabilidade:** Dados Pessoais Sensíveis de Saúde (Artigo 5º, II e Artigo 11)  
> **Versão:** 1.0 · **Data:** 29/08/2026

---

## 1. Contexto Legal e Escopo

A plataforma trata dados pessoais e **dados pessoais sensíveis** de saúde de cidadãos brasileiros. O tratamento de dados de saúde exige o mais alto grau de governança, confidencialidade e segurança, conforme determinado pelos **Artigos 11 a 13 da LGPD**.

### Categorização de Dados na Plataforma

| Tipo de Dado | Exemplos | Classificação LGPD | Base Legal Principal (Art. 7º e 11) |
|---|---|---|---|
| **Cadastrais / Identificação** | Nome, CPF, CNS, data de nascimento, endereço, telefone | Dados Pessoais Gerais (Art. 7º) | Execução de Políticas Públicas (Art. 7, III) / Consentimento (Art. 7, I) |
| **Clínicos Gerais** | Sinais vitais, alergias, tipo sanguíneo, histórico de consultas | Dados Pessoais Sensíveis (Art. 11) | Tutela da Saúde (Art. 11, II, 'f') / Consentimento (Art. 11, I) |
| **Exames e Diagnósticos** | Hemograma, glicemia, raio-X, biópsias, CID-10/11 | Dados Pessoais Sensíveis (Art. 11) | Consentimento Específico (Art. 11, I) / Tutela da Saúde |
| **Saúde Mental e ISTs** | Psiquiatria, sorologias, oncologia, genômica | Dados Hiper-Sensíveis (Restritos) | **Consentimento Explícito e Destacado Obrigatório** |
| **Saúde Ocupacional** | Atestado de Saúde Ocupacional (ASO), aptidão laboral | Dado Restrito de Emprego | Cumprimento de Obrigação Legal (NR-7 / CLT / Art. 11, II, 'a') |
| **Logs de Acesso** | IP, horário, profissional, CRM, justificativa | Metadados de Auditoria | Obrigação Legal de Segurança e Rastreabilidade |

---

## 2. Princípios de Privacy by Design Implementados

```
┌─────────────────────────────────────────────────────────────────────────────┐
│               PRINCÍPIOS LGPD APLICADOS NA ARQUITETURA FHIR                │
├─────────────────────────────────────────────────────────────────────────────┤
│ 1. FINALIDADE: Cada acesso tem um `purpose` formal (TREAT, ETR, EMERGENCY). │
│ 2. ADEQUAÇÃO: O empregador recebe APENAS ASO; o médico recebe apenas dados  │
│    pertinentes à especialidade autorizada.                                  │
│ 3. NECESSIDADE (MINIMIZAÇÃO): Filtragem em nível de atributo (PEP/PDP).    │
│ 4. LIVRE ACESSO: Cidadão consulta 100% dos seus dados pelo app.             │
│ 5. QUALIDADE DOS DADOS: Padronização semântica HL7 FHIR R4 + LOINC/TUSS.   │
│ 6. TRANSPARÊNCIA: Módulo "Quem Viu Meus Dados?" registra cada leitura.      │
│ 7. SEGURANÇA: Criptografia ponta a ponta (TLS 1.3, AES-256, mTLS, JWT).    │
│ 8. PREVENÇÃO: Detecção de anomalias em acessos emergenciais.                │
│ 9. NÃO DISCRIMINAÇÃO: Bloqueio estrito de acesso a dados clínicos por RH.   │
│ 10. RESPONSABILIZAÇÃO: Trilha imutável de `AuditEvent` WORM (5 anos).       │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Matriz de Consentimento Granular (Artigo 11, § 1º)

O consentimento na plataforma não é um termo genérico em bloco ("Aceito tudo"), mas um **mecanismo granular dinâmico**:

### Dimensões de Controle do Cidadão

1. **Quem pode acessar (Ator):**
   - Estabelecimento de Saúde específico (CNES / CNPJ).
   - Profissional individual (CRM, COREN, etc.).
   - Categoria de atores (ex: "Médicos da Atenção Básica do SUS").
2. **Qual dado pode ser acessado (Categorias de Segurança FHIR):**
   - `GENERAL_HEALTH`: Sinais vitais, alergias, peso, altura.
   - `LAB_RESULTS_STANDARD`: Exames laboratoriais de rotina.
   - `IMAGING`: Laudos e imagens radiológicas.
   - `OCCUPATIONAL_ASO`: Apenas Atestado de Aptidão (Apto / Inapto).
   - `RESTRICTED_SENSITIVE`: Saúde mental, infecções transmissíveis, genômica (exige opt-in separado).
3. **Qual a finalidade de uso (`purpose`):**
   - `TREAT`: Tratamento e assistência à saúde.
   - `ETR`: Exame ocupacional do trabalho (admissional/periódico).
   - `PAY`: Auditoria e faturamento de convênios.
   - `RESEARCH`: Pesquisa científica (dados 100% anonimizados).
4. **Vigência e Revogabilidade:**
   - Validade temporária (ex: 24 horas, 30 dias, 1 ano).
   - **Revogação Instantânea:** O cidadão clica em "Revogar" no app e qualquer tentativa subsequente de acesso é bloqueada no gateway em menos de 100ms.

---

## 4. Política Estrita para Empregadores e Medicina do Trabalho

> ⚠️ **Regra Fundamental de Proteção:** É expressamente vedado pelo CFM e pela LGPD o compartilhamento de diagnósticos, exames complementares e histórico clínico com o departamento de Recursos Humanos de empresas.

### Mecanismos Técnicos de Isolamento:
- O módulo `employer.service.ts` e o middleware `consent-enforcement.ts` possuem um **hard-lock**: requisições autenticadas com a role `EMPLOYER` só conseguem consultar recursos do tipo `DocumentReference` com a tag `type = ASO`.
- Qualquer tentativa de buscar `Observation`, `DiagnosticReport` de sangue ou `Condition` retorna **HTTP 403 Forbidden** e dispara alerta de segurança no log de auditoria.

---

## 5. Protocolo de Emergência (*Break-the-Glass*)

Em situações de risco iminente de morte ou inconsciência do paciente, o médico socorrista pode utilizar o mecanismo de exceção previsto no **Art. 11, II, 'f' da LGPD (Tutela da Saúde)**:

1. O médico clica em **"Acesso Emergencial (Break-the-Glass)"**.
2. É obrigatório informar o CRM, local do atendimento e a justificativa clínica em texto.
3. O sistema libera temporariamente o histórico vital do paciente (alergias, tipo sanguíneo, medicações em uso e últimos exames).
4. **Disparo Imediato de Alerta:**
   - Registro de `AuditEvent` de severidade crítica (`outcomeCode: SERIOUS_FAILURE / EMERGENCY`).
   - Disparo de notificação Push/SMS imediata ao paciente e familiares cadastrados informando o acesso emergencial.
   - Flag de revisão obrigatória pela auditoria médica da instituição.

---

## 6. Trilha de Auditoria Imutável (`AuditEvent`)

Para atender aos direitos do titular (**Art. 18 e Art. 19 da LGPD**) e prestar contas à ANPD (Autoridade Nacional de Proteção de Dados):

- Toda e qualquer operação de **criação, leitura, busca, atualização e exclusão** registra um `AuditEvent` FHIR contendo:
  - `agent.who`: Identificador e nome do profissional solicitante.
  - `agent.organization`: CNES e Razão Social do hospital/posto.
  - `entity.what`: ID e tipo do recurso visualizado (ex: `DiagnosticReport/hemograma-123`).
  - `outcome`: Sucesso ou Falha/Bloqueio por consentimento.
  - `recorded`: Timestamp com precisão de milissegundos e fuso horário de Brasília.
  - `sourceIp`: Endereço IP e User-Agent do dispositivo.
- **Prazo de Guarda:** Mínimo de 5 anos (atendendo conjuntamente à LGPD e às resoluções do Conselho Federal de Medicina sobre prontuários eletrônicos).

---

## 7. Relatório de Impacto à Proteção de Dados (RIPD Resumido)

| Risco Identificado | Severidade | Medida de Mitigação Implementada |
|---|---|---|
| **Vazamento de dados por interceptação de rede** | Alta | TLS 1.3 obrigatório + mTLS nas conexões B2B de laboratórios. |
| **Acesso indevido por profissionais curiosos** | Alta | Rastreamento por `AuditEvent` com exibição direta no app do paciente ("Quem viu meus dados?"). |
| **Uso de dados clínicos por RH/Empregadores** | Crítica | Bloqueio de código em nível de middleware + filtragem de atributos. |
| **Acesso a laudos antigos após revogação** | Média | Verificação de consentimento em tempo de execução (zero-caching de autorização). |
| **Perda de disponibilidade de prontuários** | Alta | Armazenamento distribuído com replicação em PostgreSQL e S3 compatível. |
