import test from "node:test";
import assert from "node:assert/strict";

import {
  isPrescricaoAtiva,
  isPrescricaoDoPaciente,
} from "../src/utils/prescricaoUtils.js";

const HOJE = "2026-12-08";

test("status aceitos como ativos", () => {
  assert.equal(isPrescricaoAtiva({ status: "Ativa" }, HOJE), true);
  assert.equal(isPrescricaoAtiva({ status: "ativo" }, HOJE), true);
  assert.equal(isPrescricaoAtiva({ status: "Em andamento" }, HOJE), true);
  // Sem status definido assume Ativa (compatibilidade com registros antigos)
  assert.equal(isPrescricaoAtiva({}, HOJE), true);
});

test("status inativos ficam de fora", () => {
  assert.equal(isPrescricaoAtiva({ status: "Suspensa" }, HOJE), false);
  assert.equal(isPrescricaoAtiva({ status: "Cancelada" }, HOJE), false);
  assert.equal(isPrescricaoAtiva({ status: "Concluída" }, HOJE), false);
  assert.equal(isPrescricaoAtiva(null, HOJE), false);
});

test("prescrição com início futuro ainda não está ativa", () => {
  assert.equal(
    isPrescricaoAtiva({ status: "Ativa", dataInicio: "2026-12-09" }, HOJE),
    false
  );
  // Aceita snake_case também
  assert.equal(
    isPrescricaoAtiva({ status: "Ativa", data_inicio: "2026-12-09" }, HOJE),
    false
  );
});

test("prescrição que começa hoje está ativa", () => {
  assert.equal(
    isPrescricaoAtiva({ status: "Ativa", dataInicio: HOJE }, HOJE),
    true
  );
  // Ignora a parte de hora quando vier um timestamp ISO
  assert.equal(
    isPrescricaoAtiva(
      { status: "Ativa", dataInicio: "2026-12-08T10:30:00.000Z" },
      HOJE
    ),
    true
  );
});

test("prescrição com fim no passado fica inativa", () => {
  assert.equal(
    isPrescricaoAtiva({ status: "Ativa", dataFim: "2026-12-07" }, HOJE),
    false
  );
});

test("prescrição que termina hoje continua ativa", () => {
  assert.equal(
    isPrescricaoAtiva({ status: "Ativa", dataFim: HOJE }, HOJE),
    true
  );
});

test("vínculo da prescrição com o paciente", () => {
  assert.equal(
    isPrescricaoDoPaciente({ pacienteId: "p1" }, { id: "p1" }),
    true
  );
  assert.equal(
    isPrescricaoDoPaciente(
      { prontuario: "123" },
      { id: "p2", prontuario: "123" }
    ),
    true
  );
  assert.equal(
    isPrescricaoDoPaciente({ pacienteId: "p1" }, { id: "p2" }),
    false
  );
  assert.equal(isPrescricaoDoPaciente(null, { id: "p1" }), false);
});
