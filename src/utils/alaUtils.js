import { normalizeSearch } from "@/utils/searchUtils";

export const repararNomeAla = (nome) =>
  String(nome || "").replace(/\s+/g, " ").trim();

export const normalizarNomeAla = (nome) =>
  normalizeSearch(repararNomeAla(nome)).replace(/\s+/g, " ").trim();

export const nomeCanonicoAla = (nome) => repararNomeAla(nome);

export const nomeEhAlaValida = (nome) =>
  !!nome && !/perda|almoxarifado|farm[aá]cia sat[eé]lite/i.test(nome);
