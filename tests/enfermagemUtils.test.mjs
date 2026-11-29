import test from "node:test";
import assert from "node:assert/strict";

import {
  alertasDoSinal,
  calcularBalanco,
  numeroOuNaN,
  ultimoSinal,
} from "../src/utils/enfermagemUtils.js";

test("número vazio ou inválido vira NaN", () => {
  assert.ok(Number.isNaN(numeroOuNaN("")));
  assert.ok(Number.isNaN(numeroOuNaN(null)));
  assert.ok(Number.isNaN(numeroOuNaN("abc")));
  assert.equal(numeroOuNaN("37,8"), 37.8);
  assert.equal(numeroOuNaN(120), 120);
});

test("sinais normais não geram alerta", () => {
  assert.deepEqual(
    alertasDoSinal({
      pressao_arterial: "120/80",
      frequencia_cardiaca: "80",
      temperatura: "36.5",
      saturacao_o2: "98",
      glicemia_capilar: "100",
      dor_eva: 2,
    }),
    []
  );
});

test("sinais alterados geram alertas", () => {
  const alertas = alertasDoSinal({
    pressao_arterial: "170/100",
    frequencia_cardiaca: "120",
    temperatura: "38.5",
    saturacao_o2: "88",
    glicemia_capilar: "300",
    dor_eva: 9,
  });
  assert.ok(alertas.includes("Febre"));
  assert.ok(alertas.includes("Taquicardia"));
  assert.ok(alertas.includes("SatO₂ baixa"));
  assert.ok(alertas.includes("PA alterada"));
  assert.ok(alertas.includes("Hiperglicemia"));
  assert.ok(alertas.includes("Dor intensa"));
});

test("campos vazios não geram falso alerta", () => {
  assert.deepEqual(
    alertasDoSinal({
      pressao_arterial: "",
      frequencia_cardiaca: "",
      temperatura: "",
      saturacao_o2: "",
      glicemia_capilar: "",
      dor_eva: "",
    }),
    []
  );
});

test("balanço hídrico calcula entradas, saídas e saldo", () => {
  const resumo = calcularBalanco([
    { tipo: "entrada", volume_ml: 500 },
    { tipo: "entrada", volume_ml: 250 },
    { tipo: "saida", volume_ml: 300 },
    { tipo: "saida", volume_ml: 100 },
  ]);
  assert.equal(resumo.entradas, 750);
  assert.equal(resumo.saidas, 400);
  assert.equal(resumo.saldo, 350);
});

test("último sinal do paciente", () => {
  const sinais = [
    { paciente_id: "1", data_hora: "2026-11-29T08:00:00", id: "a" },
    { paciente_id: "1", data_hora: "2026-11-29T12:00:00", id: "b" },
    { paciente_id: "2", data_hora: "2026-11-29T13:00:00", id: "c" },
    { paciente_id: "1", data_hora: "2026-11-29T14:00:00", id: "d", deleted_at: "x" },
  ];
  assert.equal(ultimoSinal(sinais, "1").id, "b");
  assert.equal(ultimoSinal(sinais, "3"), undefined);
});
