import test from "node:test";
import assert from "node:assert/strict";

import {
  chaveEscala,
  datasDoPeriodo,
  detectarConflitos,
  diaDaSemanaCurto,
  equipeDoFuncionario,
  equipeDoPerfil,
  formatarDataCurta,
  formatarPeriodo,
  funcionariosDaEquipe,
  resumoEscala,
  turnoInfo,
} from "../src/utils/escalaUtils.js";

test("equipe por perfil", () => {
  assert.equal(equipeDoPerfil("enfermeiro"), "enfermagem");
  assert.equal(equipeDoPerfil("tecnico_enfermagem"), "enfermagem");
  assert.equal(equipeDoPerfil("farmaceutico"), "farmacia");
  assert.equal(equipeDoPerfil("auxiliar_farmacia"), "farmacia");
  assert.equal(equipeDoPerfil("responsavel_tecnico"), "farmacia");
  assert.equal(equipeDoPerfil("medico"), "medica");
  assert.equal(equipeDoPerfil("gestor"), "administrativo");
  assert.equal(equipeDoPerfil("coordenador"), "administrativo");
  assert.equal(equipeDoPerfil("rh"), "administrativo");
});

test("equipe do funcionário respeita o campo equipe", () => {
  assert.equal(
    equipeDoFuncionario({ equipe: "farmacia", perfil: "enfermeiro" }),
    "farmacia"
  );
  assert.equal(equipeDoFuncionario({ perfil: "enfermeiro" }), "enfermagem");
});

test("filtro de funcionários por equipe", () => {
  const usuarios = [
    { id: "1", nome: "Ana", perfil: "enfermeiro" },
    { id: "2", nome: "Bia", perfil: "tecnico_enfermagem" },
    { id: "3", nome: "Caio", perfil: "farmaceutico" },
    { id: "4", nome: "Duda", perfil: "auxiliar_farmacia" },
  ];
  assert.equal(funcionariosDaEquipe(usuarios, "enfermagem").length, 2);
  assert.equal(funcionariosDaEquipe(usuarios, "farmacia").length, 2);
  assert.equal(funcionariosDaEquipe(usuarios, "medica").length, 0);
});

test("datas do período", () => {
  assert.deepEqual(datasDoPeriodo("2026-11-29", "2026-12-05"), [
    "2026-11-29",
    "2026-11-30",
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
    "2026-12-05",
  ]);
  assert.deepEqual(datasDoPeriodo("2026-12-05", "2026-11-29"), []);
  assert.deepEqual(datasDoPeriodo("", ""), []);
  assert.equal(datasDoPeriodo("2026-01-01", "2026-12-31", 10).length, 10);
});

test("formatação de datas e dias", () => {
  assert.equal(formatarDataCurta("2026-11-29"), "29/11");
  assert.equal(formatarPeriodo("2026-11-29", "2026-12-05"), "29/11 a 05/12");
  assert.equal(diaDaSemanaCurto("2026-11-29"), "Dom");
  assert.equal(diaDaSemanaCurto("2026-11-30"), "Seg");
});

test("turnos", () => {
  assert.equal(turnoInfo("manha").inicio, "07:00");
  assert.equal(turnoInfo("noite").fim, "07:00");
  assert.equal(turnoInfo("inexistente").id, "manha");
});

test("chave de escala", () => {
  assert.equal(chaveEscala("abc", "2026-11-29T10:00:00"), "abc|2026-11-29");
});

test("detecta conflito no mesmo dia", () => {
  const itensExistentes = [
    {
      escala_id: "escala-1",
      funcionario_id: "func-1",
      data: "2026-11-29",
      turno: "manha",
      status: "Ativo",
    },
  ];
  const itensNovos = [
    {
      funcionario_id: "func-1",
      funcionario_nome: "Ana",
      data: "2026-11-29",
      turno: "tarde",
    },
    {
      funcionario_id: "func-2",
      funcionario_nome: "Bia",
      data: "2026-11-29",
      turno: "manha",
    },
  ];

  const conflitos = detectarConflitos({
    itensNovos,
    itensExistentes,
    escalaId: "escala-2",
  });
  assert.equal(conflitos.length, 1);
  assert.equal(conflitos[0].funcionario_id, "func-1");
});

test("não detecta conflito na mesma escala", () => {
  const conflitos = detectarConflitos({
    itensNovos: [
      { funcionario_id: "func-1", data: "2026-11-29", turno: "tarde" },
    ],
    itensExistentes: [
      {
        escala_id: "escala-1",
        funcionario_id: "func-1",
        data: "2026-11-29",
        turno: "manha",
        status: "Ativo",
      },
    ],
    escalaId: "escala-1",
  });
  assert.equal(conflitos.length, 0);
});

test("conflito ignora folga e item cancelado", () => {
  const base = [
    {
      escala_id: "escala-1",
      funcionario_id: "func-1",
      data: "2026-11-29",
      turno: "manha",
      status: "Cancelado",
    },
  ];
  const conflitoFolga = detectarConflitos({
    itensNovos: [
      { funcionario_id: "func-1", data: "2026-11-29", turno: "folga" },
    ],
    itensExistentes: base,
    escalaId: "escala-2",
  });
  assert.equal(conflitoFolga.length, 0);

  const conflitoAtivo = detectarConflitos({
    itensNovos: [
      { funcionario_id: "func-1", data: "2026-11-29", turno: "tarde" },
    ],
    itensExistentes: [{ ...base[0], status: "Ativo" }],
    escalaId: "escala-2",
  });
  assert.equal(conflitoAtivo.length, 1);
});

test("resumo da escala", () => {
  const resumo = resumoEscala([
    { funcionario_id: "1", turno: "manha", status: "Ativo" },
    { funcionario_id: "1", turno: "tarde", status: "Ativo" },
    { funcionario_id: "2", turno: "manha", status: "Ativo" },
    { funcionario_id: "2", turno: "manha", status: "Cancelado" },
  ]);
  assert.equal(resumo.total, 3);
  assert.equal(resumo.funcionarios, 2);
  assert.equal(resumo.porTurno.manha, 2);
  assert.equal(resumo.porTurno.tarde, 1);
});
