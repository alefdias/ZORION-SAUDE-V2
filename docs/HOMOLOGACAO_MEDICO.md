# Homologação — Módulo Médico ZORION v2

**Versão:** 3.3.0
**Data:** 28/11/2026

---

## 1. Pré-requisitos

- PostgreSQL com o schema do ZORION aplicado.
- Usuários por edição criados com `database/security/00_criar_usuarios_edicoes.sql`.
- Migração do módulo médico aplicada.
- Node.js 20+ e dependências instaladas (`npm ci`).

## 2. Aplicar a migração

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_11_28_modulo_medico.sql
```

Resultado esperado:

- tabelas `PrescricaoCiclo` e `PrescricaoEvento` criadas;
- colunas clínicas adicionadas em `PrescricaoPaciente`;
- grants do `zorion_medico` aplicados;
- escrita clínica da Satélite restrita.

## 3. Testes automáticos

```bash
npm run test:medico
```

Esperado: **13 testes aprovados, 0 falhas**.

Cobrem:

- dose diária por campos legados e por JSON;
- quantidade por dias com arredondamento;
- tipos de ciclo 8/15/personalizado/complemento;
- soma e diferença de datas;
- classificação de cobertura (sem, vencida, crítica, atenção, ok);
- normalização de notificações e status;
- contagem de pendentes e urgentes.

## 4. Verificação de permissões

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/security/verificar_permissoes_medico.sql
```

Esperado: **todas as linhas com `OK`**, incluindo:

- médico insere/atualiza prescrição;
- médico **não** insere medicamento, lote, saída ou usuário;
- médico escreve prontuário e eventos;
- médico lê ciclos, mas não os insere;
- Satélite não altera dose nem medicamento;
- Satélite atualiza cobertura e insere ciclo;
- índice de ciclo ativo existe.

## 5. Roteiro manual — Médico

1. Abrir `npm run tauri:dev:medico` (porta 5178).
2. Entrar com usuário `perfil = medico` e CRM.
3. Confirmar que o menu não mostra estoque, compras, usuários ou farmácia.
4. Abrir um paciente e conferir o prontuário em abas.
5. Criar prescrição com dois horários e dose diária > 0.
6. Confirmar que a prescrição aparece como `Ativa`.
7. Alterar a prescrição com motivo obrigatório.
8. Confirmar que a antiga virou `Substituida` e a nova está `Ativa`.
9. Suspender a prescrição com motivo.
10. Reativar a prescrição pelo histórico.
11. Registrar evolução, exame, alergia e documento.
12. Imprimir a receita e conferir nome, CRM, itens e assinatura.

## 6. Roteiro manual — Farmácia Satélite

1. Abrir a edição Satélite.
2. Confirmar que **não existe** botão de nova prescrição, adicionar medicação, alterar ou suspender.
3. Abrir o prontuário do paciente e conferir o banner de somente leitura.
4. Clicar em **Programar Ciclo**.
5. Escolher **8 dias** e confirmar a prévia de quantidade.
6. Confirmar a separação e a baixa.
7. Conferir a cobertura atualizada no paciente.
8. Repetir com **15 dias**.
9. Repetir com **personalizado** (ex.: 21 dias).
10. Testar personalizado acima de 30 dias sem justificativa: deve bloquear.
11. Testar complemento a partir da cobertura existente.
12. Confirmar que o ciclo aparece em `PrescricaoCiclo`.
13. Confirmar que o médico vê o ciclo na aba **Dispensação**.

## 7. Roteiro manual — Estoque e segurança

1. Com o usuário médico, tentar qualquer ação de estoque: não deve existir na UI.
2. Com o usuário Satélite, tentar alterar dose por SQL: deve ser negado.
3. Confirmar que a Satélite ainda consegue dar baixa e atualizar cobertura.
4. Confirmar que o médico não consegue inserir em `Medicamento`, `Lote`, `Saida` ou `Usuario`.

## 8. Build

```bash
npm run build:medico
npm run build:central
npm run build:satelite
```

Esperado: três builds concluídos sem erro.

## 9. Critério de aprovação

- 13 testes unitários aprovados.
- Verificação de permissões toda `OK`.
- Roteiros médico e Satélite concluídos.
- Builds aprovados.
- Nenhuma ação de prescrição disponível na Satélite.
- Nenhuma ação de estoque disponível no Médico.
