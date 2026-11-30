# Módulo Serviço Social — ZORION v2

**Documento:** especificação funcional e técnica
**Versão:** 1.0
**Data:** 30/11/2026
**Status:** implementação inicial — módulo funcional, homologação pendente
**Público-alvo:** pacientes, famílias e rede de proteção social
**Abordagem:** edição própria, banco compartilhado e permissões isoladas

---

## 1. Resumo executivo

O ZORION v2 passa a contar com uma edição independente `servico_social`, com
executável próprio, banco compartilhado e permissões específicas.

O módulo cobre:

- pacientes em acompanhamento social;
- estudo social com histórico familiar, moradia, renda, rede e parecer;
- atendimentos individuais, familiares, grupos e orientação de direitos;
- visitas domiciliares e institucionais;
- encaminhamentos para a rede (CRAS, CREAS, CAPS, INSS, Conselho Tutelar etc.);
- controle de benefícios e direitos sociais;
- preparação de alta e desligamento;
- relatório social A4 com cabeçalho institucional e assinatura CRESS.

O Serviço Social **não prescreve medicamentos**, **não movimenta estoque** e
**não fecha diagnóstico médico**.

---

## 2. Objetivo

Dar ao assistente social um módulo próprio para:

1. registrar o estudo social e o parecer técnico;
2. acompanhar atendimentos, famílias e rede de apoio;
3. documentar visitas domiciliares e institucionais;
4. encaminhar para a rede e acompanhar contrarreferências;
5. controlar benefícios e direitos sociais;
6. preparar a alta com rede e orientações;
7. emitir relatório social padronizado com CRESS.

---

## 3. Escopo

### 3.1 Dentro do escopo

- Edição `servico_social`.
- Perfil `assistente_social` com CRESS.
- Perfil `coordenador_ss`.
- Estudo social.
- Atendimentos sociais.
- Visitas domiciliares e institucionais.
- Encaminhamentos para a rede.
- Benefícios e direitos sociais.
- Alta / desligamento.
- Relatório social A4.
- Integração com o RH (cadastro, CRESS, equipe e escala).
- Integração de leitura com o prontuário médico.

### 3.2 Fora do escopo desta entrega

- Prescrição de medicamentos.
- Movimentação de estoque.
- Faturamento e convênios.
- Assinatura digital ICP-Brasil.
- Aplicativo móvel.
- Laudos periciais.
- Integração automática com sistemas externos (INSS, CadÚnico).

---

## 4. Perfis e permissões

### 4.1 Perfis

| Perfil | Descrição |
|---|---|
| `assistente_social` | Realiza estudo, atendimentos, visitas, encaminhamentos e relatórios |
| `coordenador_ss` | Coordena a equipe, indicadores, rede e relatórios |
| `administrador` | Acesso total |
| `rh` | Cadastro de usuários e CRESS |
| `medico` | Lê o resumo social no prontuário |
| `enfermagem` | Lê o resumo social no prontuário |
| `diretor` | Somente leitura |

### 4.2 Matriz de capacidades

| Capacidade | Ass. Social | Coord. SS | Médico | Enfermagem | RH |
|---|:---:|:---:|:---:|:---:|:---:|
| Registar estudo social | ✅ | ✅ | ❌ | ❌ | ❌ |
| Registrar atendimento | ✅ | ✅ | ❌ | ❌ | ❌ |
| Registrar visita | ✅ | ✅ | ❌ | ❌ | ❌ |
| Encaminhar para a rede | ✅ | ✅ | ❌ | ❌ | ❌ |
| Controlar benefícios | ✅ | ✅ | ❌ | ❌ | ❌ |
| Preparar alta | ✅ | ✅ | ❌ | ❌ | ❌ |
| Emitir relatório social | ✅ | ✅ | ❌ | ❌ | ❌ |
| Ver resumo no prontuário | ✅ | ✅ | ✅ | ✅ | ❌ |
| Prescrever medicamento | ❌ | ❌ | ✅ | ❌ | ❌ |
| Movimentar estoque | ❌ | ❌ | ❌ | ❌ | ❌ |

---

## 5. Fluxo assistencial

```text
Identificação / encaminhamento
   ↓
Acolhida e escuta
   ↓
Estudo social
   ↓
Parecer técnico
   ↓
Plano de acompanhamento
   ↓
Atendimentos / visitas
   ↓
Encaminhamentos e benefícios
   ↓
Reavaliação
   ↓
Alta / desligamento com rede
```

---

## 6. Telas do módulo

| Aba | Objetivo |
|---|---|
| Painel | Visão do dia, pendências e indicadores |
| Pacientes | Lista de pacientes em acompanhamento |
| Estudo Social | Histórico, parecer e análise social |
| Atendimentos | Registro de atendimentos sociais |
| Visitas | Visitas domiciliares e institucionais |
| Encaminhamentos | Rede e contrarreferências |
| Benefícios | Direitos e benefícios sociais |
| Relatórios | Relatório social A4 |
| Alta / Desligamento | Preparação de alta |
| Configuração | Nome, CRESS e orientações |

### 6.1 Painel

- pacientes ativos;
- atendimentos no mês;
- visitas no mês;
- encaminhamentos abertos;
- benefícios em andamento;
- altas em preparação.

### 6.2 Estudo Social

Campos:

- data;
- demanda;
- composição familiar;
- moradia;
- renda;
- escolaridade;
- trabalho / ocupação;
- saúde e cuidados;
- rede de apoio;
- vulnerabilidades;
- riscos;
- análise social;
- parecer social (obrigatório).

### 6.3 Atendimentos

- tipo (individual, familiar, casal, grupo, orientação de direitos, visita institucional, teleatendimento);
- modalidade (presencial, domiciliar, remoto, institucional);
- demanda;
- data;
- duração;
- objetivo;
- relato;
- análise;
- encaminhamentos e orientações;
- status.

### 6.4 Visitas

- tipo (domiciliar, institucional, hospitalar);
- data;
- contexto;
- composição familiar;
- condições de moradia;
- renda;
- vulnerabilidades;
- riscos;
- orientações;
- encaminhamentos;
- participantes;
- status.

### 6.5 Encaminhamentos

- destino (CRAS, CREAS, CAPS, INSS, Ministério Público, Defensoria, Conselho Tutelar, rede de saúde, família / rede de apoio, outro);
- motivo (obrigatório);
- prioridade (baixa, normal, alta, urgente);
- status (pendente, em andamento, concluído, cancelado);
- data;
- retorno / contrarreferência.

### 6.6 Benefícios

- tipo (BPC/LOAS, auxílio-doença, aposentadoria, Bolsa Família, auxílio-aluguel, cesta básica, passagem/transporte, outro);
- número do processo;
- status (avaliação, solicitado, deferido, indeferido, concluído);
- data da solicitação;
- data da concessão;
- observações.

### 6.7 Alta / Desligamento

- data prevista;
- resumo do acompanhamento;
- rede de apoio e contrarreferência;
- orientações à família;
- status (em preparação, concluída, cancelada).

---

## 7. Relatório social A4

O relatório consolida, por paciente:

- cabeçalho institucional (governo, secretaria, unidade, CNES, endereço, logo);
- identificação do paciente (nome, prontuário, ala/leito);
- estudo social mais recente;
- atendimentos;
- visitas;
- encaminhamentos e benefícios;
- alta / desligamento, quando existir;
- assinatura e carimbo do profissional com CRESS.

Impressão em A4 retrato, pronta para `window.print()`.

---

## 8. Modelo de dados

### 8.1 Tabelas novas

```text
SSEstudoSocial
SSAtendimento
SSVisita
SSEncaminhamento
SSBeneficio
SSAlta
```

### 8.2 Campos comuns

Todas as tabelas têm:

- `id` (TEXT, UUID);
- `paciente_id`;
- `paciente_nome`;
- `prontuario`;
- `profissional`;
- `profissional_cress`;
- `created_at`;
- `deleted_at`.

### 8.3 `SSEstudoSocial`

`data`, `demanda`, `composicao_familiar`, `moradia`, `renda`, `escolaridade`,
`trabalho`, `saude`, `rede_apoio`, `vulnerabilidades`, `riscos`, `analise`,
`parecer`, `status`.

### 8.4 `SSAtendimento`

`tipo`, `modalidade`, `demanda`, `data`, `duracao`, `objetivo`, `relato`,
`analise`, `encaminhamentos`, `status`.

### 8.5 `SSVisita`

`tipo`, `data`, `contexto`, `composicao_familiar`, `condicoes_moradia`, `renda`,
`vulnerabilidades`, `riscos`, `orientacoes`, `encaminhamentos`, `participantes`,
`status`.

### 8.6 `SSEncaminhamento`

`destino`, `motivo`, `prioridade`, `status`, `data`, `retorno`.

### 8.7 `SSBeneficio`

`tipo`, `numero`, `status`, `data_solicitacao`, `data_concessao`, `observacoes`.

### 8.8 `SSAlta`

`data_prevista`, `resumo`, `rede_apoio`, `orientacoes`, `status`.

---

## 9. Permissões PostgreSQL

### 9.1 Role

```sql
CREATE ROLE zorion_ss LOGIN PASSWORD 'TROQUE_SENHA_SS';
```

### 9.2 Leitura

```sql
GRANT CONNECT ON DATABASE zorion TO zorion_ss;
GRANT USAGE ON SCHEMA public TO zorion_ss;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO zorion_ss;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_ss;
```

### 9.3 Escrita

```sql
GRANT INSERT, UPDATE, DELETE ON
  "SSEstudoSocial",
  "SSAtendimento",
  "SSVisita",
  "SSEncaminhamento",
  "SSBeneficio",
  "SSAlta"
  TO zorion_ss;

GRANT INSERT ON "Auditoria" TO zorion_ss;
```

### 9.4 Bloqueios

```sql
REVOKE INSERT, UPDATE, DELETE ON
  "Medicamento", "Lote", "Entrada", "Saida", "Inventario", "InventarioItem",
  "PrescricaoPaciente", "NotificacaoFarmacia", "Usuario", "Paciente"
  FROM zorion_ss;
```

### 9.5 Leitura médica, enfermagem e TO

`zorion_medico`, `zorion_enfermagem` e `zorion_to` recebem `SELECT` nas tabelas
`SS*`, sem escrita.

Verificação: `database/security/verificar_permissoes_ss.sql`.

---

## 10. Integrações

### 10.1 RH

- cadastro do funcionário com perfil `assistente_social` / `coordenador_ss`;
- campo **CRESS** obrigatório para esses perfis;
- equipe de Serviço Social nas escalas;
- módulo `servico_social` liberado por perfil.

### 10.2 Prontuário médico

- leitura do resumo social pelo médico;
- sem escrita do Serviço Social no prontuário médico.

### 10.3 Chat interno

- canal `modulo_ss` ("Serviço Social");
- presença e mensagens por módulo.

---

## 11. Edição e infraestrutura

| Item | Valor |
|---|---|
| id | `servico_social` |
| Nome | ZORION Serviço Social |
| Página inicial | `ServicoSocial` |
| Porta | `5183` |
| `dbUser` | `zorion_ss` |
| `moduleKey` | `servico_social` |
| Executável | `zorion-ss` |
| Identificador Tauri | `com.zorion.ss` |

Arquivos:

```text
src/pages/ServicoSocial.jsx
.env.servico_social
src-tauri/tauri.servico_social.conf.json
database/migrations/2026_11_30_servico_social.sql
database/security/verificar_permissoes_ss.sql
docs/MODULO_SERVICO_SOCIAL.md
```

Scripts:

```json
"dev:ss": "vite --mode servico_social",
"build:ss": "vite build --mode servico_social",
"tauri:dev:ss": "tauri dev --config src-tauri/tauri.servico_social.conf.json",
"tauri:build:ss": "tauri build --config src-tauri/tauri.servico_social.conf.json"
```

Aliases `*:servico_social` apontam para os mesmos comandos.

---

## 12. Instalação do banco

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_11_30_servico_social.sql

psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/security/verificar_permissoes_ss.sql
```

A migração é idempotente e cria:

- coluna `Usuario.cress`;
- tabelas `SS*`;
- índices;
- role `zorion_ss` e grants;
- leitura para médico, enfermagem e TO.

---

## 13. Critérios de aceite

1. Edição Serviço Social abre na porta 5183.
2. Assistente social autentica com CRESS.
3. Perfil sem CRESS não acessa.
4. Menu não mostra estoque, prescrição ou usuários.
5. Estudo social é registrado com parecer.
6. Atendimentos são registrados.
7. Visitas são registradas.
8. Encaminhamentos são registrados e concluídos.
9. Benefícios são acompanhados.
10. Alta é registrada.
11. Relatório social A4 é gerado e impresso.
12. Médico lê o resumo social no prontuário.
13. Serviço Social não escreve em estoque, prescrição ou usuários.
14. Toda ação é auditada.
15. Build e testes passam.

---

## 14. Próximos passos

1. Homologar com a equipe de Serviço Social.
2. Validar os encaminhamentos e a rede local.
3. Evoluir o relatório social com anexos.
4. Testar permissões com a role real.
5. Treinar a equipe.
6. Publicar a edição.
