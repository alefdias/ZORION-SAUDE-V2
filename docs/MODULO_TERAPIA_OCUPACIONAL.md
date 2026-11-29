# Módulo Terapia Ocupacional — ZORION v2

**Documento:** especificação funcional e técnica
**Versão:** 1.0
**Data:** 29/11/2026
**Status:** implementação inicial — módulo funcional, homologação pendente
**Público-alvo:** dependência química, transtornos mentais e duplo diagnóstico
**Abordagem:** construção do zero, sem reaproveitar código de módulos antigos

---

## 1. Resumo executivo

O ZORION v2 ainda não possui módulo de Terapia Ocupacional. Este documento define
uma edição independente `terapia_ocupacional`, com executável próprio, banco
compartilhado e permissões específicas.

O módulo cobre:

- avaliação ocupacional e funcional;
- escalas e instrumentos;
- plano terapêutico e metas;
- atendimentos individuais, grupos, família e visita domiciliar;
- adaptações ambientais e tecnologia assistiva;
- articulação com a rede;
- alta e continuidade;
- relatórios e indicadores.

A TO **não prescreve medicamentos**, **não fecha diagnóstico psiquiátrico** e
**não movimenta estoque**.

---

## 2. Objetivo

Dar ao terapeuta ocupacional um módulo próprio para:

1. avaliar funcionalidade, autonomia e participação;
2. planejar metas ocupacionais;
3. registrar atendimentos e evolução;
4. acompanhar dependência química e transtornos mentais;
5. articular família, rede e alta;
6. medir resultados funcionais.

---

## 3. Escopo

### 3.1 Dentro do escopo

- Edição `terapia_ocupacional`.
- Perfil `terapeuta_ocupacional` com CREFITO.
- Perfis de coordenação/supervisão de TO.
- Encaminhamentos para TO.
- Avaliação inicial e avaliação funcional.
- Escalas e instrumentos.
- Plano terapêutico e metas SMART.
- Atendimentos individuais.
- Atendimentos em grupo.
- Atendimento familiar.
- Visita domiciliar.
- Adaptações ambientais.
- Tecnologia assistiva.
- Plano de crise.
- Plano de alta e contrarreferência.
- Relatórios e indicadores.
- Integração com prontuário médico e enfermagem.
- Auditoria e LGPD.

### 3.2 Fora do escopo desta entrega

- Prescrição de medicamentos.
- Diagnóstico psiquiátrico.
- Controle de abstinência medicamentosa.
- Movimentação de estoque.
- Faturamento e convênios.
- Assinatura digital ICP-Brasil.
- Telemedicina com vídeo próprio.
- Aplicativo móvel.
- Testes psicológicos privativos de psicólogos.
- Laudos periciais.

---

## 4. Premissas iniciais (a confirmar)

Estas premissas serão usadas para dimensionar o módulo, mas precisam de validação:

| Tema | Premissa inicial |
|---|---|
| Cenários | Internação, ambulatório, CAPS AD e comunidade terapêutica |
| Idade | Adultos e adolescentes |
| Modalidade | Individual, grupo, família e visita domiciliar |
| Internação involuntária | Registrar quando existir |
| Diagnóstico psiquiátrico | Leitura permitida ao TO |
| Prescrição medicamentosa | Leitura permitida ao TO |
| Escalas | Somente instrumentos licenciados e com treinamento |
| Prontuário médico | Resumo de TO em modo leitura |
| Assinatura | Login/CREFITO inicialmente |
| Anexos | Fotos e documentos com consentimento |
| Edição | Separada, com executável próprio |

---

## 5. Princípios clínicos e éticos

1. **Pessoa no centro**: metas construídas com o paciente.
2. **Recovery**: foco em projeto de vida, não apenas em sintoma.
3. **Redução de danos**: respeitar abstinência ou redução conforme o plano.
4. **Trauma-informed**: evitar revitimização e coerção.
5. **Funcionalidade**: avaliar o que a pessoa consegue fazer no contexto real.
6. **Sigilo**: dados sensíveis com acesso mínimo.
7. **Consentimento**: fotos, áudios, contatos e relatórios.
8. **Não julgamento**: acolher recaídas e sofrimento sem estigma.
9. **Segurança**: risco de vida e crise têm fluxo imediato.
10. **Interdisciplinaridade**: TO não trabalha isolado.

---

## 6. Público e cenários de cuidado

### 6.1 Dependência química
- álcool;
- crack/cocaína;
- maconha;
- opioides;
- benzodiazepínicos;
- múltiplas substâncias;
- uso de risco;
- dependência;
- abstinência;
- redução de danos.

### 6.2 Transtornos mentais
- ansiedade;
- depressão;
- transtorno bipolar;
- psicoses;
- transtorno de personalidade;
- TDAH;
- trauma;
- uso de substâncias associado.

### 6.3 Duplo diagnóstico
O plano deve permitir metas separadas e integradas para:

- uso de substâncias;
- sintomas mentais;
- funcionalidade;
- rede;
- trabalho/estudo;
- moradia;
- lazer.

---

## 7. Perfis e permissões

### 7.1 Perfis

| Perfil | Descrição |
|---|---|
| `terapeuta_ocupacional` | Avalia, planeja, atende e evolui |
| `coordenador_to` | Supervisiona a equipe e indicadores |
| `supervisor_to` | Revisa casos e metas |
| `administrador` | Acesso total |
| `rh` | Cadastro de usuários |
| `diretor` | Somente leitura |
| `medico` | Lê resumo de TO |
| `enfermagem` | Lê adaptações e riscos |

### 7.2 Matriz de capacidades

| Capacidade | TO | Coord. TO | Médico | Enfermagem | RH | Diretoria |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| Cadastrar avaliação | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Aplicar escala | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Criar plano/metas | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Registrar atendimento | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Registrar grupo | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Visita domiciliar | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Adaptações | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Alta de TO | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Ver resumo no prontuário | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ |
| Prescrever medicamento | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| Movimentar estoque | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

---

## 8. Fluxo assistencial

```text
Encaminhamento
   ↓
Triagem / prioridade
   ↓
Avaliação inicial
   ↓
Avaliação funcional + escalas
   ↓
Plano terapêutico + metas
   ↓
Atendimentos individuais / grupos / família
   ↓
Reavaliação
   ↓
Visita domiciliar / adaptações
   ↓
Plano de alta e rede
   ↓
Acompanhamento pós-alta
```

### 8.1 Encaminhamento
Pode vir de:
- médico;
- enfermagem;
- psicologia;
- serviço social;
- recepção;
- equipe técnica;
- demanda espontânea, quando o fluxo permitir.

Campos:
- paciente;
- origem;
- motivo;
- prioridade;
- data;
- observações;
- status.

### 8.2 Avaliação inicial
Deve conter:
- queixa principal;
- história ocupacional;
- rotina;
- papéis;
- AVD;
- AIVD;
- cognição funcional;
- sensorial;
- motor;
- comunicação;
- social;
- trabalho/estudo;
- lazer;
- espiritualidade;
- família;
- moradia;
- renda;
- rede;
- riscos;
- hipóteses ocupacionais;
- encaminhamentos.

### 8.3 Plano terapêutico
- objetivos;
- metas SMART;
- indicadores;
- linha de base;
- prazo;
- frequência;
- responsáveis;
- status;
- revisão.

### 8.4 Atendimentos
- individual;
- grupo;
- família;
- domiciliar;
- teleatendimento, se autorizado.

### 8.5 Reavaliação
- comparar escalas;
- revisar metas;
- registrar ganhos e barreiras;
- ajustar plano.

### 8.6 Alta
- resumo;
- metas alcançadas;
- metas não alcançadas;
- rede acionada;
- orientações;
- plano de crise;
- contrarreferência.

---

## 9. Dependência química

### 9.1 Avaliação específica
- substância principal;
- substâncias secundárias;
- idade de início;
- padrão de uso;
- quantidade/frequência;
- tempo de abstinência;
- tentativas anteriores;
- tratamento anterior;
- craving;
- gatilhos;
- situações de risco;
- rede de uso;
- rede de apoio;
- sono;
- alimentação;
- higiene;
- trabalho;
- renda;
- moradia;
- questões legais;
- espiritualidade;
- estágio de mudança;
- plano de redução de danos ou abstinência.

### 9.2 Intervenções
- rotina diária;
- organização do tempo;
- prevenção de recaída;
- enfrentamento de gatilhos;
- manejo de craving;
- atividades prazerosas;
- lazer protegido;
- rede de apoio;
- grupos de mútua ajuda;
- espiritualidade, se desejado;
- família;
- retorno ao trabalho/estudo;
- plano de crise;
- plano pós-alta.

### 9.3 Limites
- abstinência e intoxicação são manejo médico/enfermagem;
- TO não prescreve;
- TO não define alta médica;
- TO não substitui CAPS AD, comunidade terapêutica ou grupo de apoio.

---

## 10. Transtornos mentais e duplo diagnóstico

### 10.1 Avaliação
- diagnóstico informado;
- sintomas atuais;
- impacto funcional;
- adesão;
- efeitos colaterais relatados;
- cognição;
- sensorial;
- regulação emocional;
- habilidades sociais;
- crise;
- risco;
- estigma;
- família;
- moradia;
- trabalho/estudo;
- benefícios;
- projeto de vida.

### 10.2 Intervenções
- psicoeducação;
- rotina;
- AVD/AIVD;
- habilidades sociais;
- regulação sensorial;
- estimulação cognitiva;
- trabalho apoiado;
- estudo apoiado;
- moradia;
- lazer;
- família;
- plano de crise;
- recovery.

### 10.3 Duplo diagnóstico
- metas integradas;
- metas separadas por área;
- articulação com saúde mental e dependência química;
- plano único, sem fragmentar o paciente.

---

## 11. Avaliações e instrumentos

### 11.1 Estrutura
Cada aplicação registra:
- instrumento;
- versão;
- data;
- profissional;
- escore;
- interpretação;
- conduta;
- anexo;
- consentimento, quando aplicável.

### 11.2 Instrumentos sugeridos
- **COPM** — desempenho ocupacional;
- **GAS** — metas;
- **WHODAS 2.0** — funcionalidade;
- **Katz** — AVD;
- **Barthel** — funcionalidade;
- **Lawton** — AIVD;
- **MIF** — funcionalidade;
- **MoCA / MMSE** — triagem cognitiva;
- **Sensory Profile** — perfil sensorial;
- **AUDIT / ASSIST / CRAFFT** — triagem de uso;
- **PHQ-9 / GAD-7** — triagem de humor/ansiedade;
- escala de dor;
- escala de risco de queda;
- protocolo institucional de risco.

### 11.3 Regras
- usar somente instrumentos licenciados;
- respeitar o escopo de cada profissão;
- não usar escala como diagnóstico isolado;
- registrar treinamento do aplicador;
- não aplicar instrumento privativo de outra categoria.

---

## 12. Plano terapêutico e metas

### 12.1 Meta SMART
- específica;
- mensurável;
- alcançável;
- relevante;
- temporal.

### 12.2 Campos
- descrição;
- indicador;
- linha de base;
- meta;
- prazo;
- progresso;
- status;
- responsável;
- revisão.

### 12.3 Status
- `Não iniciada`
- `Em andamento`
- `Atingida`
- `Parcialmente atingida`
- `Não atingida`
- `Cancelada`

### 12.4 Reavaliação
- data;
- progresso;
- evidências;
- barreiras;
- ajuste;
- novo prazo.

---

## 13. Atendimentos

### 13.1 Individual
- data;
- duração;
- modalidade;
- objetivo;
- atividade;
- resposta;
- evolução;
- próximos passos.

### 13.2 Grupo
- nome;
- tema;
- público;
- vagas;
- frequência;
- facilitadores;
- presença;
- evolução.

### 13.3 Família
- participantes;
- vínculo;
- orientações;
- dinâmica;
- encaminhamentos.

### 13.4 Visita domiciliar
- contexto;
- barreiras;
- riscos;
- adaptações;
- orientações;
- participantes;
- fotos com consentimento.

### 13.5 Teleatendimento
- plataforma;
- consentimento;
- local do paciente;
- privacidade;
- intercorrências.

---

## 14. Adaptações e tecnologia assistiva

### 14.1 Tipos
- adaptação de banheiro;
- quarto;
- cozinha;
- acesso;
- mobiliário;
- comunicação;
- mobilidade;
- órteses;
- tecnologia assistiva;
- sinalização.

### 14.2 Campos
- paciente;
- ambiente;
- descrição;
- prioridade;
- status;
- custo estimado;
- fornecedor;
- previsão;
- entrega;
- responsável.

### 14.3 Status
- `Avaliada`
- `Solicitada`
- `Aprovada`
- `Em execução`
- `Entregue`
- `Cancelada`

---

## 15. Alta e continuidade

### 15.1 Plano de alta
- data prevista;
- resumo;
- metas alcançadas;
- metas pendentes;
- rede;
- orientações;
- plano de crise;
- contatos;
- consultas;
- contrarreferência.

### 15.2 Rede
- CAPS AD;
- CAPS;
- UBS;
- CRAS;
- CREAS;
- comunidade terapêutica;
- NA/AA;
- trabalho;
- escola;
- família;
- moradia.

### 15.3 Pós-alta
- contato;
- reavaliação;
- adesão;
- reinternação;
- busca ativa.

---

## 16. Telas do módulo

| Tela | Objetivo |
|---|---|
| Painel TO | Visão do dia e pendências |
| Agenda | Individuais, grupos, visitas e retornos |
| Pacientes | Lista e encaminhamentos |
| Avaliação inicial | Anamnese ocupacional |
| Avaliações e escalas | Aplicação e histórico |
| Plano terapêutico | Objetivos e metas |
| Atendimentos | Sessões individuais |
| Grupos | Sessões e presença |
| Família e rede | Contatos e orientações |
| Visita domiciliar | Contexto e adaptações |
| Adaptações | Tecnologia assistiva |
| Alta | Plano de continuidade |
| Relatórios | Indicadores e produtividade |
| Configurações | Perfil, CREFITO, preferências |

### 16.1 Painel
- pacientes ativos;
- atendimentos do dia;
- avaliações pendentes;
- metas vencendo;
- grupos;
- altas;
- alertas de risco;
- faltas.

### 16.2 Agenda
- diária, semanal e mensal;
- filtros por profissional, grupo e modalidade;
- status: agendado, realizado, faltou, cancelado.

### 16.3 Pacientes
- busca por nome, prontuário, ala e leito;
- origem do encaminhamento;
- prioridade;
- status;
- tempo de espera.

### 16.4 Avaliação inicial
- formulário em etapas;
- salvamento parcial;
- anexos;
- assinatura;
- bloqueio após finalização, com adendo.

### 16.5 Escalas
- catálogo;
- aplicação;
- resultado;
- gráfico;
- comparação.

### 16.6 Plano
- metas;
- prazos;
- progresso;
- revisão;
- encerramento.

### 16.7 Atendimentos
- registro rápido;
- evolução;
- próximo passo;
- faltas;
- duração.

### 16.8 Grupos
- criação;
- participantes;
- presença;
- evolução do grupo;
- impressão.

### 16.9 Visita domiciliar
- roteiro;
- riscos;
- adaptações;
- orientações;
- anexos.

### 16.10 Adaptações
- solicitação;
- orçamento;
- aprovação;
- entrega;
- acompanhamento.

### 16.11 Alta
- resumo;
- rede;
- plano de crise;
- contrarreferência;
- impressão.

### 16.12 Relatórios
- produtividade;
- metas;
- adesão;
- faltas;
- altas;
- reinternações;
- tempo de espera;
- evolução funcional.

---

## 17. Modelo de dados

### 17.1 Tabelas novas

```text
TOAvaliacao
TOEscala
TOEscalaResultado
TOPlanoTerapeutico
TOMeta
TOSessao
TOGrupo
TOGrupoSessao
TOPresencaGrupo
TOEvolucao
TOVisitaDomiciliar
TOAdaptacao
TOEncaminhamento
TOPlanoAlta
TOAnexo
```

### 17.2 Campos principais

#### TOAvaliacao
- id
- paciente_id
- tipo
- data
- origem
- queixa
- historia_ocupacional
- contexto_familiar
- moradia
- renda
- trabalho
- estudo
- lazer
- espiritualidade
- avd
- aivd
- cognicao
- sensorial
- motor
- social
- riscos
- hipoteses
- encaminhamentos
- profissional_id
- profissional_nome
- profissional_crefito
- status
- created_at
- deleted_at

#### TOEscalaResultado
- id
- paciente_id
- avaliacao_id
- instrumento
- versao
- data
- escore
- interpretacao
- conduta
- anexo
- profissional
- created_at

#### TOPlanoTerapeutico
- id
- paciente_id
- avaliacao_id
- data_inicio
- data_fim
- frequencia
- objetivos
- status
- profissional
- created_at
- deleted_at

#### TOMeta
- id
- plano_id
- descricao
- indicador
- linha_base
- meta
- prazo
- progresso
- status
- revisao
- created_at
- deleted_at

#### TOSessao
- id
- paciente_id
- plano_id
- tipo
- modalidade
- data
- duracao
- objetivo
- atividade
- resposta
- evolucao
- proximos_passos
- profissional
- status
- created_at
- deleted_at

#### TOGrupo
- id
- nome
- tema
- publico
- vagas
- frequencia
- facilitadores
- status
- created_at
- deleted_at

#### TOGrupoSessao
- id
- grupo_id
- data
- tema
- evolucao
- profissional
- created_at

#### TOPrescencaGrupo
- id
- grupo_sessao_id
- paciente_id
- presente
- justificativa
- created_at

#### TOVisitaDomiciliar
- id
- paciente_id
- data
- contexto
- barreiras
- riscos
- adaptacoes
- orientacoes
- participantes
- profissional
- created_at
- deleted_at

#### TOAdaptacao
- id
- paciente_id
- tipo
- ambiente
- descricao
- prioridade
- status
- custo
- fornecedor
- previsao
- entrega
- responsavel
- created_at
- deleted_at

#### TOEncaminhamento
- id
- paciente_id
- origem
- destino
- motivo
- prioridade
- status
- data
- retorno
- created_at
- deleted_at

#### TOPlanoAlta
- id
- paciente_id
- data_prevista
- resumo
- metas_alcancadas
- metas_pendentes
- rede
- orientacoes
- plano_crise
- status
- created_at
- deleted_at

#### TOAnexo
- id
- paciente_id
- tipo
- nome
- caminho
- consentimento
- profissional
- created_at
- deleted_at

---

## 18. Permissões PostgreSQL

### 18.1 Role

```sql
CREATE ROLE zorion_to LOGIN PASSWORD 'TROQUE_SENHA_TO';
```

### 18.2 Leitura

```sql
GRANT CONNECT ON DATABASE zorion TO zorion_to;
GRANT USAGE ON SCHEMA public TO zorion_to;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO zorion_to;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_to;
```

### 18.3 Escrita

```sql
GRANT INSERT, UPDATE, DELETE ON
  "TOAvaliacao",
  "TOEscala",
  "TOEscalaResultado",
  "TOPlanoTerapeutico",
  "TOMeta",
  "TOSessao",
  "TOGrupo",
  "TOGrupoSessao",
  "TOPresencaGrupo",
  "TOEvolucao",
  "TOVisitaDomiciliar",
  "TOAdaptacao",
  "TOEncaminhamento",
  "TOPlanoAlta",
  "TOAnexo"
  TO zorion_to;

GRANT INSERT ON "Auditoria" TO zorion_to;
```

### 18.4 Bloqueios

```sql
REVOKE INSERT, UPDATE, DELETE ON
  "Medicamento", "Lote", "Entrada", "Saida", "Inventario", "InventarioItem",
  "PrescricaoPaciente", "NotificacaoFarmacia", "Usuario", "Paciente"
  FROM zorion_to;
```

### 18.5 Leitura médica

O médico deve ter `SELECT` nas tabelas de TO para ver o resumo no prontuário,
sem escrita.

---

## 19. Integrações

### 19.1 Médico
- aba **Terapia Ocupacional** no prontuário;
- avaliação resumida;
- metas;
- últimas evoluções;
- adaptações;
- plano de alta.

### 19.2 Enfermagem
- adaptações;
- risco de queda;
- orientações de AVD;
- plano de crise.

### 19.3 Recepção
- admissão;
- alta administrativa;
- agenda.

### 19.4 RH
- cadastro;
- CREFITO;
- equipe;
- escala.

### 19.5 Farmácia
- orientação sobre uso de medicamentos;
- sem prescrição.

### 19.6 Futuro
- psicologia;
- serviço social;
- CAPS AD;
- comunidade terapêutica.

---

## 20. Segurança, LGPD e auditoria

- consentimento informado;
- sigilo;
- acesso mínimo;
- registro de visualização;
- auditoria de alteração;
- anexos com consentimento;
- fotos e áudios protegidos;
- retenção definida;
- exportação controlada;
- relatórios com CREFITO;
- plano de crise;
- encaminhamento imediato em risco.

---

## 21. Edição e infraestrutura

| Item | Valor |
|---|---|
| id | `terapia_ocupacional` |
| Nome | ZORION Terapia Ocupacional |
| Página inicial | `TerapiaOcupacional` |
| Porta | `5182` |
| `dbUser` | `zorion_to` |
| `moduleKey` | `terapia_ocupacional` |
| Executável | `zorion-to` |
| Identificador Tauri | `com.zorion.to` |

Arquivos:

```text
src/pages/TerapiaOcupacional.jsx
src/components/to/
src/api/toService.js
src/utils/toUtils.js
.env.terapia_ocupacional
src-tauri/tauri.terapia_ocupacional.conf.json
database/migrations/2026_11_30_terapia_ocupacional.sql
docs/MODULO_TERAPIA_OCUPACIONAL.md
```

Scripts:

```json
"dev:to": "vite --mode terapia_ocupacional",
"build:to": "vite build --mode terapia_ocupacional",
"tauri:dev:to": "tauri dev --config src-tauri/tauri.terapia_ocupacional.conf.json",
"tauri:build:to": "tauri build --config src-tauri/tauri.terapia_ocupacional.conf.json"
```

---

## 22. Relatórios e indicadores

- pacientes atendidos;
- atendimentos por modalidade;
- grupos realizados;
- faltas;
- adesão;
- avaliações realizadas;
- metas atingidas;
- tempo médio de espera;
- altas;
- reinternações;
- encaminhamentos;
- adaptações entregues;
- evolução funcional (COPM/GAS/WHODAS);
- produtividade por profissional;
- ocupação da agenda.

---

## 23. Fases de implementação

### Fase 1 — Estrutura
- edição;
- perfil;
- permissões;
- banco;
- login;
- layout.

### Fase 2 — Encaminhamento e avaliação
- lista;
- encaminhamento;
- avaliação inicial;
- anexos.

### Fase 3 — Escalas
- catálogo;
- aplicação;
- histórico;
- gráficos.

### Fase 4 — Plano e metas
- plano;
- metas;
- revisão;
- status.

### Fase 5 — Atendimentos
- individuais;
- família;
- evolução;
- faltas.

### Fase 6 — Grupos
- grupos;
- sessões;
- presença;
- evolução.

### Fase 7 — Visita e adaptações
- visita domiciliar;
- adaptações;
- tecnologia assistiva;
- entrega.

### Fase 8 — Alta e rede
- plano de alta;
- contrarreferência;
- pós-alta.

### Fase 9 — Integração
- prontuário médico;
- enfermagem;
- recepção;
- relatórios.

### Fase 10 — Homologação
- testes;
- permissões;
- treinamento;
- release.

---

## 24. Critérios de aceite

1. Edição TO abre na porta 5182.
2. TO autentica com CREFITO.
3. Perfil sem CREFITO não acessa.
4. Menu não mostra estoque, prescrição ou usuários.
5. Encaminhamento é registrado.
6. Avaliação inicial é salva.
7. Escalas são registradas.
8. Plano e metas são criados.
9. Atendimentos individuais são registrados.
10. Grupos e presença são registrados.
11. Visita domiciliar é registrada.
12. Adaptações são acompanhadas.
13. Alta e rede são registradas.
14. Médico vê resumo de TO no prontuário.
15. Enfermagem vê adaptações e riscos.
16. TO não escreve em estoque, prescrição ou usuários.
17. Toda ação é auditada.
18. Relatórios são gerados.
19. Dados sensíveis seguem LGPD.
20. Build e testes passam.

---

## 25. Decisões pendentes

1. Atende internação, ambulatório, CAPS AD, comunidade terapêutica ou todos?
2. Adultos, adolescentes, idosos ou todos?
3. Existe internação involuntária?
4. Quais escalas são usadas e licenciadas?
5. TO pode ver diagnóstico e prescrição?
6. Haverá grupos? Quais e com que frequência?
7. Haverá visita domiciliar e teleatendimento?
8. Precisa de plano de crise/risco suicida?
9. Precisa de assinatura digital ou impressão?
10. O prontuário de TO aparece no prontuário médico?
11. Vai armazenar fotos, áudios e documentos?
12. Quais perfis existirão?
13. Módulo separado ou dentro de Médico/Enfermagem?
14. Qual o fluxo de alta e contrarreferência?
15. Quais indicadores a direção quer?

---

## 26. Riscos

| Risco | Mitigação |
|---|---|
| Escopo clínico indefinido | Validar com a coordenação TO |
| Instrumentos sem licença | Catálogo controlado |
| Dados sensíveis | LGPD, consentimento e auditoria |
| Risco de vida | Protocolo e encaminhamento imediato |
| Falta de integração | Prontuário compartilhado |
| Uso indevido por outros perfis | Permissões por role |
| Registro incompleto | Campos obrigatórios |
| Perda de dados | Backup e auditoria |

---

## 27. Glossário

- **TO:** Terapia Ocupacional.
- **AVD:** atividades de vida diária.
- **AIVD:** atividades instrumentais de vida diária.
- **COPM:** Canadian Occupational Performance Measure.
- **GAS:** Goal Attainment Scaling.
- **WHODAS:** World Health Organization Disability Assessment Schedule.
- **CAPS AD:** Centro de Atenção Psicossocial Álcool e Drogas.
- **Recovery:** modelo de recuperação centrado na pessoa.
- **Redução de danos:** estratégia de cuidado sem exigir abstinência imediata.
- **Plano de crise:** condutas combinadas para momentos de risco.

---

## 28. Próximo passo

O módulo foi implementado em versão inicial com:

- edição `terapia_ocupacional` e executável `zorion-to`;
- login e perfil com CREFITO;
- painel, agenda e pacientes;
- encaminhamentos;
- avaliação inicial;
- resultados de escalas;
- plano terapêutico e metas;
- atendimentos;
- grupos e sessões;
- visitas domiciliares;
- adaptações;
- plano de alta;
- anexos e documentos com consentimento (caminho/URL);
- impressão do resumo de TO em A4;
- resumo de TO no prontuário médico;
- relatórios;
- verificação de permissões em `database/security/verificar_permissoes_to.sql`.

Próximas etapas:

1. homologar com a equipe de TO;
2. validar escalas e instrumentos licenciados;
3. evoluir anexos para upload binário com controle de acesso;
4. criar impressão detalhada de avaliações e planos;
5. homologar o resumo de TO já integrado ao prontuário médico;
6. testar permissões com a role real;
7. treinar a equipe;
8. publicar a edição.
