import test from "node:test";
import assert from "node:assert/strict";

import {
  agruparCatalogo,
  chaveGrupoCatalogo,
  codigoCanonico,
  normalizarConcentracao,
  normalizarTexto,
  separarMarcas,
} from "../src/utils/catalogoAnvisaUtils.js";

test("normaliza texto removendo acento e caixa", () => {
  assert.equal(normalizarTexto("  Sulfato de MORFINA  "), "sulfato de morfina");
  assert.equal(normalizarTexto("LÍQUIDA"), "liquida");
  assert.equal(normalizarTexto(null), "");
});

test("normaliza concentração para comparação e exibição", () => {
  assert.equal(normalizarConcentracao("10,0 MG/ML"), "10 MG/ML");
  assert.equal(normalizarConcentracao("10 MG/ML"), "10 MG/ML");
  assert.equal(normalizarConcentracao("2.5 MG/ML"), "2,5 MG/ML");
  assert.equal(normalizarConcentracao("0,150 MG + 0,020 MG"), "0,15 MG + 0,02 MG");
  assert.equal(normalizarConcentracao("500 MG"), "500 MG");
  assert.equal(normalizarConcentracao(""), "");
});

test("concentrações equivalentes geram a mesma chave de grupo", () => {
  assert.equal(
    chaveGrupoCatalogo({ n: "Sulfato de Morfina", c: "10,0 MG/ML", f: "INJETÁVEL" }),
    chaveGrupoCatalogo({ n: "SULFATO DE MORFINA", c: "10 MG/ML", f: "injétavel" })
  );
});

test("concentrações diferentes NÃO caem no mesmo grupo", () => {
  assert.notEqual(
    chaveGrupoCatalogo({ n: "Levotiroxina", c: "12,5 MCG", f: "SÓLIDA" }),
    chaveGrupoCatalogo({ n: "Levotiroxina", c: "125 MCG", f: "SÓLIDA" })
  );
});

test("separa marcas reais e descarta o próprio princípio ativo", () => {
  assert.deepEqual(separarMarcas({ n: "SULFATO DE MORFINA", mc: "DIMORF" }), ["DIMORF"]);
  assert.deepEqual(separarMarcas({ n: "AAS", mc: "AAS, DORMEC" }), ["DORMEC"]);
  assert.deepEqual(
    separarMarcas({ n: "CLONAZEPAM", mc: "CLONAZEPAM (PORT. 344/98 – LISTA B1)" }),
    []
  );
  assert.deepEqual(
    separarMarcas({ n: "ETINILESTRADIOL + DESOGESTREL", mc: "DESOGESTREL + ETINILESTRADIOL, MINIAN" }),
    ["MINIAN"]
  );
  assert.deepEqual(separarMarcas({ n: "X", mc: "" }), []);
});

const MORFINA = [
  { cod: "MED-4185", n: "SULFATO DE MORFINA", mc: "DIMORF", c: "0,1 MG/ML", a: "AMPOLA 1 ML", f: "INJETÁVEL", v: "IV / IM" },
  { cod: "MED-4186", n: "SULFATO DE MORFINA", mc: "DIMORF", c: "0,2 MG/ML", a: "AMPOLA 1 ML", f: "INJETÁVEL", v: "IV / IM" },
  { cod: "MED-4187", n: "SULFATO DE MORFINA", mc: "DIMORF", c: "1,0 MG/ML", a: "AMPOLA 2 ML", f: "INJETÁVEL", v: "IV / IM" },
  { cod: "MED-4188", n: "SULFATO DE MORFINA", c: "10 MG/ML", a: "AMPOLA 1 ML", f: "INJETÁVEL", v: "IV / IM" },
  { cod: "MED-4190", n: "SULFATO DE MORFINA", mc: "DIMORF", c: "10,0 MG/ML", a: "AMPOLA 1 ML", f: "INJETÁVEL", v: "IV / IM" },
  { cod: "MED-4189", n: "SULFATO DE MORFINA", mc: "DIMORF", c: "10 MG/ML", a: "GOTAS FRASCO 60 ML", f: "LÍQUIDA", v: "ORAL", ml: 60, l: 1 },
  { cod: "MED-4191", n: "SULFATO DE MORFINA", mc: "DIMORF", c: "30 MG", a: "COMPRIMIDO", f: "SÓLIDA", v: "ORAL" },
];

test("agrupa por ativo+concentração+forma e junta marcas", () => {
  const grupos = agruparCatalogo(MORFINA);

  // 10 MG/ML injetável tem duas linhas (sem marca e DIMORF) -> 1 grupo
  assert.equal(grupos.length, 6);

  const grupo10 = grupos.find((g) => g.concentracao === "10 MG/ML" && g.forma === "INJETÁVEL");
  assert.equal(grupo10.totalItens, 2);
  assert.equal(grupo10.variantes.length, 1); // mesma apresentação
  assert.equal(codigoCanonico(grupo10.variantes[0]), "MED-4188");
  assert.deepEqual(grupo10.marcas, ["DIMORF"]);
});

test("mantém apresentações diferentes separadas dentro do grupo", () => {
  const itens = [
    { cod: "1", n: "DIPIRONA", c: "500 MG/ML", a: "AMPOLA 1 ML", f: "INJETÁVEL" },
    { cod: "2", n: "DIPIRONA", c: "500 MG/ML", a: "AMPOLA 2 ML", f: "INJETÁVEL" },
  ];
  const [grupo] = agruparCatalogo(itens);
  assert.equal(grupo.variantes.length, 2);
  assert.deepEqual(grupo.variantes.map((v) => v.apresentacao), ["AMPOLA 1 ML", "AMPOLA 2 ML"]);
});

test("preserva ordem de inserção e flags agregadas", () => {
  const itens = [
    { cod: "1", n: "X", c: "1 MG", a: "COMP", f: "SÓLIDA", p: true },
    { cod: "2", n: "X", c: "1 MG", a: "COMP", f: "SÓLIDA", b: true },
  ];
  const [grupo] = agruparCatalogo(itens);
  assert.equal(grupo.flags.p, true);
  assert.equal(grupo.flags.b, true);
  assert.equal(grupo.variantes[0].codigos.length, 2);
});
