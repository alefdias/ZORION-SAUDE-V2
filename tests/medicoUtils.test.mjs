import test from "node:test";
import assert from "node:assert/strict";

import {
  addDaysISO,
  classificarCobertura,
  coberturaDoPaciente,
  diasEntre,
  doseDiaria,
  dosesDaPrescricao,
  formatLocalDate,
  hojeISO,
  quantidadeParaDias,
  tipoDoCiclo,
} from "../src/utils/medicoUtils.js";

import {
  classeDoTipo,
  contarNotificacoes,
  normalizarNotificacao,
  normalizarStatus,
  notificacaoPendente,
} from "../src/utils/notificacaoUtils.js";

import {
  formatarCodigoMedicamento,
  numeroCodigoMedicamento,
} from "../src/utils/medicamentoUtils.js";

test("código do medicamento exibe apenas o número", () => {
  assert.equal(formatarCodigoMedicamento("MED-0001"), "0001");
  assert.equal(formatarCodigoMedicamento("0001"), "0001");
  assert.equal(formatarCodigoMedicamento("5001"), "5001");
  assert.equal(formatarCodigoMedicamento(""), "");
  assert.equal(formatarCodigoMedicamento(null), "");
});

test("número do código aceita formato novo e legado", () => {
  assert.equal(numeroCodigoMedicamento("MED-5001"), 5001);
  assert.equal(numeroCodigoMedicamento("5001"), 5001);
  assert.equal(numeroCodigoMedicamento("abc"), 0);
});

test("dose diária pelos campos legados", () => {
  const prescricao = { dose06: 0, dose08: 1, dose14: 1, dose22: 2 };
  assert.equal(doseDiaria(prescricao), 4);
});

test("dose diária pelo JSON de horários", () => {
  const prescricao = {
    dose_por_horario: JSON.stringify([
      { hora: "08:00", dose: 1, unidade: "comp" },
      { hora: "20:00", dose: 0.5, unidade: "comp" },
    ]),
    dose08: 99,
  };
  assert.equal(doseDiaria(prescricao), 1.5);
});

test("dose diária usa totalDiario quando não há horários", () => {
  assert.equal(doseDiaria({ totalDiario: 3 }), 3);
});

test("doses ignora horários com dose zero", () => {
  const doses = dosesDaPrescricao({ dose08: 0, dose14: 2, dose22: 0 });
  assert.deepEqual(doses, [{ hora: "14:00", dose: 2 }]);
});

test("quantidade arredonda para cima", () => {
  assert.equal(quantidadeParaDias({ dose08: 1, dose14: 1 }, 8), 16);
  assert.equal(quantidadeParaDias({ dose08: 0.5 }, 15), 8);
  assert.equal(quantidadeParaDias({ dose08: 1 }, 1), 1);
});

test("líquidos dispensam sempre frascos fechados inteiros", () => {
  const gotas = {
    medicamentoNome: "Dexclorfeniramina",
    apresentacao: "FRASCO 100 ML",
    unidade_dose: "gotas",
    dose08: 20,
    dose14: 20,
  };
  // Padrão: 1 frasco, independentemente da posologia em gotas/mL.
  assert.equal(quantidadeParaDias(gotas, 8), 1);
  // Médico pode aumentar a quantidade manualmente.
  assert.equal(quantidadeParaDias({ ...gotas, frascos_dispensa: 2 }, 8), 2);
  // Nunca fração de frasco.
  assert.equal(quantidadeParaDias({ ...gotas, frascos_dispensa: 3.9 }, 15), 3);
});

test("dispensação de frasco inteiro não depende da posologia", () => {
  assert.equal(
    quantidadeParaDias({ medicamentoNome: "Óleo Mineral", apresentacao: "FRASCO 100 ML" }, 8),
    1
  );
});

test("colírio/tópico dispensa 1 embalagem por ciclo", () => {
  assert.equal(
    quantidadeParaDias({ medicamentoNome: "Colírio", apresentacao: "FRASCO 5 ML" }, 8),
    1
  );
});

test("calculatePrescQtdParaDias usa frascos inteiros em prescrições líquidas", async () => {
  const { calculatePrescQtdParaDias } = await import("../src/utils/prescricaoUtils.js");
  const gotas = {
    medicamentoNome: "Dexclorfeniramina",
    apresentacao: "FRASCO 100 ML",
    unidade_dose: "gotas",
    dose08: 20,
    totalDiario: 20,
  };
  assert.equal(calculatePrescQtdParaDias(gotas, 8), 1);
  assert.equal(calculatePrescQtdParaDias({ ...gotas, frascos_dispensa: 2 }, 15), 2);
});

test("tipo do ciclo", () => {
  assert.equal(tipoDoCiclo(8), "padrao_8");
  assert.equal(tipoDoCiclo(15), "estendido_15");
  assert.equal(tipoDoCiclo(21), "personalizado");
  assert.equal(tipoDoCiclo(8, true), "complemento");
});

test("soma de datas atravessa mês e ano", () => {
  assert.equal(addDaysISO("2026-01-31", 1), "2026-02-01");
  assert.equal(addDaysISO("2026-12-31", 1), "2027-01-01");
  assert.equal(addDaysISO("2026-03-01", -1), "2026-02-28");
});

test("diferença entre datas", () => {
  assert.equal(diasEntre("2026-11-01", "2026-11-15"), 14);
  assert.equal(diasEntre("2026-11-15", "2026-11-01"), -14);
});

test("cobertura do paciente", () => {
  assert.equal(coberturaDoPaciente({ ciclo_coberto_ate: "2026-12-01T10:00:00" }), "2026-12-01");
  assert.equal(coberturaDoPaciente({}), null);
});

test("classificação da cobertura", () => {
  const hoje = hojeISO();
  assert.equal(classificarCobertura({}).nivel, "sem");
  assert.equal(
    classificarCobertura({ ciclo_coberto_ate: addDaysISO(hoje, -1) }).nivel,
    "vencida"
  );
  assert.equal(
    classificarCobertura({ ciclo_coberto_ate: hoje }).nivel,
    "critica"
  );
  assert.equal(
    classificarCobertura({ ciclo_coberto_ate: addDaysISO(hoje, 2) }).nivel,
    "critica"
  );
  assert.equal(
    classificarCobertura({ ciclo_coberto_ate: addDaysISO(hoje, 5) }).nivel,
    "atencao"
  );
  assert.equal(
    classificarCobertura({ ciclo_coberto_ate: addDaysISO(hoje, 10) }).nivel,
    "ok"
  );
});

test("normalização de notificação aceita camelCase e snake_case", () => {
  const a = normalizarNotificacao({
    pacienteNome: "Ana",
    medicamentoNome: "Dipirona",
    status: "Atendido",
    tipo: "Prescrição suspensa",
  });
  assert.equal(a.pacienteNome, "Ana");
  assert.equal(a.medicamentoNome, "Dipirona");
  assert.equal(a.status, "Resolvida");

  const b = normalizarNotificacao({
    paciente_nome: "Bruno",
    medicamento_nome: "Omeprazol",
    status: "Pendente",
    tipo: "ALTERAÇÃO",
  });
  assert.equal(b.pacienteNome, "Bruno");
  assert.equal(b.medicamentoNome, "Omeprazol");
  assert.equal(notificacaoPendente(b), true);
  assert.equal(classeDoTipo(b.tipo), "alteracao");
});

test("normalização de status", () => {
  assert.equal(normalizarStatus("Pendente"), "Pendente");
  assert.equal(normalizarStatus("em análise"), "Em análise");
  assert.equal(normalizarStatus("atendida"), "Resolvida");
  assert.equal(normalizarStatus("cancelado"), "Cancelada");
  assert.equal(normalizarStatus(null), "Pendente");
});

test("contagem de notificações", () => {
  const resumo = contarNotificacoes([
    { status: "Pendente", prioridade: "Alta", tipo: "Prescrição suspensa" },
    { status: "Pendente", prioridade: "Normal", tipo: "Nova prescrição" },
    { status: "Resolvida", tipo: "Prescrição alterada" },
    { status: "Pendente", tipo: "Prescrição alterada", deleted_at: "2026-01-01" },
  ]);
  assert.equal(resumo.total, 3);
  assert.equal(resumo.pendentes, 2);
  assert.equal(resumo.urgentes, 1);
  assert.equal(resumo.porTipo.suspensao, 1);
  assert.equal(resumo.porTipo.nova, 1);
});

test("formatLocalDate não desloca o dia para UTC", () => {
  // Datas locais construídas explicitamente: em UTC-3, o toISOString() do
  // mesmo instante devolveria o dia seguinte depois das 21h.
  assert.equal(formatLocalDate(new Date(2026, 0, 15)), "2026-01-15");
  assert.equal(formatLocalDate(new Date(2026, 0, 15, 23, 30)), "2026-01-15");
  assert.equal(formatLocalDate(new Date(2026, 11, 31, 22, 0)), "2026-12-31");
  assert.equal(formatLocalDate(new Date(2026, 0, 1, 0, 5)), "2026-01-01");
});
