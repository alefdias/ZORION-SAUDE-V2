# Módulo Médico — ZORION v2

**Documento:** especificação funcional e técnica
**Versão:** 1.0
**Data:** 28/11/2026
**Status:** concluído — Fases 1 a 10 implementadas (versão 3.3.0)
**Abordagem:** construção do zero, no mesmo padrão da edição **RH**
**Regra:** construção nova; nenhum código, tela, nome ou estrutura é reaproveitado de implementações anteriores.

---

## 1. Resumo executivo

O ZORION v2 hoje possui as edições Central, Satélite, RT, Diretoria e RH. **Não existe módulo médico na v2.** A Farmácia Satélite concentra hoje funções de prescrição que não pertencem ao seu papel.

Este documento define a criação de uma **edição independente `medico`**, com executável próprio, layout próprio e banco compartilhado, seguindo o mesmo modelo já usado na edição RH:

- uma página principal autocontida;
- configuração de edição em `editions.js`;
- rota em `pages.config.js`;
- branding e seção em `navigationConfig.js`;
- porta de desenvolvimento própria;
- configuração Tauri própria;
- role PostgreSQL própria (`zorion_medico`);
- entrada na matriz de build do GitHub Actions.

A separação de responsabilidades é a regra central:

| Ato | Responsável |
|---|---|
| Criar, alterar e suspender prescrição | **Médico** |
| Definir ciclo de entrega (8, 15 ou personalizado) | **Farmácia Satélite** |
| Fazer complemento de ciclo | **Farmácia Satélite** |
| Separar, dispensar e dar baixa em estoque | **Farmácia Satélite** |
| Alterar estoque, lotes, entradas e saídas | **Farmácia** (nunca o médico) |
| Visualizar cobertura e dispensação | **Médico** (somente leitura) |

---

## 2. Objetivo

Criar o módulo médico do ZORION v2 do zero, com quatro resultados concretos:

1. O médico prescreve com segurança, sem interferir em estoque.
2. A Farmácia Satélite recebe a prescrição em **modo somente leitura** e apenas programa o ciclo de entrega.
3. O sistema calcula a quantidade do ciclo, separa por FEFO, dá baixa e atualiza a cobertura.
4. O médico acompanha a cobertura e a dispensação no prontuário.

---

## 3. Escopo

### 3.1 Dentro do escopo

- Edição `medico` executável separadamente (`npm run tauri:dev:medico`).
- Login e sessão do médico com CRM e especialidade.
- Painel do plantão.
- Lista de pacientes internados.
- Prontuário do paciente.
- Prescrição médica: criação, alteração, suspensão, reativação e impressão.
- Evolução, exames, alergias e documentos no prontuário.
- Notificações entre médico e Farmácia Satélite.
- Visão de cobertura e dispensação.
- Remoção das funções de prescrição da Farmácia Satélite.
- Ciclos de 8 dias, 15 dias e personalizado.
- Complemento de ciclo.
- Cálculo automático de quantidade por dose diária × dias.
- Separação FEFO e baixa de estoque pela farmácia.
- Permissões PostgreSQL por edição.
- Auditoria de todas as ações clínicas e de dispensação.

### 3.2 Fora do escopo desta entrega

- Módulo de enfermagem.
- Faturamento, convênios e TISS.
- Telemedicina.
- Assinatura digital ICP-Brasil.
- Integração com laboratório externo.
- Aplicativo móvel.
- Prescrição por voz ou inteligência artificial.
- Controle de leitos além do que já existe em `Paciente`.
- Farmácia clínica avançada (interação medicamentosa automatizada).

---

## 4. Princípios de projeto

1. **Prescrição é ato médico exclusivo.** Nenhum outro perfil cria, altera ou suspende prescrição.
2. **Farmácia dispensa, não prescreve.** A Satélite escolhe ciclo e executa a dispensação, mas não altera medicamento, dose, horário, frequência, via ou período.
3. **Ciclo é decisão operacional.** Dias de entrega pertencem à farmácia; o médico não define ciclo.
4. **Estoque é da farmácia.** O médico nunca escreve em `Medicamento`, `Lote`, `Entrada`, `Saida`, `Inventario` ou movimentações.
5. **Um código, um banco, executáveis separados.** Todas as edições compartilham o mesmo repositório e o mesmo PostgreSQL.
6. **Rastreabilidade total.** Toda alteração clínica e toda dispensação geram evento auditável.
7. **Falha segura.** Em dúvida de cobertura, quantidade ou estoque, o sistema bloqueia a operação em vez de dispensar a mais.
8. **Construção nova.** Nada é copiado de implementações anteriores; a construção segue o padrão da edição RH.

---

## 5. Perfis e permissões

### 5.1 Perfis

| Perfil | Descrição | Vínculo |
|---|---|---|
| `medico` | Prescreve, evolui e acompanha pacientes | CRM obrigatório |
| `farmaceutico` | Programa ciclo, complementa e dispensa | CRF obrigatório |
| `tecnico_farmacia` | Apoia separação e conferência | CRF/COREN conforme cadastro |
| `responsavel_tecnico` | Supervisão e auditoria | CRF |
| `diretoria` | Consulta gerencial | Somente leitura |
| `administrador` | Usuários e configurações | Acesso administrativo |

O cadastro continua sendo o mesmo `Usuario` da v2. O perfil médico é identificado por `perfil = 'medico'` e/ou pela lista de módulos do usuário contendo `medico`.

### 5.2 Matriz de capacidades

| Capacidade | Médico | Farmacêutico | Técnico | RT | Diretoria |
|---|:---:|:---:|:---:|:---:|:---:|
| Criar prescrição | ✅ | ❌ | ❌ | ❌ | ❌ |
| Alterar prescrição | ✅ | ❌ | ❌ | ❌ | ❌ |
| Suspender prescrição | ✅ | ❌ | ❌ | ❌ | ❌ |
| Reativar prescrição | ✅ | ❌ | ❌ | ❌ | ❌ |
| Escrever prontuário | ✅ | ❌ | ❌ | ❌ | ❌ |
| Programar ciclo 8/15 | ❌ | ✅ | ✅ | ❌ | ❌ |
| Complementar ciclo | ❌ | ✅ | ✅ | ❌ | ❌ |
| Dispensar e dar baixa | ❌ | ✅ | ✅ | ❌ | ❌ |
| Alterar estoque/lote | ❌ | ✅ | ✅ | ❌ | ❌ |
| Ver cobertura | ✅ | ✅ | ✅ | ✅ | ✅ |
| Responder notificação | ✅ | ✅ | ✅ | ✅ | ❌ |

> O médico vê estoque apenas como **consulta**, nunca como ação.

---

## 6. Arquitetura da edição

### 6.1 Identidade

| Item | Valor |
|---|---|
| `id` | `medico` |
| Nome | ZORION Médico |
| Página inicial | `Medico` |
| Módulo de boas-vindas | `medico` |
| Role PostgreSQL | `zorion_medico` |
| Porta dev | `5178` |
| Porta Carrinho | `5179` (volta a subir após a criação do médico) |
| `mainBinaryName` | `zorion-medico` |
| Identificador Tauri | `com.zorion.medico` |

### 6.2 Padrão RH

A edição médico replica o padrão da edição RH:

- página em `src/pages/Medico.jsx`;
- componentes novos em `src/components/medico/`;
- serviço em `src/api/medicoService.js`;
- configuração em `src/config/editions.js`;
- rota em `src/pages.config.js`;
- branding/seção em `src/components/layout/navigationConfig.js`;
- card em `src/lib/WelcomeScreen.jsx`;
- rota de módulo em `src/lib/AppInitializer.jsx`;
- guarda de layout em `src/Layout.jsx`;
- `.env.medico`;
- `src-tauri/tauri.medico.conf.json`;
- scripts no `package.json`;
- matriz no workflow de build;
- role no script de segurança.

### 6.3 Layout próprio

O módulo **não usa** a sidebar da farmácia. Ele tem layout clínico próprio:

- barra superior com paciente em contexto, unidade/ala, usuário e CRM;
- menu lateral enxuto: Painel, Pacientes, Prescrições, Notificações;
- área central com prontuário em abas;
- painel direito opcional com cobertura e alertas;
- identidade visual em teal/cyan;
- tipografia e espaçamento pensados para leitura rápida à beira do leito.

---

## 7. Fluxo operacional completo

```text
[Médico] Login com CRM
   │
   ├─► Seleciona paciente
   │      └─► Abre prontuário
   │             └─► Cria prescrição (medicamento, dose, horários, via, frequência, período)
   │                    └─► Sistema grava PrescricaoPaciente + PrescricaoEvento
   │                           └─► Notifica Farmácia Satélite
   │
   ▼
[Farmácia Satélite] Recebe prescrição em leitura
   │
   ├─► Confere medicamento, dose e horários (sem editar)
   ├─► Escolhe ciclo: 8 dias | 15 dias | personalizado
   │      └─► Sistema calcula dose diária × dias e mostra a quantidade
   ├─► Confirma ciclo
   │      └─► Cria PrescricaoCiclo
   ├─► Separa por FEFO
   ├─► Dispensa e dá baixa
   │      └─► Grava Saida, atualiza Lote, atualiza cobertura
   └─► Notifica o médico (se necessário)
   │
   ▼
[Médico] Vê cobertura, dispensação e histórico no prontuário
```

### 7.1 Fluxo de complemento

```text
Paciente já tem cobertura até 12/12
Farmácia precisa cobrir até 27/12
   │
   ├─► Abre "Complementar ciclo"
   ├─► Sistema calcula: 27/12 − 12/12 = 15 dias
   ├─► Quantidade = dose diária × 15
   ├─► Farmácia confirma
   └─► Nova cobertura: 27/12
```

### 7.2 Fluxo de alteração pelo médico

```text
Médico altera dose ou horário
   │
   ├─► Prescrição antiga vira "Substituída" (histórico preservado)
   ├─► Nova prescrição nasce "Ativa", vinculada à anterior
   ├─► Evento registra motivo obrigatório
   ├─► Farmácia recebe notificação "Prescrição alterada — revisar ciclo"
   └─► Cobertura anterior é recalculada; ciclo pendente pode ser cancelado
```

### 7.3 Fluxo de suspensão

```text
Médico suspende
   ├─► Motivo obrigatório
   ├─► Status = Suspensa
   ├─► Ciclos pendentes = Cancelados
   └─► Farmácia notificada
```

---

## 8. Telas do módulo médico

### 8.1 Boas-vindas e login

**Objetivo:** identificar o médico e iniciar sessão.

Elementos:

- marca ZORION Médico;
- card do módulo médico (mesmo padrão dos cards de edição);
- campos login e senha;
- CRM e especialidade exibidos após autenticação;
- primeiro acesso com troca de senha;
- validação de perfil: apenas `perfil = medico` ou módulo `medico` entra;
- mensagem clara quando o usuário não tem permissão.

Regras:

- sessão em `sessionStorage` com chave própria;
- logout limpa sessão e volta à tela de boas-vindas;
- médico não acessa Central, Satélite, RT, Diretoria ou RH.

### 8.2 Painel do plantão

**Objetivo:** dar visão rápida do turno.

Cards:

- pacientes ativos;
- prescrições ativas;
- prescrições sem cobertura para as próximas 24 h;
- notificações pendentes da farmácia.

Listas:

- pacientes por ala/leito;
- prescrições que vencem hoje;
- últimas evoluções do médico;
- últimas dispensações.

Ações:

- abrir prontuário;
- nova prescrição;
- ver notificações;
- imprimir receita.

### 8.3 Pacientes

**Objetivo:** localizar o paciente e abrir o prontuário.

Elementos:

- busca por nome, prontuário, ala ou leito;
- filtros: ativos, em alta, todos;
- tabela com nome, prontuário, idade, ala, leito, status e nº de prescrições ativas;
- indicador de cobertura (verde/amarelo/vermelho);
- ações: prontuário e prescrever.

Regras:

- paciente em alta não recebe nova prescrição sem reativação;
- paciente sem prontuário não pode ser prescrito;
- sem permissão de escrita, ações clínicas ficam ocultas.

### 8.4 Prontuário do paciente

**Objetivo:** concentrar toda a informação clínica.

Cabeçalho fixo:

- nome, prontuário, idade, data de nascimento;
- ala, leito, status;
- alergias em destaque;
- botão "Nova prescrição";
- botão "Imprimir receita".

Abas:

1. **Resumo** — diagnóstico, alergias, sinais vitais recentes, prescrições ativas, cobertura.
2. **Evolução** — lista cronológica de evoluções; nova evolução com texto, conduta e sinais vitais.
3. **Prescrições** — ativas e histórico; status; cobertura; ações de alterar/suspender/imprimir.
4. **Exames** — solicitações, resultados e laudos.
5. **Alergias** — cadastro e destaque.
6. **Documentos** — atestados, relatórios e anexos.
7. **Dispensação** — ciclos, quantidades, lotes, datas e responsável.

Regras:

- o médico edita apenas conteúdo clínico;
- a aba Dispensação é somente leitura;
- exclusões são lógicas (`deleted_at`) e auditadas.

### 8.5 Nova prescrição

**Objetivo:** criar uma prescrição completa e válida.

Etapas:

1. **Medicamento**
   - busca no catálogo `Medicamento` (somente leitura);
   - mostra apresentação, concentração e unidade;
   - impede item inexistente no catálogo.

2. **Dose e horários**
   - grade rápida 06:00 / 08:00 / 14:00 / 22:00;
   - possibilidade de adicionar horário personalizado;
   - dose por horário, com unidade (comprimido, mL, gota, ampola, unidade);
   - opção de meia dose;
   - via de administração;
   - observação por horário quando necessário.

3. **Frequência e período**
   - diária;
   - dias alternados;
   - semanal;
   - SOS (se necessário);
   - data de início e data de fim;
   - observações gerais.

4. **Revisão e assinatura**
   - resumo do que será prescrito;
   - dose diária calculada;
   - CRM e nome do médico;
   - confirmação.

Ao salvar:

- grava `PrescricaoPaciente` com status `Ativa`;
- grava `PrescricaoEvento` do tipo `criada`;
- registra auditoria;
- notifica a Farmácia Satélite;
- atualiza a lista de prescrições do prontuário.

Validações:

- pelo menos um horário com dose > 0;
- data final não pode ser anterior à inicial;
- medicamento obrigatório;
- via obrigatória;
- CRM obrigatório;
- não permitir prescrição duplicada idêntica ativa para o mesmo paciente.

### 8.6 Detalhe da prescrição

**Objetivo:** entender o ciclo de vida da prescrição.

Elementos:

- cabeçalho com medicamento, dose, horários, via, frequência e período;
- status atual;
- linha do tempo: criada, alterada, suspensa, ciclo programado, ciclo dispensado;
- barra de cobertura: início, fim, dias restantes;
- lista de ciclos com dias, quantidade e status;
- ações: alterar, suspender, reativar, imprimir.

### 8.7 Alterar prescrição

**Objetivo:** corrigir dose, horário, via ou período sem perder histórico.

Regras:

- motivo da alteração é obrigatório;
- a prescrição original vira `Substituída`;
- nova prescrição nasce `Ativa` e referencia a anterior;
- ciclos pendentes da original são cancelados;
- cobertura é recalculada;
- farmácia é notificada;
- evento e auditoria registram valores anteriores e novos.

O que o médico pode alterar:

- medicamento;
- dose;
- horários;
- via;
- frequência;
- período;
- observações.

### 8.8 Suspender e reativar

**Suspender:**

- motivo obrigatório;
- status `Suspensa`;
- ciclos pendentes cancelados;
- farmácia notificada;
- prescrição permanece no histórico.

**Reativar:**

- apenas o médico;
- exige justificativa;
- status volta a `Ativa`;
- novo ciclo pode ser programado pela farmácia.

### 8.9 Impressão de receita

**Objetivo:** entregar documento legível e rastreável.

Conteúdo:

- cabeçalho da unidade;
- nome e CRM do médico;
- nome, prontuário, idade e ala do paciente;
- data e hora da emissão;
- itens com medicamento, concentração, dose, horários e via;
- período;
- observações;
- linha de assinatura;
- rodapé com identificador da prescrição.

Variantes:

- receita comum;
- receita de controlado (Portaria 344), com campos adicionais e destaque;
- via de impressão A4 e térmica, se disponível.

### 8.10 Notificações da farmácia

**Objetivo:** comunicação estruturada entre médico e farmácia.

Tipos:

- falta de estoque;
- dúvida de dose ou horário;
- solicitação de complemento de ciclo;
- prescrição alterada;
- evento adverso;
- devolução de prescrição para revisão.

Ações do médico:

- visualizar;
- responder;
- marcar como ciência;
- abrir prescrição ou prontuário relacionado.

Regras:

- notificação nunca altera prescrição sozinha;
- toda resposta gera evento;
- notificações pendentes aparecem no painel e no topo.

### 8.11 Cobertura e dispensação

**Objetivo:** mostrar ao médico o que o paciente realmente tem disponível.

Por prescrição:

- cobertura até;
- dias restantes;
- último ciclo (dias, data, responsável);
- próximo ciclo esperado;
- quantidade dispensada;
- lotes utilizados (somente leitura);
- alerta quando a cobertura termina em menos de 24 h.

Cores:

- verde: coberto por 8 dias ou mais;
- amarelo: coberto por 1 a 7 dias;
- vermelho: sem cobertura ou vencido.

### 8.12 Configurações do médico

- nome, CRM, especialidade;
- assinatura visual (imagem opcional);
- troca de senha;
- preferências de impressão;
- tema claro/escuro.

---

## 9. Mudanças na Farmácia Satélite

### 9.1 O que será removido

Da página `PacientesMedicao.jsx` e componentes relacionados:

- botão "Nova Prescrição Fixa";
- modal de criação de prescrição;
- modal de alteração de prescrição;
- ação de suspender prescrição;
- edição de medicamento, dose, horários, via, frequência e período;
- criação de prescrição durante a admissão do paciente.

### 9.2 O que permanece

- lista de prescrições em **somente leitura**;
- identificação do médico prescritor e CRM;
- botão "Programar ciclo";
- botão "Complementar ciclo";
- dispensação;
- separação FEFO;
- baixa de estoque;
- ajuste de dias do ciclo;
- cancelamento de ciclo pendente;
- notificações para o médico.

### 9.3 Comportamento somente leitura

A aba de prescrições da Satélite exibe:

- banner: "Prescrições são criadas e alteradas exclusivamente pelo médico.";
- cadeado nos campos clínicos;
- tooltip explicando que a farmácia só pode programar ciclo;
- botão "Solicitar revisão ao médico" quando houver divergência.

### 9.4 Modal de ciclo

Campos:

- prescrição;
- paciente;
- dose diária calculada (somente leitura);
- tipo de ciclo: `8 dias`, `15 dias`, `personalizado`;
- dias (1 a 90; acima de 30 exige justificativa);
- data de início;
- data de fim calculada;
- quantidade sugerida calculada;
- unidade;
- observação.

Ações:

- confirmar ciclo;
- cancelar.

Regras:

- não permitir ciclo antes da data de início da prescrição;
- não permitir ciclo depois da data final da prescrição;
- não permitir sobreposição com ciclo já dispensado;
- ciclo personalizado não pode ser zero;
- quantidade é sempre calculada, nunca digitada livremente.

### 9.5 Modal de complemento

Campos:

- cobertura atual;
- nova data desejada;
- dias faltantes calculados;
- quantidade calculada;
- justificativa.

Regras:

- só existe complemento quando há cobertura anterior;
- o complemento começa no dia seguinte à cobertura;
- não pode haver lacuna nem sobreposição;
- o complemento não altera a prescrição.

### 9.6 O que o farmacêutico nunca pode alterar

- medicamento;
- concentração/apresentação;
- dose;
- horários;
- via;
- frequência;
- data de início e fim da prescrição;
- médico prescritor;
- CRM.

Se precisar mudar qualquer um desses itens, a farmácia abre uma notificação e o médico altera.

---

## 10. Regras de negócio

### 10.1 Prescrição

- Toda prescrição pertence a um paciente e a um médico.
- Uma prescrição pode ter um ou mais horários.
- A dose diária é a soma das doses de todos os horários.
- Prescrição ativa é a única que pode gerar ciclo.
- Prescrição suspensa não gera novo ciclo.
- Prescrição substituída permanece no histórico.
- Prescrição vencida é suspensa automaticamente ao fim do período, com evento.
- Não é permitido prescrever para paciente com alta, salvo reativação.

### 10.2 Ciclo

- Ciclos padrão: **8 dias** e **15 dias**.
- Ciclo personalizado: inteiro entre **1 e 90 dias**.
- Acima de 30 dias exige justificativa registrada.
- O ciclo pertence à farmácia; o médico não o define.
- Só pode existir um ciclo ativo por prescrição.
- Ciclo dispensado não pode ser editado; correção é feita por complemento ou cancelamento com auditoria.
- Ciclo pendente pode ser cancelado pela farmácia com motivo.

### 10.3 Cálculo de quantidade

```text
dose_diaria = soma das doses por horário
quantidade  = ceil(dose_diaria × dias_do_ciclo)
```

Para líquidos:

```text
volume_total = dose_diaria × dias
frascos      = ceil(volume_total / volume_frasco_ml)
quantidade   = frascos
```

Para unidades fracionadas:

- arredondar sempre para cima;
- registrar a sobra quando aplicável;
- nunca dispensar quantidade menor que a necessária.

### 10.4 Cobertura

- `Paciente.ciclo_coberto_ate` guarda a data final da cobertura.
- `Paciente.ultimo_ciclo_dias` guarda os dias do último ciclo.
- `Paciente.data_ultimo_ciclo` guarda a data do último ciclo.
- A cobertura é atualizada após a dispensação.
- A cobertura é recalculada quando a prescrição é alterada.
- A cobertura é por paciente, mas o detalhamento é por prescrição.

### 10.5 Dispensação

- A farmácia só dispensa prescrição `Ativa`.
- A dispensação consome lote por FEFO (primeiro a vencer, primeiro a sair).
- Se não houver saldo suficiente, a dispensação é parcial e o sistema informa o que falta.
- Cada dispensação gera `Saida` e evento.
- Duplo clique não pode gerar duas baixas: usar chave de idempotência por ciclo.
- A baixa é transacional: ciclo, saída, lote, cobertura e auditoria juntos.

### 10.6 Notificações

- Notificação tem tipo, paciente, prescrição, motivo, autor, destino e status.
- Status: `Pendente`, `Em análise`, `Resolvida`, `Cancelada`.
- Notificação resolvida não pode ser reaberta; gera nova notificação se necessário.
- Toda notificação é auditada.

### 10.7 Controle de medicamentos

- Medicamentos controlados seguem a Portaria 344.
- Receita controlada tem tipo próprio e validade.
- Farmácia não dispensa receita vencida.
- Sistema alerta quando a prescrição controlada está próxima do vencimento.

---

## 11. Modelo de dados

### 11.1 Tabelas reaproveitadas

| Tabela | Uso no módulo |
|---|---|
| `Paciente` | Dados do paciente, ala, leito, cobertura |
| `Usuario` | Médicos, farmacêuticos e perfis |
| `Medicamento` | Catálogo consultado pelo médico |
| `PrescricaoPaciente` | Prescrição médica |
| `NotificacaoFarmacia` | Comunicação médico ↔ farmácia |
| `ProntuarioEvolucao` | Evolução clínica |
| `ProntuarioExame` | Exames |
| `ProntuarioAlergia` | Alergias |
| `ProntuarioDocumento` | Documentos |
| `Saida` | Baixa de dispensação |
| `Lote` | Saldo e validade |
| `Auditoria` | Trilha geral |

### 11.2 Novas tabelas

#### `PrescricaoCiclo`

```sql
CREATE TABLE IF NOT EXISTS "PrescricaoCiclo" (
    "id" TEXT PRIMARY KEY,
    "prescricao_id" TEXT NOT NULL,
    "paciente_id" TEXT NOT NULL,
    "tipo" TEXT NOT NULL DEFAULT 'padrao_8',
    "dias" INTEGER NOT NULL,
    "data_inicio" TEXT NOT NULL,
    "data_fim" TEXT NOT NULL,
    "quantidade_planejada" NUMERIC(14,3) NOT NULL DEFAULT 0,
    "quantidade_dispensada" NUMERIC(14,3) NOT NULL DEFAULT 0,
    "unidade" TEXT,
    "status" TEXT NOT NULL DEFAULT 'planejado',
    "justificativa" TEXT,
    "criado_por_id" TEXT,
    "criado_por_nome" TEXT,
    "criado_por_perfil" TEXT,
    "dispensado_por_id" TEXT,
    "dispensado_por_nome" TEXT,
    "dispensado_em" TEXT,
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

CREATE INDEX IF NOT EXISTS "idx_ciclo_prescricao"
    ON "PrescricaoCiclo" ("prescricao_id", "data_inicio");

CREATE INDEX IF NOT EXISTS "idx_ciclo_paciente"
    ON "PrescricaoCiclo" ("paciente_id", "data_fim");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_ciclo_ativo_por_prescricao"
    ON "PrescricaoCiclo" ("prescricao_id")
    WHERE "status" IN ('planejado', 'parcial') AND "deleted_at" IS NULL;
```

Tipos de ciclo:

- `padrao_8`
- `estendido_15`
- `personalizado`
- `complemento`

Status:

- `planejado`
- `dispensado`
- `parcial`
- `cancelado`

#### `PrescricaoEvento`

```sql
CREATE TABLE IF NOT EXISTS "PrescricaoEvento" (
    "id" TEXT PRIMARY KEY,
    "prescricao_id" TEXT NOT NULL,
    "paciente_id" TEXT,
    "tipo" TEXT NOT NULL,
    "campos_alterados" TEXT,
    "valor_anterior" TEXT,
    "valor_novo" TEXT,
    "motivo" TEXT,
    "usuario_id" TEXT,
    "usuario_nome" TEXT,
    "usuario_perfil" TEXT,
    "created_at" TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_evento_prescricao"
    ON "PrescricaoEvento" ("prescricao_id", "created_at");
```

Tipos de evento:

- `criada`
- `alterada`
- `suspensa`
- `reativada`
- `substituida`
- `ciclo_programado`
- `ciclo_complementado`
- `ciclo_cancelado`
- `dispensada`
- `dispensacao_parcial`
- `notificacao_aberta`
- `notificacao_resolvida`

### 11.3 Colunas adicionais em `PrescricaoPaciente`

```sql
ALTER TABLE "PrescricaoPaciente"
    ADD COLUMN IF NOT EXISTS "dose_por_horario" TEXT;

ALTER TABLE "PrescricaoPaciente"
    ADD COLUMN IF NOT EXISTS "unidade_medida" TEXT DEFAULT 'comprimido';

ALTER TABLE "PrescricaoPaciente"
    ADD COLUMN IF NOT EXISTS "prescricao_anterior_id" TEXT;

ALTER TABLE "PrescricaoPaciente"
    ADD COLUMN IF NOT EXISTS "cobertura_ate" TEXT;

ALTER TABLE "PrescricaoPaciente"
    ADD COLUMN IF NOT EXISTS "tipo_receita" TEXT DEFAULT 'comum';

ALTER TABLE "PrescricaoPaciente"
    ADD COLUMN IF NOT EXISTS "validade_receita" TEXT;

ALTER TABLE "PrescricaoPaciente"
    ADD COLUMN IF NOT EXISTS "prescrito_por_id" TEXT;
```

`dose_por_horario` guarda JSON no formato:

```json
[
  { "hora": "08:00", "dose": 1, "unidade": "comprimido", "metade": false },
  { "hora": "22:00", "dose": 1, "unidade": "comprimido", "metade": false }
]
```

Campos legados (`dose08`, `dose14`, `dose22`, `dose06`, `horarios`) continuam existindo para compatibilidade e são preenchidos a partir do JSON.

### 11.4 Migração

Arquivo sugerido:

```text
database/migrations/2026_11_28_modulo_medico.sql
```

A migração deve:

1. criar `PrescricaoCiclo`;
2. criar `PrescricaoEvento`;
3. adicionar colunas em `PrescricaoPaciente`;
4. criar índices;
5. criar a role `zorion_medico`;
6. aplicar os grants;
7. validar com consultas de conferência.

A migração é idempotente (`IF NOT EXISTS`) e pode rodar mais de uma vez.

---

## 12. Segurança PostgreSQL

### 12.1 Criação da role

```sql
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_medico') THEN
    CREATE ROLE zorion_medico LOGIN PASSWORD 'TROQUE_SENHA_MEDICO';
  END IF;
END $$;
```

### 12.2 Leitura

```sql
GRANT CONNECT ON DATABASE zorion TO zorion_medico;
GRANT USAGE ON SCHEMA public TO zorion_medico;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO zorion_medico;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_medico;
```

### 12.3 Escrita clínica

```sql
-- Prescrição
GRANT INSERT, UPDATE ON "PrescricaoPaciente" TO zorion_medico;

-- Ciclos: o médico lê, mas não escreve
-- (nenhum grant de escrita em PrescricaoCiclo)

-- Eventos e auditoria
GRANT INSERT ON "PrescricaoEvento" TO zorion_medico;
GRANT INSERT ON "Auditoria" TO zorion_medico;

-- Prontuário
GRANT INSERT, UPDATE, DELETE ON
  "ProntuarioEvolucao",
  "ProntuarioExame",
  "ProntuarioAlergia",
  "ProntuarioDocumento"
  TO zorion_medico;

-- Notificações
GRANT INSERT, UPDATE ON "NotificacaoFarmacia" TO zorion_medico;
```

### 12.4 Bloqueios explícitos

```sql
-- Estoque: nunca escrever
REVOKE INSERT, UPDATE, DELETE ON
  "Medicamento", "Lote", "Entrada", "Saida", "Inventario", "InventarioItem"
  FROM zorion_medico;

-- Usuários: nunca escrever
REVOKE INSERT, UPDATE, DELETE ON "Usuario" FROM zorion_medico;

-- Financeiro/gestão: nunca escrever
REVOKE INSERT, UPDATE, DELETE ON
  "PedidoSatelite", "TransferenciaPendente", "CarrinhoPadronizacao",
  "CarrinhoEstoqueCentral", "CarrinhoEstoqueFisico", "CarrinhoMovimentacao"
  FROM zorion_medico;
```

### 12.5 Farmácia Satélite

A Satélite perde escrita clínica:

```sql
REVOKE INSERT, UPDATE, DELETE ON "PrescricaoPaciente" FROM zorion_satelite;
GRANT INSERT, UPDATE ON "PrescricaoCiclo" TO zorion_satelite;
GRANT INSERT ON "PrescricaoEvento" TO zorion_satelite;
GRANT UPDATE (
  "ciclo_coberto_ate",
  "ultimo_ciclo_dias",
  "data_ultimo_ciclo",
  "data_ultimo_ajuste_ciclo"
) ON "Paciente" TO zorion_satelite;
```

> A Satélite continua com leitura total, escrita operacional de estoque e escrita de ciclos.

### 12.6 Default privileges

A role `zorion_medico` entra apenas no `SELECT` padrão. Nunca entra no bloco de `INSERT, UPDATE, DELETE` padrão.

---

## 13. Auditoria

Toda ação relevante grava em `Auditoria` e/ou `PrescricaoEvento`:

| Ação | Onde |
|---|---|
| Criar prescrição | `PrescricaoEvento` + `Auditoria` |
| Alterar prescrição | `PrescricaoEvento` + `Auditoria` |
| Suspender/reativar | `PrescricaoEvento` + `Auditoria` |
| Programar ciclo | `PrescricaoEvento` + `Auditoria` |
| Complementar ciclo | `PrescricaoEvento` + `Auditoria` |
| Dispensar | `PrescricaoEvento` + `Auditoria` + `Saida` |
| Cancelar ciclo | `PrescricaoEvento` + `Auditoria` |
| Notificação | `NotificacaoFarmacia` + `Auditoria` |
| Acesso a prontuário | `Auditoria` |

Conteúdo mínimo:

- usuário (id, nome, perfil, CRM/CRF);
- data/hora;
- paciente;
- prescrição;
- tipo de evento;
- motivo;
- valores anterior e novo quando aplicável.

A auditoria é imutável pela aplicação. Nenhum perfil recebe `UPDATE` ou `DELETE` em `Auditoria`.

---

## 14. Interface e experiência

### 14.1 Identidade

- cor principal: teal/cyan;
- contraste alto para leitura à beira do leito;
- ícones consistentes com o restante da v2;
- modo claro e escuro.

### 14.2 Princípios de UI

- uma ação principal por tela;
- prescrição em etapas, com resumo final;
- confirmação explícita para suspender ou alterar;
- campos clínicos com máscara e validação imediata;
- nada de estoque na área do médico além de consulta;
- feedback claro de erro, nunca silencioso.

### 14.3 Acessibilidade

- navegação por teclado;
- foco visível;
- rótulos em todos os campos;
- mensagens de erro associadas ao campo;
- contraste mínimo AA.

### 14.4 Impressão

- layout A4;
- cabeçalho e rodapé repetidos;
- assinatura e CRM;
- identificador único da prescrição;
- versão para controlados.

---

## 15. Estrutura de arquivos

### 15.1 Novos arquivos

```text
src/pages/Medico.jsx
src/components/medico/ProntuarioMedicoModal.jsx
src/components/CicloEntregaModal.jsx
src/api/medicoService.js
docs/MODULO_MEDICO_V2.md
database/migrations/2026_11_28_modulo_medico.sql
.env.medico
src-tauri/tauri.medico.conf.json
```

### 15.2 Arquivos alterados

```text
src/config/editions.js
src/pages.config.js
src/components/layout/navigationConfig.js
src/lib/WelcomeScreen.jsx
src/lib/AppInitializer.jsx
src/Layout.jsx
vite.config.js
package.json
.github/workflows/build-edicoes.yml
.gitignore
database/security/00_criar_usuarios_edicoes.sql
database/security/README.md
README-EDICOES.md
src/pages/PacientesMedicao.jsx
src/components/SeparacaoLoteModal.jsx
src/components/AjusteDiasEntregaModal.jsx
```

### 15.3 Scripts

```json
"dev:medico": "vite --mode medico",
"build:medico": "vite build --mode medico",
"tauri:dev:medico": "tauri dev --config src-tauri/tauri.medico.conf.json",
"tauri:build:medico": "tauri build --config src-tauri/tauri.medico.conf.json"
```

### 15.4 Portas

| Edição | Porta |
|---|---|
| Central | 5173 |
| Satélite | 5174 |
| RT | 5175 |
| Diretoria | 5176 |
| RH | 5177 |
| **Médico** | **5178** |
| Carrinho | 5179 |

---

## 16. Fases de implementação

### Fase 1 — Estrutura da edição

- configuração em `editions.js`;
- rota em `pages.config.js`;
- branding e seção;
- card de boas-vindas;
- guarda no `Layout.jsx`;
- portas, scripts, `.env.medico`, Tauri, workflow;
- role PostgreSQL.

**Entrega:** edição abre, autentica e mostra uma página vazia do médico.

### Fase 2 — Banco e serviços

- migração das novas tabelas e colunas;
- grants;
- `medicoService.js`;
- consultas de pacientes, prescrições, prontuário e cobertura.

**Entrega:** leitura e escrita clínica funcionando via serviço.

### Fase 3 — Painel e pacientes

- layout clínico;
- painel do plantão;
- lista de pacientes;
- navegação.

**Entrega:** médico localiza o paciente e abre o prontuário.

### Fase 4 — Prescrição

- formulário em etapas;
- criação;
- alteração com versionamento;
- suspensão e reativação;
- eventos e auditoria;
- impressão.

**Entrega:** ciclo completo de prescrição pelo médico.

### Fase 5 — Prontuário

- evolução;
- exames;
- alergias;
- documentos;
- resumo e sinais vitais.

**Entrega:** prontuário clínico utilizável.

### Fase 6 — Farmácia somente leitura

- remover criação/alteração/suspensão da Satélite;
- banner e bloqueios;
- notificação de prescrição alterada.

**Entrega:** farmácia não prescreve mais.

### Fase 7 — Ciclos e dispensação

- modal de ciclo 8/15/personalizado;
- complemento;
- cálculo de quantidade;
- FEFO;
- baixa transacional;
- atualização de cobertura.

**Entrega:** dispensação completa com rastreabilidade.

### Fase 8 — Notificações e acompanhamento

- notificações da farmácia;
- respostas;
- painel de cobertura;
- alertas de vencimento de cobertura.

**Entrega:** comunicação e acompanhamento fechados.

### Fase 9 — Segurança e testes

- revisão de grants;
- testes de permissão;
- testes de cálculo;
- testes de concorrência;
- auditoria;
- lint e build de todas as edições.

**Entrega:** módulo homologável.

### Fase 10 — Empacotamento

- build Windows;
- instalador, portátil e MSI;
- release;
- atualização do README.

**Entrega:** executável `ZORION Médico` publicado.

---

## 17. Critérios de aceite

1. `npm run tauri:dev:medico` abre o módulo médico na porta 5178.
2. O médico autentica com perfil `medico` e CRM.
3. Médico sem perfil não acessa o módulo.
4. O menu do médico não exibe estoque, compras, usuários ou farmácia.
5. O médico cria prescrição com medicamento, dose, horários, via, frequência e período.
6. O médico altera prescrição com motivo e histórico preservado.
7. O médico suspende e reativa prescrição com motivo.
8. A farmácia vê a prescrição em modo somente leitura.
9. A farmácia não consegue criar, alterar ou suspender prescrição.
10. A farmácia programa ciclo de 8 dias.
11. A farmácia programa ciclo de 15 dias.
12. A farmácia programa ciclo personalizado entre 1 e 90 dias.
13. A farmácia complementa ciclo a partir da cobertura existente.
14. A quantidade é calculada por dose diária × dias, arredondando para cima.
15. A dispensação consome lotes por FEFO.
16. A baixa atualiza `Saida`, `Lote`, `PrescricaoCiclo` e cobertura de forma transacional.
17. Duplo clique não gera baixa duplicada.
18. O médico vê cobertura, ciclos e dispensação no prontuário.
19. O médico não consegue escrever em estoque, lote, entrada, saída ou usuários.
20. Toda ação clínica e de dispensação gera auditoria.
21. A prescrição impressa contém dados do paciente, médico, CRM, itens e assinatura.
22. O build das oito edições passa sem erro.
23. A role `zorion_medico` existe e tem apenas as permissões definidas.
24. A Satélite não possui mais botão de nova prescrição.
25. O fluxo completo (prescrever → ciclo → dispensar → cobrir) funciona ponta a ponta.

---

## 18. Riscos e mitigação

| Risco | Impacto | Mitigação |
|---|---|---|
| Duplicidade de baixa por duplo clique | Estoque incorreto | Idempotência por ciclo e transação |
| Prescrição alterada com ciclo pendente | Dispensação errada | Cancelar ciclo pendente e notificar farmácia |
| Cálculo de dose fracionada | Quantidade errada | Arredondar para cima e registrar sobra |
| Datas em formato misto | Cobertura errada | Normalizar ISO `YYYY-MM-DD` |
| SQL montado por string | Injeção | Escapar valores e migrar para consultas parametrizadas |
| Farmácia com permissão antiga | Edição clínica indevida | `REVOKE` explícito e teste com role real |
| Médico com acesso a estoque | Corrupção operacional | `REVOKE` e testes de permissão |
| Receita controlada vencida | Risco legal | Validade e bloqueio de dispensação |
| Migração em banco de produção | Perda de dados | Backup e script idempotente |

---

## 19. Decisões que precisam de aprovação

1. Limite do ciclo personalizado: **1 a 90 dias** (sugestão) ou outro.
2. Ciclo acima de 30 dias exige justificativa? (sugestão: sim)
3. Ao alterar prescrição, o ciclo pendente é cancelado automaticamente? (sugestão: sim)
4. O médico pode reativar prescrição suspensa? (sugestão: sim, com justificativa)
5. A receita controlada terá validade padrão de 30 dias? (sugestão: sim)
6. O módulo terá assinatura visual do médico? (sugestão: sim, opcional)
7. O farmacêutico pode complementar ciclo sem autorização do médico? (sugestão: sim, pois é operacional)

---

## 20. Glossário

- **Prescrição:** ato médico que define medicamento, dose, horários, via, frequência e período.
- **Ciclo:** período de cobertura de dispensação definido pela farmácia (8, 15 ou personalizado).
- **Complemento:** extensão de um ciclo existente sem sobreposição.
- **Cobertura:** data até a qual o paciente tem medicamento dispensado.
- **FEFO:** primeiro a vencer, primeiro a sair.
- **Dose diária:** soma das doses de todos os horários do dia.
- **Prescrição substituída:** prescrição antiga mantida no histórico após alteração.
- **Evento:** registro auditável de uma ação sobre a prescrição.
- **Role:** usuário do PostgreSQL com permissões específicas por edição.

---

## 21. Próximo passo

Fases 1 a 10 implementadas. Para publicar:

1. aplicar a migração em homologação e produção;
2. executar `npm run test:medico`;
3. executar `verificar_permissoes_medico.sql`;
4. seguir o roteiro de `docs/HOMOLOGACAO_MEDICO.md`;
5. publicar conforme `docs/RELEASE_MEDICO.md`.

### Fase 1 — concluída

- edição `medico` criada em `editions.js`;
- rota e página `Medico`;
- branding e seção no menu;
- card de boas-vindas;
- mapeamento de login e rota;
- guarda de acesso;
- porta 5178 e Carrinho em 5179;
- scripts `dev:medico`, `build:medico`, `tauri:dev:medico` e `tauri:build:medico`;
- `.env.medico` e `tauri.medico.conf.json`;
- role `zorion_medico` e grants clínicos;
- workflow com a sexta edição;
- primeira versão da página médica: painel, pacientes, prescrições e notificações.

### Fases 2 a 7 — concluídas

- migração `database/migrations/2026_11_28_modulo_medico.sql`;
- tabelas `PrescricaoCiclo` e `PrescricaoEvento`;
- serviço `src/api/medicoService.js` com criação, alteração, suspensão, reativação,
  eventos, notificações, ciclos e registro de dispensação;
- prontuário médico com abas de resumo, evolução, prescrições, exames, alergias,
  documentos e dispensação;
- prescrição com alteração versionada e motivo obrigatório;
- suspensão e reativação pelo médico;
- Farmácia Satélite sem criação, alteração ou suspensão de prescrição;
- modal de ciclo 8, 15 e personalizado na Satélite;
- complemento de ciclo a partir da cobertura existente;
- cálculo de quantidade por dose diária × dias;
- integração com a separação FEFO e baixa de estoque existentes;
- registro dos ciclos dispensados e atualização da cobertura;
- grants do `zorion_medico` e restrição da escrita clínica da Satélite.

### Fases 8 a 10 — concluídas

- central de notificações do médico com filtros, busca e contagem;
- normalização de notificações e status (`Pendente`, `Em análise`, `Resolvida`, `Cancelada`);
- campainha unificada com campos camelCase/snake_case e rota por edição;
- alerta de cobertura vencida ou vencendo em até 48 h no médico;
- alerta de pacientes sem cobertura na Satélite;
- utilitários puros `medicoUtils` e `notificacaoUtils`;
- 13 testes unitários (`npm run test:medico`);
- script `verificar_permissoes_medico.sql`;
- roteiro de homologação em `docs/HOMOLOGACAO_MEDICO.md`;
- checklist de release em `docs/RELEASE_MEDICO.md`;
- versão 3.3.0;
- workflow com a edição Médico e release atualizada.
