import test from "node:test";
import assert from "node:assert/strict";

import {
  parseQuantidadeDose,
  extrairGradePrescricaoVigente,
  calcularHashPrescricao,
  analisarPendenciasSeparacao,
  escapeHtml,
  getLocalDateString,
  getLocalTimeString,
} from "../src/utils/separacaoUtils.js";
import {
  interpretarCodigoEtiqueta,
  gerarCodigoBaseAleatorio,
} from "../src/utils/etiquetadoraUtils.js";

test("parseQuantidadeDose trata inteiros, fracionados e vazios", () => {
  assert.equal(parseQuantidadeDose("2"), 2);
  assert.equal(parseQuantidadeDose("0,5"), 1);
  assert.equal(parseQuantidadeDose("1.5 cp"), 2);
  assert.equal(parseQuantidadeDose("0"), 0);
  assert.equal(parseQuantidadeDose("-"), 0);
  assert.equal(parseQuantidadeDose(""), 0);
  assert.equal(parseQuantidadeDose(null), 0);
});

test("extrairGradePrescricaoVigente soma prescrições do mesmo medicamento por horário", () => {
  const meds = new Map([
    ["m1", { id: "m1", nome: "Sertralina", concentracao: "50MG", codigo_base: "3361" }],
    ["m2", { id: "m2", nome: "Haloperidol", concentracao: "5MG", codigo_base: "4481" }],
  ]);
  const grade = extrairGradePrescricaoVigente(
    [
      { id: "p1", medicamentoId: "m1", dose08: "1", dose14: "0", dose22: "0", dose06: "0" },
      { id: "p2", medicamentoId: "m1", dose08: "1", dose14: "1", dose22: "0", dose06: "0" },
      { id: "p3", medicamentoId: "m2", dose08: "1", dose14: "0", dose22: "1", dose06: "0" },
    ],
    meds
  );

  const sertralina = grade.find((g) => g.medicamento_id === "m1");
  assert.equal(sertralina.horarios["08h"], 2);
  assert.equal(sertralina.horarios["14h"], 1);
  assert.equal(sertralina.total, 3);
  assert.equal(sertralina.codigo_base, "3361");
});

test("analisarPendenciasSeparacao detecta inclusão por alteração (2-0-0-0 -> 2-1-0-0)", () => {
  const snap = [
    { medicamento_id: "m1", medicamento_nome: "Sertralina", codigo_base: "3361", horarios: { "08h": 2, "14h": 0, "22h": 0, "06h": 0 }, total: 2 },
  ];
  const vigente = [
    { medicamento_id: "m1", medicamento_nome: "Sertralina", codigo_base: "3361", horarios: { "08h": 2, "14h": 1, "22h": 0, "06h": 0 }, total: 3 },
  ];
  const bipadas = [
    { medicamento_id: "m1", horario: "08h", etiqueta_codigo: "3361-0001", situacao: "separada" },
    { medicamento_id: "m1", horario: "08h", etiqueta_codigo: "3361-0002", situacao: "separada" },
  ];

  const res = analisarPendenciasSeparacao({ gradeVigente: vigente, snapshotAnterior: snap, unidadesSeparadas: bipadas });
  assert.equal(res.prescricaoAlterada, true);
  assert.equal(res.totalInclusoes, 1);
  assert.equal(res.totalRetiradas, 0);
  assert.equal(res.inclusoes[0].horario, "14h");
  assert.equal(res.inclusoes[0].ehAlteracao, true);
});

test("analisarPendenciasSeparacao detecta retirada por redução de dose e medicamento removido", () => {
  const snap = [
    { medicamento_id: "m1", medicamento_nome: "Sertralina", codigo_base: "3361", horarios: { "08h": 2, "14h": 0, "22h": 0, "06h": 0 }, total: 2 },
    { medicamento_id: "m2", medicamento_nome: "Losartana", codigo_base: "4481", horarios: { "08h": 1, "14h": 0, "22h": 0, "06h": 0 }, total: 1 },
  ];
  const vigente = [
    { medicamento_id: "m1", medicamento_nome: "Sertralina", codigo_base: "3361", horarios: { "08h": 1, "14h": 0, "22h": 0, "06h": 0 }, total: 1 },
  ];
  const bipadas = [
    { medicamento_id: "m1", medicamento_nome: "Sertralina", horario: "08h", etiqueta_codigo: "3361-0001", situacao: "separada" },
    { medicamento_id: "m1", medicamento_nome: "Sertralina", horario: "08h", etiqueta_codigo: "3361-0002", situacao: "separada" },
    { medicamento_id: "m2", medicamento_nome: "Losartana", horario: "08h", etiqueta_codigo: "4481-0001", situacao: "separada" },
  ];

  const res = analisarPendenciasSeparacao({ gradeVigente: vigente, snapshotAnterior: snap, unidadesSeparadas: bipadas });
  assert.equal(res.prescricaoAlterada, true);
  assert.equal(res.totalRetiradas, 2);
  assert.equal(res.totalInclusoes, 0);
});

test("analisarPendenciasSeparacao detecta troca de horário (08h -> 14h)", () => {
  const snap = [
    { medicamento_id: "m1", medicamento_nome: "Haloperidol", codigo_base: "4481", horarios: { "08h": 1, "14h": 0, "22h": 0, "06h": 0 }, total: 1 },
  ];
  const vigente = [
    { medicamento_id: "m1", medicamento_nome: "Haloperidol", codigo_base: "4481", horarios: { "08h": 0, "14h": 1, "22h": 0, "06h": 0 }, total: 1 },
  ];
  const bipadas = [
    { medicamento_id: "m1", medicamento_nome: "Haloperidol", horario: "08h", etiqueta_codigo: "4481-0001", situacao: "separada" },
  ];

  const res = analisarPendenciasSeparacao({ gradeVigente: vigente, snapshotAnterior: snap, unidadesSeparadas: bipadas });
  assert.equal(res.prescricaoAlterada, true);
  assert.equal(res.totalRetiradas, 1);
  assert.equal(res.totalInclusoes, 1);
  assert.equal(res.retiradas[0].horario, "08h");
  assert.equal(res.inclusoes[0].horario, "14h");
});

test("interpretarCodigoEtiqueta aceita formato novo e legado e gera base aleatória única", () => {
  assert.deepEqual(interpretarCodigoEtiqueta("3361-0001"), { codigo: "3361-0001", codigoBase: "3361", sequencial: 1 });
  assert.deepEqual(interpretarCodigoEtiqueta("123+005"), { codigo: "123+005", codigoBase: "0123", sequencial: 5 });
  assert.equal(interpretarCodigoEtiqueta("invalido"), null);

  const base = gerarCodigoBaseAleatorio(["3361", "4481"]);
  assert.match(base, /^\d{4}$/);
  assert.notEqual(base, "3361");
  assert.notEqual(base, "4481");
});

test("escapeHtml e formatação de data/hora local", () => {
  assert.equal(escapeHtml('<script>"x"</script>'), "&lt;script&gt;&quot;x&quot;&lt;/script&gt;");
  const dt = new Date(2026, 11, 7, 23, 15, 4);
  assert.equal(getLocalDateString(dt), "2026-12-07");
  assert.equal(getLocalTimeString(dt), "23:15:04");
  assert.equal(typeof calcularHashPrescricao([]), "string");
});

