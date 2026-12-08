/**
 * Utilitários puros da Etiquetadora.
 *
 * O módulo trabalha com dois conceitos:
 *  - código-base do medicamento (ex.: `123`);
 *  - código unitizado (ex.: `123+001`), estável e persistido por unidade.
 *
 * A mensagem enviada ao tracker usa HL7 v2.5 com um segmento Z (ZLB) por
 * etiqueta. O tracker é quem conversa com a impressora; o app nunca fala
 * TSPL/ZPL diretamente com o equipamento.
 */

import { isMav, isPsicotropico } from "./mavUtils.js";

export const TERMINADOR_HL7 = "\r";

/** Mantém apenas dígitos e garante 4 posições (ex.: 3361, 4481). */
export function normalizarCodigoBase(valor) {
  const digitos = String(valor ?? "").replace(/\D/g, "");
  if (!digitos) return "";
  return digitos.length >= 4 ? digitos : digitos.padStart(4, "0");
}

/** Gera um código-base aleatório de 4 dígitos (1000–9999) que não conflite com `usados`. */
export function gerarCodigoBaseAleatorio(usados = []) {
  const conjunto = new Set(
    (usados || []).map((c) => normalizarCodigoBase(c)).filter(Boolean)
  );
  for (let tentativa = 0; tentativa < 200; tentativa += 1) {
    const n = 1000 + Math.floor(Math.random() * 9000);
    const candidato = String(n);
    if (!conjunto.has(candidato)) return candidato;
  }
  for (let n = 1000; n <= 9999; n += 1) {
    const candidato = String(n);
    if (!conjunto.has(candidato)) return candidato;
  }
  return String(10000 + Math.floor(Math.random() * 89999));
}

/** Extrai o código-base do cadastro, aceitando `3361` e o legado `MED-0001`. */
export function extrairCodigoBaseDoMedicamento(medicamento) {
  if (!medicamento) return "";
  const direto = normalizarCodigoBase(medicamento.codigo_base);
  if (direto) return direto;

  const codigo = String(medicamento.codigo || "").trim();
  if (/^\d+$/.test(codigo)) return normalizarCodigoBase(codigo);

  const encontrado = codigo.match(/^MED-(\d+)$/i);
  return encontrado ? normalizarCodigoBase(encontrado[1]) : "";
}

/** Monta o código unitizado `BASE-SEQUENCIAL` com 4 dígitos no sequencial (ex.: 3361-0001). */
export function formatarCodigoUnitario(codigoBase, sequencial) {
  const base = normalizarCodigoBase(codigoBase);
  const numero = Number(sequencial);
  if (!base || !Number.isInteger(numero) || numero < 1) return "";
  return `${base}-${String(numero).padStart(4, "0")}`;
}

/** Interpreta um código lido pelo leitor (aceita `3361-0001` e o legado `123+001`). */
export function interpretarCodigoEtiqueta(raw) {
  const limpo = String(raw ?? "").trim().toUpperCase();
  if (!limpo) return null;
  const match = limpo.match(/^(\d{3,6})[-+](\d{1,6})$/);
  if (!match) return null;
  return {
    codigo: limpo,
    codigoBase: normalizarCodigoBase(match[1]),
    sequencial: Number(match[2]),
  };
}

/** Gera uma faixa de códigos unitizados, sem gravar nada. */
export function gerarCodigos(codigoBase, inicio, quantidade) {
  const base = normalizarCodigoBase(codigoBase);
  const primeiro = Number(inicio);
  const total = Number(quantidade);
  if (!base) return [];
  if (!Number.isInteger(primeiro) || primeiro < 1) return [];
  if (!Number.isInteger(total) || total < 1 || total > 10000) return [];

  return Array.from({ length: total }, (_, indice) =>
    formatarCodigoUnitario(base, primeiro + indice)
  );
}

/** Próximo sequencial a partir das etiquetas já existentes. */
export function proximaSequencia(etiquetas = []) {
  return (
    etiquetas.reduce(
      (maior, etiqueta) => Math.max(maior, Number(etiqueta?.sequencial) || 0),
      0
    ) + 1
  );
}

/**
 * Escapa um valor para um campo HL7. Os delimitadores `| ^ ~ & \` viram
 * sequências de escape e quebras de linha viram espaço, para uma etiqueta
 * nunca quebrar o segmento no meio.
 */
export function sanitizarCampoHL7(valor) {
  return String(valor ?? "")
    .replace(/\r\n|\r|\n/g, " ")
    .replace(/\\/g, "\\E\\")
    .replace(/\|/g, "\\F\\")
    .replace(/\^/g, "\\S\\")
    .replace(/~/g, "\\R\\")
    .replace(/&/g, "\\T\\")
    .trim();
}

/** Normaliza a validade para `MM/AAAA` ou `DD/MM/AAAA`. */
export function formatarDataValidade(valor) {
  const bruto = String(valor ?? "").trim();
  if (!bruto) return "";
  if (/^\d{2}\/\d{4}$/.test(bruto)) return bruto;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(bruto)) return bruto;

  const dataIso = bruto.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (dataIso) return `${dataIso[3]}/${dataIso[2]}/${dataIso[1]}`;

  const mesIso = bruto.match(/^(\d{4})-(\d{2})$/);
  if (mesIso) return `${mesIso[2]}/${mesIso[1]}`;

  return bruto;
}

/** Data/hora no formato HL7 (YYYYMMDDHHMMSS). */
export function formatarDataHoraHL7(data = new Date()) {
  const valor = data instanceof Date ? data : new Date(data);
  const segura = Number.isNaN(valor.getTime()) ? new Date() : valor;
  const pad = (numero) => String(numero).padStart(2, "0");

  return (
    `${segura.getFullYear()}${pad(segura.getMonth() + 1)}${pad(segura.getDate())}` +
    `${pad(segura.getHours())}${pad(segura.getMinutes())}${pad(segura.getSeconds())}`
  );
}

/** Medicamento sujeito à Portaria 344/98. */
export function medicamentoControlado(medicamento) {
  return Boolean(medicamento) && isPsicotropico(medicamento);
}

/** Medicamento de Alta Vigilância (MAV). */
export function medicamentoMav(medicamento) {
  return Boolean(medicamento) && isMav(medicamento);
}

/** Filtro de estoque: central por padrão, opcionalmente satélite. */
export function filtrarComEstoque(medicamentos = [], { incluirSatelite = false } = {}) {
  return medicamentos.filter((medicamento) => {
    const central = Number(medicamento?.estoque_atual) || 0;
    const satelite = Number(medicamento?.estoque_satelite) || 0;
    return central > 0 || (incluirSatelite && satelite > 0);
  });
}

/** Um segmento ZLB = uma etiqueta unitizada. */
export function montarSegmentoZLB({
  sequencial,
  codigo,
  nome,
  concentracao,
  lote,
  validade,
  controlado,
  mav,
}) {
  const campos = [
    sequencial,
    codigo,
    nome,
    concentracao,
    lote,
    validade,
    controlado ? "S" : "N",
    mav ? "S" : "N",
  ].map(sanitizarCampoHL7);

  return `ZLB|${campos.join("|")}`;
}

/**
 * Monta a mensagem HL7 completa.
 *
 * MSH|^~\&|ZORION|FARMACIA|TRACKER|ETIQUETADORA|AAAAMMDDHHMMSS||ZLB^Z01|ID|P|2.5
 * ZLB|1|123+001|DIPIRONA|500MG|LOTE|12/2026|N|N
 *
 * `itens` é uma lista de `{ sequencial, codigo }`.
 */
export function montarMensagemHL7({
  itens = [],
  medicamento,
  lote,
  dataHora = new Date(),
  mensagemId,
  terminador = TERMINADOR_HL7,
}) {
  const data = formatarDataHoraHL7(dataHora);
  const id =
    mensagemId ||
    `ETQ-${data}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

  const cabecalho = [
    "MSH",
    "^~\\&",
    "ZORION",
    "FARMACIA",
    "TRACKER",
    "ETIQUETADORA",
    data,
    "",
    "ZLB^Z01",
    id,
    "P",
    "2.5",
  ].join("|");

  const nome = medicamento?.nome || "";
  const concentracao = medicamento?.concentracao || medicamento?.apresentacao || "";
  const numeroLote = lote?.numero_lote || "";
  const validade = formatarDataValidade(lote?.data_validade);
  const controlado = medicamentoControlado(medicamento);
  const mav = medicamentoMav(medicamento);

  const segmentos = [cabecalho];
  for (const item of itens) {
    segmentos.push(
      montarSegmentoZLB({
        sequencial: item.sequencial,
        codigo: item.codigo,
        nome,
        concentracao,
        lote: numeroLote,
        validade,
        controlado,
        mav,
      })
    );
  }

  return `${segmentos.join(terminador)}${terminador}`;
}

/** O tracker respondeu com erro explícito? Resposta vazia é sucesso. */
export function respostaIndicaErro(resposta) {
  return /^(erro|error|err|falha|fail|nack)\b/i.test(String(resposta ?? "").trim());
}
