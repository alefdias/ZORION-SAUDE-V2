# Módulo NIR — ZORION v2

**Documento:** especificação funcional e técnica
**Versão:** 1.0
**Data:** 30/11/2026
**Status:** implementação inicial — módulo funcional, homologação pendente
**Público-alvo:** regulação interna, leitos e fluxo do paciente
**Abordagem:** edição própria, banco compartilhado e permissões isoladas

---

## 1. Resumo executivo

O ZORION v2 passa a contar com uma edição independente `nir`, com executável
próprio, banco compartilhado e permissões específicas.

O **NIR — Núcleo Interno de Regulação** regula o acesso e o fluxo do paciente
dentro do hospital e faz a interface com a regulação externa. O módulo cobre:

- mapa de leitos em tempo real (ocupado, livre, bloqueado);
- solicitações de internação e vaga;
- fila de espera por tipo de vaga e prioridade;
- transferências internas e externas;
- altas e liberação de leito;
- bloqueios de leito (limpeza, manutenção, isolamento, reserva);
- regulação externa **manual** (solicitação de vaga, recebimento, contato);
- indicadores de ocupação, espera e pendências.

O NIR **não prescreve**, **não realiza atendimento clínico**, **não movimenta
estoque** e **não substitui a regulação externa**: ele organiza o leito e a
porta de entrada.

---

## 2. Objetivo

Dar à equipe de regulação um módulo próprio para:

1. visualizar a ocupação real dos leitos por ala;
2. registrar solicitações de internação com prioridade;
3. manter a fila de espera e o tempo de espera;
4. registrar e acompanhar transferências internas e externas;
5. acompanhar altas previstas e liberar o leito;
6. bloquear e liberar leitos com motivo e período;
7. registrar manualmente a regulação externa;
8. acompanhar indicadores de ocupação e pendências;
9. emitir relatório operacional em A4.

---

## 3. Escopo

### 3.1 Dentro do escopo

- Edição `nir`.
- Perfis `regulador` e `coordenador_nir`.
- Mapa de leitos com ocupação e bloqueios.
- Solicitações de internação / vaga.
- Fila de espera.
- Transferências internas e externas.
- Altas com liberação automática do paciente.
- Bloqueios de leito.
- Regulação externa manual.
- Indicadores e relatório A4.
- Integração com o RH (cadastro, módulos, equipe e escala).
- Leitura de pacientes e alas já existentes.

### 3.2 Fora do escopo desta entrega

- Integração automática com SISREG / central de regulação.
- Prescrição e prontuário clínico.
- Movimentação de estoque.
- Faturamento e convênios.
- Regulação de cirurgias e procedimentos (prevista para evolução).
- Assinatura digital ICP-Brasil.
- Aplicativo móvel.

---

## 4. Perfis e permissões

### 4.1 Perfis

| Perfil | Descrição |
|---|---|
| `regulador` | Opera leitos, solicitações, fila, transferências, altas e regulação externa |
| `coordenador_nir` | Coordena o NIR, indicadores, ocupação e bloqueios |
| `administrador` | Acesso total |
| `rh` | Cadastro de usuários e módulos |
| `medico` | Lê as informações do NIR |
| `enfermagem` | Lê as informações do NIR |
| `recepcionista` | Lê mapa, fila e bloqueios |
| `diretoria` | Somente leitura |

### 4.2 Matriz de capacidades

| Capacidade | Regulador | Coord. NIR | Médico | Enfermagem | Recepção |
|---|:---:|:---:|:---:|:---:|:---:|
| Ver mapa de leitos | ✅ | ✅ | ✅ | ✅ | ✅ |
| Registrar solicitação | ✅ | ✅ | ❌ | ❌ | ❌ |
| Gerenciar fila de espera | ✅ | ✅ | ❌ | ❌ | ❌ |
| Registrar transferência | ✅ | ✅ | ❌ | ❌ | ❌ |
| Registrar / concluir alta | ✅ | ✅ | ❌ | ❌ | ❌ |
| Bloquear / liberar leito | ✅ | ✅ | ❌ | ❌ | ❌ |
| Regulação externa | ✅ | ✅ | ❌ | ❌ | ❌ |
| Ver indicadores | ✅ | ✅ | ✅ | ✅ | ❌ |
| Emitir relatório A4 | ✅ | ✅ | ✅ | ✅ | ✅ |
| Prescrever medicamento | ❌ | ❌ | ✅ | ❌ | ❌ |
| Movimentar estoque | ❌ | ❌ | ❌ | ❌ | ❌ |

---

## 5. Fluxo de regulação

```text
Solicitação de vaga (PS, ambulatório, transferência)
   ↓
Análise e prioridade
   ↓
Fila de espera
   ↓
Reserva de leito
   ↓
Autorização / negativa
   ↓
Internação / transferência
   ↓
Acompanhamento
   ↓
Alta prevista
   ↓
Alta concluída e leito liberado
```

---

## 6. Telas do módulo

| Aba | Objetivo |
|---|---|
| Painel | Visão do dia, ocupação, fila, pendências e altas |
| Mapa de Leitos | Ocupação por ala, leitos livres e bloqueados |
| Solicitações | Pedidos de internação e vaga com prioridade |
| Fila de Espera | Pacientes aguardando vaga e tempo de espera |
| Transferências | Movimentação interna e externa |
| Altas | Altas previstas e liberação de leito |
| Regulação Externa | Registro manual de contato, vaga e resposta |
| Indicadores | Ocupação, espera e pendências |
| Configuração | Nome, cargo, unidade e orientações |

### 6.1 Painel

- taxa de ocupação;
- leitos livres;
- fila aguardando;
- transferências abertas;
- altas previstas;
- últimas solicitações e fila.

### 6.2 Mapa de Leitos

- total de leitos por ala (`Ala.leitos`);
- pacientes ativos por ala/leito (`Paciente.alaId`/`alaNome` + `leito`);
- leitos bloqueados;
- leitos livres calculados;
- busca por paciente;
- bloqueio de leito com motivo e período.

### 6.3 Solicitações

- paciente;
- tipo (internação eletiva, urgência, transferência interna/externa, vaga de UTI);
- origem (PS, ambulatório, transferência externa, eletiva, centro cirúrgico, UTI);
- prioridade (eletiva, prioritária, urgente);
- especialidade / motivo clínico;
- ala e leito sugeridos;
- status (pendente, em análise, leito reservado, autorizada, negada, cancelada);
- ações de reservar, autorizar, negar e excluir.

### 6.4 Fila de Espera

- paciente;
- tipo de vaga (enfermaria, apartamento, UTI, isolamento, berçário, observação);
- prioridade;
- data de entrada;
- tempo de espera em dias;
- status (aguardando, leito reservado, atendido, cancelado).

### 6.5 Transferências

- tipo (interna, externa);
- origem e destino;
- motivo;
- prioridade;
- status (solicitada, autorizada, em transporte, concluída, negada, cancelada);
- data da solicitação e da conclusão.

### 6.6 Altas

- paciente;
- tipo (hospitalar, transferência, administrativa, óbito);
- data prevista;
- status (prevista, confirmada, concluída, cancelada);
- resumo;
- ao concluir, o paciente é marcado como `Alta` e o leito é liberado.

### 6.7 Regulação Externa

- tipo (solicitação de vaga, recebimento de paciente, regulação de exame, de cirurgia);
- destino / unidade;
- origem;
- prioridade;
- status (pendente, em contato, vaga confirmada, negada, concluída, cancelada);
- justificativa / contato.

### 6.8 Indicadores

- taxa de ocupação;
- leitos livres e bloqueados;
- tempo médio de espera;
- solicitações abertas;
- fila aguardando;
- transferências abertas;
- regulação externa aberta;
- ocupação por ala.

---

## 7. Relatório A4

O relatório consolida:

- cabeçalho institucional (governo, secretaria, unidade, CNES, endereço, logo);
- resumo de leitos (total, ocupados, bloqueados, ocupação);
- ocupação por ala;
- fila de espera;
- transferências abertas;
- altas previstas;
- assinatura do regulador.

Impressão em A4 retrato, pronta para `window.print()`.

---

## 8. Modelo de dados

### 8.1 Tabelas novas

```text
NIRSolicitacao
NIRFila
NIRTransferencia
NIRAlta
NIRBloqueio
NIRRegulacaoExterna
```

### 8.2 Campos comuns

- `id` (TEXT, UUID);
- `paciente_id`, `paciente_nome`, `prontuario` (quando aplicável);
- `profissional`;
- `created_at`;
- `deleted_at`.

### 8.3 `NIRSolicitacao`

`origem`, `tipo`, `prioridade`, `especialidade`, `ala_solicitada`,
`leito_sugerido`, `status`, `data_solicitacao`, `motivo_negativa`,
`observacoes`.

### 8.4 `NIRFila`

`tipo_vaga`, `prioridade`, `status`, `data_entrada`, `observacoes`.

### 8.5 `NIRTransferencia`

`tipo`, `origem`, `destino`, `motivo`, `prioridade`, `status`,
`data_solicitacao`, `data_conclusao`, `observacoes`.

### 8.6 `NIRAlta`

`tipo`, `data_prevista`, `status`, `resumo`, `observacoes`.

### 8.7 `NIRBloqueio`

`ala_nome`, `leito`, `motivo`, `status`, `data_inicio`, `data_fim`,
`observacoes`.

### 8.8 `NIRRegulacaoExterna`

`tipo`, `destino`, `origem`, `prioridade`, `status`, `data_solicitacao`,
`data_resposta`, `justificativa`, `observacoes`.

### 8.9 Integração com leitos existentes

O mapa usa o modelo já existente:

- `Ala.leitos` (quantidade de leitos);
- `Paciente.alaId` / `ala_id` / `alaNome` e `Paciente.leito`;
- pacientes ativos = `deleted_at` vazio e `status` diferente de `Alta`.

---

## 9. Permissões PostgreSQL

### 9.1 Role

```sql
CREATE ROLE zorion_nir LOGIN PASSWORD 'TROQUE_SENHA_NIR';
```

### 9.2 Leitura

```sql
GRANT CONNECT ON DATABASE zorion TO zorion_nir;
GRANT USAGE ON SCHEMA public TO zorion_nir;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO zorion_nir;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_nir;
```

### 9.3 Escrita

```sql
GRANT INSERT, UPDATE, DELETE ON
  "NIRSolicitacao",
  "NIRFila",
  "NIRTransferencia",
  "NIRAlta",
  "NIRBloqueio",
  "NIRRegulacaoExterna"
  TO zorion_nir;

GRANT UPDATE ("status", "dataAlta") ON "Paciente" TO zorion_nir;
GRANT INSERT ON "Auditoria" TO zorion_nir;
```

### 9.4 Bloqueios

```sql
REVOKE INSERT, UPDATE, DELETE ON
  "Medicamento", "Lote", "Entrada", "Saida", "Inventario", "InventarioItem",
  "PrescricaoPaciente", "NotificacaoFarmacia", "Usuario"
  FROM zorion_nir;

REVOKE UPDATE ON "Paciente" FROM zorion_nir;
GRANT UPDATE ("status", "dataAlta") ON "Paciente" TO zorion_nir;
```

O NIR só altera `Paciente.status` e `Paciente.dataAlta`, para concluir a alta e
liberar o leito. Não altera cadastro, diagnóstico, prescrição ou estoque.

### 9.5 Leitura para as equipes

`zorion_medico`, `zorion_enfermagem`, `zorion_recepcao`, `zorion_diretoria` e
`zorion_rh` recebem `SELECT` nas tabelas `NIR*`, sem escrita.

Verificação: `database/security/verificar_permissoes_nir.sql`.

---

## 10. Integrações

### 10.1 RH

- perfis `regulador` e `coordenador_nir`;
- módulo `nir` liberado por perfil;
- equipe de Regulação (NIR) nas escalas.

### 10.2 Recepção e prontuário

- leitura de pacientes, alas e leitos;
- conclusão de alta atualiza `Paciente.status` e `Paciente.dataAlta`;
- sem escrita em prontuário clínico.

### 10.3 Chat interno

- canal `modulo_nir` ("NIR — Regulação");
- presença e mensagens por módulo.

---

## 11. Edição e infraestrutura

| Item | Valor |
|---|---|
| id | `nir` |
| Nome | ZORION NIR |
| Página inicial | `NIR` |
| Porta | `5184` |
| `dbUser` | `zorion_nir` |
| `moduleKey` | `nir` |
| Executável | `zorion-nir` |
| Identificador Tauri | `com.zorion.nir` |

Arquivos:

```text
src/pages/NIR.jsx
.env.nir
src-tauri/tauri.nir.conf.json
database/migrations/2026_11_30_nir.sql
database/security/verificar_permissoes_nir.sql
docs/MODULO_NIR.md
```

Scripts:

```json
"dev:nir": "vite --mode nir",
"build:nir": "vite build --mode nir",
"tauri:dev:nir": "tauri dev --config src-tauri/tauri.nir.conf.json",
"tauri:build:nir": "tauri build --config src-tauri/tauri.nir.conf.json"
```

---

## 12. Instalação do banco

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_11_30_nir.sql

psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/security/verificar_permissoes_nir.sql
```

A migração é idempotente e cria:

- tabelas `NIR*`;
- índices;
- role `zorion_nir` e grants;
- atualização restrita de `Paciente`;
- leitura para médico, enfermagem, recepção, diretoria e RH.

---

## 13. Critérios de aceite

1. Edição NIR abre na porta 5184.
2. Regulador autentica com o módulo `nir`.
3. Perfil sem módulo não acessa.
4. Menu não mostra estoque, prescrição ou usuários.
5. Mapa de leitos mostra ocupação por ala, bloqueios e livres.
6. Solicitações são registradas, reservadas, autorizadas e negadas.
7. Fila de espera calcula o tempo em dias.
8. Transferências internas e externas são registradas e concluídas.
9. Altas são registradas e, ao concluir, liberam o leito.
10. Bloqueios de leito podem ser criados e liberados.
11. Regulação externa é registrada manualmente.
12. Indicadores e relatório A4 são gerados e impressos.
13. NIR não escreve em estoque, prescrição, usuários ou cadastro clínico.
14. Build e testes passam.

---

## 14. Próximos passos

1. Homologar com a equipe de regulação.
2. Validar o mapa de leitos com a Recepção e a Enfermagem.
3. Definir os motivos de bloqueio e o tempo padrão de limpeza.
4. Evoluir para regulação de cirurgias / procedimentos.
5. Testar permissões com a role real.
6. Treinar a equipe e publicar a edição.
