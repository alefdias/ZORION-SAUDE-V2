import { normalizeSearch } from "@/utils/searchUtils";

// Nomes oficiais das alas (tabela "Ala") e apelidos antigos encontrados
// em pacientes, prescrições e saídas.
export const ALIASES_ALA = {
  cl1: "CASA LAR l",
  cl2: "CASA LAR ll",
  n2: "NEUROLOGICA ll",
  "neuro i": "NEUROLOGICA l (A)",
  "neurologica i": "NEUROLOGICA l (A)",
  "r1 f": "REABILITAÇÃO l ADOLECENTE",
  "r1 m": "REABILITAÇÃO l MASCULINA",
  r1m: "REABILITAÇÃO l MASCULINA",
  r2: "REABILITAÇÃO ll",
  "r3 dq": "REABILITAÇÃO lll DEPENDENCIA QUIMICA",
  "r3 t": "REABILITAÇÃO lll TRANSTORNO",
  r3t: "REABILITAÇÃO lll TRANSTORNO",
  "reabilitacao ii": "REABILITAÇÃO ll",
  "reabilitacao ll": "REABILITAÇÃO ll",
};

// Corrige nomes antigos gravados com encoding errado (mojibake).
export const repararNomeAla = (nome) =>
  String(nome || "")
    .replace(/REABILITAÃ‡ÃƒO/gi, "REABILITAÇÃO")
    .replace(/Ã‡ÃƒO/gi, "ÇÃO")
    .replace(/Ã‡/g, "Ç")
    .replace(/Ãƒ/g, "Ã")
    .replace(/\s+/g, " ")
    .trim();

export const normalizarNomeAla = (nome) =>
  normalizeSearch(repararNomeAla(nome)).replace(/\s+/g, " ").trim();

export const nomeCanonicoAla = (nome) => {
  const normalizado = normalizarNomeAla(nome);
  if (!normalizado) return "";
  return ALIASES_ALA[normalizado] || repararNomeAla(nome);
};

export const nomeEhAlaValida = (nome) =>
  !!nome && !/perda|almoxarifado|farm[aá]cia sat[eé]lite/i.test(nome);
