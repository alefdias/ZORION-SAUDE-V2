# Enfermagem — ZORION v2

**Versão:** 3.3.0
**Data:** 29/11/2026
**Status:** 🚧 Em construção — funcionalidades principais implementadas
**Edição:** `enfermagem`
**Executável:** `zorion-enfermagem`
**Porta:** 5181

---

## 1. Objetivo

Dar à equipe de enfermagem um módulo próprio para:

- checar medicações à beira-leito;
- registrar sinais vitais;
- controlar balanço hídrico;
- executar cuidados prescritos pelo enfermeiro;
- registrar anotações e evolução de enfermagem;
- fazer a passagem de plantão.

A enfermagem **não prescreve medicamentos**, **não altera a prescrição médica** e
**não movimenta estoque**.

Todos os registros ficam vinculados ao paciente e aparecem também no prontuário
médico, em modo somente leitura, para o médico acompanhar a assistência.

---

## 2. Perfis

### Enfermeiro
- Acessa somente a edição Enfermagem.
- Nível `gerenciar`.
- Pode:
  - checar medicações;
  - registrar sinais vitais;
  - registrar balanço hídrico;
  - **prescrever cuidados de enfermagem**;
  - realizar cuidados;
  - registrar anotações e evolução;
  - registrar passagem de plantão;
  - supervisionar a equipe.

### Técnico de Enfermagem
- Acessa somente a edição Enfermagem.
- Nível `operar`.
- Pode:
  - checar medicações;
  - registrar sinais vitais;
  - registrar balanço hídrico;
  - realizar cuidados prescritos pelo enfermeiro;
  - registrar anotações;
  - registrar passagem de plantão.

Não pode prescrever cuidados.

---

## 3. Painel

Mostra:

- pacientes ativos;
- medicações pendentes;
- medicações atrasadas;
- cuidados ativos;
- anotações;
- pendências de medicação por paciente;
- últimos sinais vitais com alertas;
- última passagem de plantão.

Cores de alerta:

- **verde:** sem alteração;
- **amarelo:** pendente;
- **vermelho:** atrasado ou sinal alterado.

---

## 4. Pacientes

- Lista de pacientes internados.
- Busca por nome, prontuário, ala ou leito.
- Exibe:
  - ala e leito;
  - últimos sinais vitais;
  - alertas;
  - quantidade de medicações pendentes.
- Ação **Abrir** leva para a checagem do paciente.

---

## 5. Checagem de medicações

Para cada prescrição médica ativa:

- lista os horários do dia;
- mostra dose, via e esquema;
- mostra status:
  - pendente;
  - administrado;
  - não administrado;
  - adiado;
  - atrasado.

Ao checar, registra:

- horário previsto;
- horário administrado;
- status;
- motivo quando não administrado ou adiado;
- lote utilizado;
- observações;
- profissional, COREN e cargo;
- data de referência.

Regra: um registro por prescrição, horário e dia.

---

## 6. Sinais vitais

Campos:

- pressão arterial;
- frequência cardíaca;
- frequência respiratória;
- temperatura;
- saturação de oxigênio;
- glicemia capilar;
- dor (EVA 0–10);
- observação.

Alertas automáticos:

- febre ou hipotermia;
- taquicardia ou bradicardia;
- saturação baixa;
- pressão alterada;
- hiperglicemia ou hipoglicemia;
- dor intensa.

Histórico ordenado por data/hora com profissional responsável.

---

## 7. Balanço hídrico

Entradas:

- soro venoso;
- dieta oral;
- dieta enteral;
- medicamentos.

Saídas:

- diurese;
- dreno;
- vômito;
- evacuação.

Cada registro tem:

- tipo;
- categoria;
- volume em mL;
- observação;
- profissional;
- data/hora.

Resumo do dia:

- total de entradas;
- total de saídas;
- saldo.

---

## 8. Cuidados de enfermagem

### Enfermeiro
- prescreve o cuidado:
  - descrição;
  - frequência;
  - horários;
  - data de início;
  - data de fim.
- acompanha a execução.

### Técnico
- visualiza os cuidados ativos;
- realiza a checagem por horário.

Exemplos:

- mudança de decúbito;
- curativo;
- higiene;
- administração de dieta;
- controle de glicemia;
- aspiração;
- sinais vitais seriados.

---

## 9. Anotações e evolução

Tipos:

- Anotação de Enfermagem;
- Intercorrência;
- Evolução de Enfermagem.

Cada anotação guarda:

- texto;
- tipo;
- paciente;
- profissional;
- COREN;
- cargo;
- data/hora.

---

## 9.1 Carrinho de Parada — parte Enfermagem

A parte de enfermagem do Carrinho foi movida para dentro da edição Enfermagem,
no menu **Carrinho de Parada** (`EnfermagemCarrinho`).

Inclui:

- checagem diária do lacre;
- checagem mensal completa;
- abertura do carrinho em emergência;
- registro do paciente, leito e prontuário;
- itens consumidos;
- teste de desfibrilador e bateria;
- impressão da checagem;
- histórico de lacres e inconsistências.

A enfermagem **não altera estoque**. A reposição e a movimentação física do
carrinho continuam na Farmácia Satélite.

## 10. Passagem de plantão

Registro por:

- ala;
- turno: Diurno ou Noturno;
- data do plantão;
- responsável;
- COREN;
- resumo geral;
- intercorrências;
- altas e transferências;
- óbitos.

Histórico ordenado por data.

---

## 10.1 Integração com o prontuário médico

No prontuário do médico foram adicionadas as abas:

- **Sinais Vitais** — todos os registros da enfermagem com alertas.
- **Balanço Hídrico** — entradas, saídas e saldo.
- **Cuidados Enf.** — cuidados prescritos e checagens.
- **Anotações Enf.** — anotações, intercorrências e evolução de enfermagem.

O **Resumo** do prontuário também mostra:

- último sinal vital com alertas;
- balanço do dia;
- quantidade de cuidados ativos;
- última anotação de enfermagem.

O médico e a farmácia têm acesso somente leitura. Quem escreve é a equipe de
enfermagem.

## 11. Banco de dados

Tabelas usadas:

- `EnfermagemChecagem`
- `EnfermagemSinalVital`
- `EnfermagemBalancoHidrico`
- `EnfermagemPrescricaoCuidado`
- `EnfermagemChecagemCuidado`
- `EnfermagemAnotacao`
- `EnfermagemPassagemPlantao`

Migração:

```bash
psql -h IP -U postgres -d BANCO \
  -f database/migrations/2026_11_29_enfermagem.sql
```

A migração:

- cria `zorion_enfermagem`;
- libera as tabelas assistenciais;
- cria índices;
- bloqueia estoque, prescrição médica, pacientes e usuários.

---

## 12. Permissões

`zorion_enfermagem`:

- SELECT em todas as tabelas;
- INSERT/UPDATE/DELETE nas tabelas de enfermagem;
- INSERT em auditoria;
- **sem** escrita em:
  - `Medicamento`
  - `Lote`
  - `Entrada`
  - `Saida`
  - `Inventario`
  - `PrescricaoPaciente`
  - `NotificacaoFarmacia`
  - `Usuario`
  - `Paciente`

---

## 13. O que não entra agora

- Parte Farmácia do Carrinho (fica na Satélite).
- Prescrição médica.
- Alteração de dose ou horário.
- Movimentação de estoque.
- Gestão de usuários.
- Faturamento.

---

## 14. O que falta

- homologação com a equipe de enfermagem;
- integração com as escalas do RH;
- protocolos assistenciais;
- impressão da passagem de plantão;
- relatórios de produtividade;
- testes de permissão com as roles reais;
- treinamento da equipe;
- homologação do Carrinho de Parada dentro da Enfermagem.
