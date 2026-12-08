import test from "node:test";
import assert from "node:assert/strict";

import {
  classificarTipoEtiqueta,
  extrairCodigoBaseDoMedicamento,
  filtrarComEstoque,
  formatarCodigo13Digitos,
  formatarCodigoUnitario,
  formatarDataHoraHL7,
  formatarDataValidade,
  gerarCodigos,
  interpretarCodigoEtiqueta,
  medicamentoControlado,
  medicamentoMav,
  montarLinhaTxtEtiquetadora,
  montarMensagemHL7,
  montarSegmentoZLB,
  normalizarCodigoBase,
  proximaSequencia,
  respostaIndicaErro,
  sanitizarCampoHL7,
  rotuloCanalImpressao,
  filtrarImpressoes,
  agregarImpressoesPorFuncionario,
  dataLocalDaImpressao,
} from "../src/utils/etiquetadoraUtils.js";

test("normaliza o código-base com quatro posições", () => {
  assert.equal(normalizarCodigoBase("123"), "0123");
  assert.equal(normalizarCodigoBase("1"), "0001");
  assert.equal(normalizarCodigoBase("4690"), "4690");
  assert.equal(normalizarCodigoBase("MED-0042"), "0042");
  assert.equal(normalizarCodigoBase(""), "");
});

test("extrai o código-base do cadastro ou do código MED-xxxx", () => {
  assert.equal(extrairCodigoBaseDoMedicamento({ codigo_base: "3361" }), "3361");
  assert.equal(extrairCodigoBaseDoMedicamento({ codigo_base: "123" }), "0123");
  assert.equal(extrairCodigoBaseDoMedicamento({ codigo: "MED-0007" }), "0007");
  assert.equal(extrairCodigoBaseDoMedicamento({ codigo: "MED-4690" }), "4690");
  assert.equal(extrairCodigoBaseDoMedicamento({ codigo: "OUTRO" }), "");
  assert.equal(extrairCodigoBaseDoMedicamento(null), "");
});

test("monta o código unitizado BASE-SEQUENCIAL com 4 dígitos", () => {
  assert.equal(formatarCodigoUnitario("3361", 1), "3361-0001");
  assert.equal(formatarCodigoUnitario("123", 42), "0123-0042");
  assert.equal(formatarCodigoUnitario("3361", 1000), "3361-1000");
  assert.equal(formatarCodigoUnitario("", 1), "");
  assert.equal(formatarCodigoUnitario("3361", 0), "");
  assert.equal(formatarCodigoUnitario("3361", 1.5), "");
});

test("gera uma faixa de códigos sem gravar nada", () => {
  assert.deepEqual(gerarCodigos("3361", 1, 3), ["3361-0001", "3361-0002", "3361-0003"]);
  assert.deepEqual(gerarCodigos("3361", 499, 2), ["3361-0499", "3361-0500"]);
  assert.deepEqual(gerarCodigos("3361", 1, 0), []);
  assert.deepEqual(gerarCodigos("3361", 0, 1), []);
  assert.deepEqual(gerarCodigos("", 1, 1), []);
  assert.deepEqual(gerarCodigos("3361", 1, 10001), []);
});

test("calcula o próximo sequencial a partir das etiquetas existentes", () => {
  assert.equal(proximaSequencia([]), 1);
  assert.equal(proximaSequencia([{ sequencial: 1 }, { sequencial: 9 }]), 10);
  assert.equal(proximaSequencia([{ sequencial: "12" }]), 13);
});

test("escapa delimitadores HL7 e remove quebras de linha", () => {
  assert.equal(sanitizarCampoHL7("DIPIRONA"), "DIPIRONA");
  assert.equal(sanitizarCampoHL7("A|B"), "A\\F\\B");
  assert.equal(sanitizarCampoHL7("A^B~C&D"), "A\\S\\B\\R\\C\\T\\D");
  assert.equal(sanitizarCampoHL7("A\\B"), "A\\E\\B");
  assert.equal(sanitizarCampoHL7("A\r\nB"), "A B");
  assert.equal(sanitizarCampoHL7("  DIPIRONA  "), "DIPIRONA");
});

test("normaliza a validade para MM/AAAA ou DD/MM/AAAA", () => {
  assert.equal(formatarDataValidade("2026-12-31"), "31/12/2026");
  assert.equal(formatarDataValidade("2026-12"), "12/2026");
  assert.equal(formatarDataValidade("12/2026"), "12/2026");
  assert.equal(formatarDataValidade("31/12/2026"), "31/12/2026");
  assert.equal(formatarDataValidade(""), "");
});

test("formata a data/hora no padrão HL7", () => {
  assert.equal(formatarDataHoraHL7(new Date(2026, 11, 5, 14, 3, 9)), "20261205140309");
});

test("identifica controlado e MAV", () => {
  assert.equal(medicamentoControlado({ portaria_344: true }), true);
  assert.equal(medicamentoControlado({ nome: "DIPIRONA" }), false);
  assert.equal(medicamentoMav({ is_mav: true }), true);
  assert.equal(medicamentoMav({ nome: "INSULINA" }), true);
  assert.equal(medicamentoMav({ nome: "DIPIRONA" }), false);
});

test("filtra medicamentos com estoque central e opcionalmente satélite", () => {
  const medicamentos = [
    { id: "1", estoque_atual: 5, estoque_satelite: 0 },
    { id: "2", estoque_atual: 0, estoque_satelite: 7 },
    { id: "3", estoque_atual: 0, estoque_satelite: 0 },
  ];

  assert.deepEqual(
    filtrarComEstoque(medicamentos).map((m) => m.id),
    ["1"]
  );
  assert.deepEqual(
    filtrarComEstoque(medicamentos, { incluirSatelite: true }).map((m) => m.id),
    ["1", "2"]
  );
});

test("monta o segmento ZLB com S/N para controlado e MAV", () => {
  assert.equal(
    montarSegmentoZLB({
      sequencial: 1,
      codigo: "123+001",
      nome: "DIPIRONA",
      concentracao: "500MG",
      lote: "L001",
      validade: "12/2026",
      controlado: false,
      mav: true,
    }),
    "ZLB|1|123+001|DIPIRONA|500MG|L001|12/2026|N|S"
  );
});

test("monta a mensagem HL7 com cabeçalho MSH e um ZLB por etiqueta", () => {
  const mensagem = montarMensagemHL7({
    itens: [
      { sequencial: 1, codigo: "123+001" },
      { sequencial: 2, codigo: "123+002" },
    ],
    medicamento: { nome: "DIPIRONA", concentracao: "500MG", portaria_344: false },
    lote: { numero_lote: "L001", data_validade: "2026-12" },
    dataHora: new Date(2026, 11, 5, 14, 3, 9),
    mensagemId: "ETQ-TESTE",
  });

  const segmentos = mensagem.split("\r").filter(Boolean);
  assert.equal(segmentos.length, 3);
  assert.equal(
    segmentos[0],
    "MSH|^~\\&|ZORION|FARMACIA|TRACKER|ETIQUETADORA|20261205140309||ZLB^Z01|ETQ-TESTE|P|2.5"
  );
  assert.equal(segmentos[1], "ZLB|1|123+001|DIPIRONA|500MG|L001|12/2026|N|N");
  assert.equal(segmentos[2], "ZLB|2|123+002|DIPIRONA|500MG|L001|12/2026|N|N");
  assert.ok(mensagem.endsWith("\r"));
});

test("trata resposta do tracker: vazia é sucesso, erro explícito é erro", () => {
  assert.equal(respostaIndicaErro(""), false);
  assert.equal(respostaIndicaErro("OK"), false);
  assert.equal(respostaIndicaErro("ERRO: papel"), true);
  assert.equal(respostaIndicaErro("error: offline"), true);
  assert.equal(respostaIndicaErro("NACK"), true);
});

test("mensagem sem itens contém apenas o cabeçalho MSH", () => {
  const mensagem = montarMensagemHL7({
    itens: [],
    medicamento: { nome: "DIPIRONA" },
    lote: null,
    dataHora: new Date(2026, 11, 5, 14, 3, 9),
    mensagemId: "ETQ-VAZIA",
  });

  const segmentos = mensagem.split("\r").filter(Boolean);
  assert.equal(segmentos.length, 1);
  assert.equal(
    segmentos[0],
    "MSH|^~\\&|ZORION|FARMACIA|TRACKER|ETIQUETADORA|20261205140309||ZLB^Z01|ETQ-VAZIA|P|2.5"
  );
});

test("monta linha TXT no padrão 13 dígitos com COMUM, CONTROLADO ou alta_vigilancia", () => {
  assert.equal(formatarCodigo13Digitos("3361", 1), "0000033610001");
  assert.equal(formatarCodigo13Digitos("3361", 101), "0000033610101");

  const comum = montarLinhaTxtEtiquetadora({
    medicamento: { nome: "Dipirona", concentracao: "500mg", apresentacao: "Comprimido", codigo_base: "3361" },
    lote: { numero_lote: "KDH87726" },
    etiqueta: { codigo_base: "3361", sequencial: 1 },
  });
  assert.equal(comum, "DIPIRONA 500MG COMPRIMIDO;KDH87726;0000033610001;COMUM");

  assert.equal(classificarTipoEtiqueta({ portaria_344: true }), "CONTROLADO");
  assert.equal(classificarTipoEtiqueta({ is_mav: true, portaria_344: true }), "alta_vigilancia");

  assert.deepEqual(interpretarCodigoEtiqueta("0000033610001"), {
    codigo: "3361-0001",
    codigoBase: "3361",
    sequencial: 1,
  });
});

test("rotula os canais de impressão para exibição", () => {
  assert.equal(rotuloCanalImpressao("txt"), "Pasta .TXT");
  assert.equal(rotuloCanalImpressao("hl7"), "Tracker HL7");
  assert.equal(rotuloCanalImpressao("termica"), "Impressora térmica");
  assert.equal(rotuloCanalImpressao("zpl_tcp"), "ZPL (rede)");
  assert.equal(rotuloCanalImpressao("tspl_tcp"), "TSPL (rede)");
  assert.equal(rotuloCanalImpressao(""), "—");
});

test("filtra impressões por funcionário e período", () => {
  const linhas = [
    { usuario_id: "u1", usuario_nome: "Ana", data_hora: "2026-12-08T09:00:00.000Z", quantidade: 3 },
    { usuario_id: "u2", usuario_nome: "Bruno", data_hora: "2026-12-08T10:00:00.000Z", quantidade: 5 },
    { usuario_id: "u1", usuario_nome: "Ana", data_hora: "2026-12-07T08:00:00.000Z", quantidade: 2 },
  ];
  assert.equal(filtrarImpressoes(linhas, { funcionario: "Ana" }).length, 2);
  assert.equal(filtrarImpressoes(linhas, { funcionario: "u2" }).length, 1);
  assert.equal(
    filtrarImpressoes(linhas, { de: "2026-12-08", ate: "2026-12-08" }).length,
    2
  );
  assert.equal(filtrarImpressoes(linhas, { funcionario: "Ana", de: "2026-12-08" }).length, 1);
});

test("agrega impressões por funcionário somando etiquetas e operações", () => {
  const resumo = agregarImpressoesPorFuncionario([
    { usuario_id: "u1", usuario_nome: "Ana", data_hora: "2026-12-08T09:00:00.000Z", quantidade: 3 },
    { usuario_id: "u1", usuario_nome: "Ana", data_hora: "2026-12-08T11:00:00.000Z", quantidade: 4 },
    { usuario_id: "u2", usuario_nome: "Bruno", data_hora: "2026-12-08T10:00:00.000Z", quantidade: 5 },
  ]);
  assert.equal(resumo.length, 2);
  assert.equal(resumo[0].usuario_nome, "Ana");
  assert.equal(resumo[0].etiquetas, 7);
  assert.equal(resumo[0].operacoes, 2);
  assert.equal(resumo[0].ultima, "2026-12-08T11:00:00.000Z");
  assert.equal(resumo[1].etiquetas, 5);
});

test("converte data/hora para o dia local usado nos filtros", () => {
  assert.equal(dataLocalDaImpressao("2026-12-08"), "2026-12-08");
  assert.equal(dataLocalDaImpressao("2026-12-08T12:00:00.000Z"), "2026-12-08");
  assert.equal(dataLocalDaImpressao("sem-data"), "sem-data");
  assert.equal(dataLocalDaImpressao(""), "");
});
