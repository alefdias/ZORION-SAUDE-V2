import { test } from "node:test";
import assert from "node:assert/strict";

import {
  ehErroDeSchema,
  mensagemErroSchemaTabela,
} from "../src/utils/dbErros.js";

test("reconhece código 42703 (coluna ausente)", () => {
  assert.equal(
    ehErroDeSchema('Execute falhou: db error: ERROR: column "situacao" does not exist (42703)'),
    true
  );
});

test("reconhece código 42P01 (tabela ausente)", () => {
  assert.equal(
    ehErroDeSchema(
      'Execute falhou: db error: ERROR: relation "MedicamentoEtiqueta" does not exist (42P01)'
    ),
    true
  );
});

test("reconhece mensagens em português", () => {
  assert.equal(ehErroDeSchema("ERRO: a coluna não existe"), true);
});

test("aceita Error com propriedade message", () => {
  assert.equal(
    ehErroDeSchema(new Error('column "usuario_id" of relation "MedicamentoEtiqueta" does not exist')),
    true
  );
});

test("não confunde erro de rede/permissão com erro de schema", () => {
  assert.equal(ehErroDeSchema("Conexão falhou: timeout"), false);
  assert.equal(ehErroDeSchema("permission denied for table MedicamentoEtiqueta"), false);
  assert.equal(ehErroDeSchema(""), false);
  assert.equal(ehErroDeSchema(null), false);
  assert.equal(ehErroDeSchema(undefined), false);
});

test("mensagem amigável cita tabela, causa e migração", () => {
  const mensagem = mensagemErroSchemaTabela(
    "MedicamentoEtiqueta",
    'Execute falhou: ERROR: column "situacao" does not exist'
  );
  assert.match(mensagem, /MedicamentoEtiqueta/);
  assert.match(mensagem, /situacao/);
  assert.match(mensagem, /migrations/);
  assert.doesNotMatch(mensagem, /Execute falhou/);
});
