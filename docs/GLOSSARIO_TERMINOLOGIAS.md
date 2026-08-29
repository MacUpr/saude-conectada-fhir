# 📖 Glossário de Terminologias em Saúde & Padrões Brasileiros

Este documento consolida as principais terminologias semânticas, sistemas de codificação e vocabulários controlados utilizados na plataforma de saúde interoperável.

---

## 1. Vocabulários Clínicos e Terminológicos

| Sistema | Sigla / Nome | Responsável | Finalidade no Sistema |
|---|---|---|---|
| **LOINC** | Logical Observation Identifiers Names and Codes | Regenstrief Institute (EUA) / Global | Identificação universal de analitos laboratoriais e parâmetros de sinais vitais (ex: `718-7` = Hemoglobina). |
| **TUSS** | Terminologia Unificada da Saúde Suplementar | ANS (Agência Nacional de Saúde Suplementar) | Codificação de procedimentos médicos, consultas e exames na saúde privada/convênios. |
| **SIGTAP** | Sistema de Gerenciamento da Tabela de Procedimentos | Datasus / Ministério da Saúde | Tabela unificada de procedimentos, medicamentos e OPM do SUS. |
| **CID-10 / CID-11** | Classificação Estatística Internacional de Doenças | Organização Mundial da Saúde (OMS) | Codificação diagnóstica padronizada de condições de saúde e causas de morbidade. |
| **CIAP-2** | Classificação Internacional de Atenção Primária | WONCA / Ministério da Saúde | Codificação orientada a episódios de cuidado na Atenção Primária (Postos de Saúde / UBS). |
| **CBHPM** | Classificação Brasileira Hierarquizada de Procedimentos Médicos | AMB (Associação Médica Brasileira) | Referência para remuneração e procedimentos médicos hospitalares. |

---

## 2. Identificadores Nacionais Brasileiros

| Identificador | Significado | Formato / Validação | Papel na Plataforma |
|---|---|---|---|
| **CPF** | Cadastro de Pessoas Físicas | 11 dígitos com 2 dígitos verificadores (Módulo 11) | Chave primária de identificação unificada do cidadão brasileiro. |
| **CNS** | Cartão Nacional de Saúde | 15 dígitos (iniciados com 1, 2, 7, 8 ou 9) | Número único do usuário no ecossistema do Sistema Único de Saúde (SUS). |
| **CNES** | Cadastro Nacional de Estabelecimentos de Saúde | 7 dígitos numéricos | Identifica hospitais, clínicas, UBS, postos de coleta e laboratórios. |
| **CRM / COREN / CRF** | Registros nos Conselhos de Classe Profissional | Número + Sigla do Estado (ex: `CRM-SP 123456`) | Identifica e valida o profissional de saúde responsável pelo ato clínico. |
| **CBO** | Classificação Brasileira de Ocupações | 6 dígitos (ex: `2251-25` = Médico Clínico) | Identifica a ocupação e especialidade no contexto do SUS e saúde suplementar. |

---

## 3. Principais Códigos LOINC Utilizados

| Código LOINC | Analito / Exame | Categoria | Unidade Comum |
|---|---|---|---|
| `58410-2` | Painel de Hemograma Completo | Hematologia | Painel |
| `718-7` | Hemoglobina [Massa/Volume] em Sangue | Hematologia | g/dL |
| `6690-2` | Leucócitos [Contagem/Volume] em Sangue | Hematologia | /mm³ |
| `777-3` | Plaquetas [Contagem/Volume] em Sangue | Hematologia | /mm³ |
| `2345-7` | Glicose [Massa/Volume] em Soro/Plasma | Bioquímica | mg/dL |
| `2093-3` | Colesterol Total [Massa/Volume] | Bioquímica | mg/dL |
| `2085-9` | Colesterol HDL [Massa/Volume] | Bioquímica | mg/dL |
| `13457-7` | Colesterol LDL [Massa/Volume] | Bioquímica | mg/dL |
| `2571-8` | Triglicerídeos [Massa/Volume] | Bioquímica | mg/dL |
| `3094-0` | Ureia [Massa/Volume] em Soro/Plasma | Renal | mg/dL |
| `2160-0` | Creatinina [Massa/Volume] em Soro/Plasma | Renal | mg/dL |
| `14959-1` | TSH (Hormônio Tireoestimulante) | Endocrinologia | µUI/mL |
| `883-9` | Tipagem Sanguínea ABO + Fator Rh | Imunoematologia | Texto (ex: O Positivo) |

---

## 4. Recursos FHIR R4 e seus NamingSystems Oficiais no Brasil

| Recurso FHIR | Elemento | URI do NamingSystem Oficial (Datasus/RNDS) |
|---|---|---|
| `Patient` | CPF | `http://rnds.saude.gov.br/fhir/r4/NamingSystem/cpf` |
| `Patient` | CNS | `http://rnds.saude.gov.br/fhir/r4/NamingSystem/cns` |
| `Organization` | CNES | `http://rnds.saude.gov.br/fhir/r4/NamingSystem/cnes` |
| `Organization` | CNPJ | `http://rnds.saude.gov.br/fhir/r4/NamingSystem/cnpj` |
| `Practitioner` | CRM | `http://rnds.saude.gov.br/fhir/r4/NamingSystem/crm` |
| `Observation` | LOINC | `http://loinc.org` |
| `Observation` | TUSS | `http://www.ans.gov.br/padroes/tuss/tuss-procedimentos` |
| `Condition` | CID-10 | `http://id.who.int/icd10` |
