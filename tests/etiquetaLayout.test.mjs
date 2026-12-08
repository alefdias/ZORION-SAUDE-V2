import test from "node:test";
import assert from "node:assert/strict";

import {
  LAYOUTS_PADRAO,
  normalizarLayouts,
  resolverRotuloLayout,
} from "../src/utils/etiquetaLayoutUtils.js";

test("define os três rótulos padrão do TXT", () => {
  assert.deepEqual(
    LAYOUTS_PADRAO.map((layout) => layout.tipo),
    ["COMUM", "alta_vigilancia", "CONTROLADO"]
  );
  assert.deepEqual(
    LAYOUTS_PADRAO.map((layout) => layout.nome),
    ["COMUM", "alta_vigilancia", "CONTROLADO"]
  );
  for (const layout of LAYOUTS_PADRAO) {
    assert.deepEqual(Object.keys(layout).sort(), ["id", "nome", "tipo"]);
  }
});

test("normaliza guardando apenas id, tipo e nome", () => {
  const normalizados = normalizarLayouts([
    {
      id: "controlado",
      tipo: "CONTROLADO",
      nome: "controlado",
      separador: "|",
      campos: ["nome", "lote"],
      ativo: false,
    },
  ]);

  const controlado = normalizados.find((layout) => layout.tipo === "CONTROLADO");
  assert.equal(controlado.nome, "controlado");
  assert.deepEqual(Object.keys(controlado).sort(), ["id", "nome", "tipo"]);

  const tipos = normalizados.map((layout) => layout.tipo);
  assert.ok(tipos.includes("COMUM"));
  assert.ok(tipos.includes("alta_vigilancia"));
});

test("preserva maiúsculas e minúsculas do rótulo", () => {
  const normalizados = normalizarLayouts([
    { tipo: "CONTROLADO", nome: "Controlado" },
  ]);
  assert.equal(
    normalizados.find((layout) => layout.tipo === "CONTROLADO").nome,
    "Controlado"
  );
});

test("resolve o texto impresso pelo tipo classificado", () => {
  const layouts = normalizarLayouts([
    { tipo: "CONTROLADO", nome: "controlado" },
  ]);
  assert.equal(resolverRotuloLayout(layouts, "CONTROLADO"), "controlado");
  assert.equal(resolverRotuloLayout(layouts, "COMUM"), "COMUM");
  assert.equal(
    resolverRotuloLayout(layouts, "alta_vigilancia"),
    "alta_vigilancia"
  );
});

test("reconhece o tipo antigo ALTA VIGILANCIA (migração)", () => {
  const layouts = normalizarLayouts([
    { id: "alta-vigilancia", tipo: "ALTA VIGILANCIA", nome: "ALTA VIGILANCIA" },
  ]);
  assert.equal(
    resolverRotuloLayout(layouts, "alta_vigilancia"),
    "ALTA VIGILANCIA"
  );
});

test("cai no próprio tipo quando não existe layout correspondente", () => {
  assert.equal(resolverRotuloLayout([], "CONTROLADO"), "CONTROLADO");
});

test("remove ; e quebras de linha do rótulo", () => {
  const layouts = normalizarLayouts([
    { tipo: "COMUM", nome: "co;mum\nx" },
  ]);
  assert.equal(resolverRotuloLayout(layouts, "COMUM"), "co mum x");
});

test("normaliza usando os padrões quando a entrada é inválida", () => {
  for (const entrada of [null, undefined, [], "", 42]) {
    const normalizados = normalizarLayouts(entrada);
    assert.deepEqual(
      normalizados.map((layout) => layout.tipo),
      LAYOUTS_PADRAO.map((layout) => layout.tipo)
    );
  }
});

test("aceita rótulos personalizados e remove tipos duplicados", () => {
  const normalizados = normalizarLayouts([
    { tipo: "COMUM", nome: "COMUM" },
    { tipo: "comum", nome: "duplicado" },
    { tipo: "PERSONALIZADO", nome: "Personalizado" },
  ]);
  assert.equal(normalizados.filter((layout) => layout.tipo === "COMUM").length, 1);
  const personalizado = normalizados.find(
    (layout) => layout.tipo === "PERSONALIZADO"
  );
  assert.equal(personalizado.nome, "Personalizado");
});
