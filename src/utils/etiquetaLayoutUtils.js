/**
 * Rótulos (layouts) do arquivo .TXT da Etiquetadora.
 *
 * O sistema classifica sozinho cada medicamento em COMUM, alta_vigilancia ou
 * CONTROLADO. Este módulo NÃO decide campos, separador, ordem nem S/N: ele só
 * guarda o texto que será gravado na última coluna do TXT para cada tipo.
 *
 * A TI pode renomear o texto (ex.: CONTROLADO -> controlado) e criar rótulos
 * extras. As definições ficam no banco (ConfigTI, chave `etiqueta_layouts`).
 */

/** Os três tipos classificados automaticamente pelo sistema. */
export const LAYOUTS_PADRAO = Object.freeze([
  Object.freeze({ id: "comum", tipo: "COMUM", nome: "COMUM" }),
  Object.freeze({
    id: "alta-vigilancia",
    tipo: "alta_vigilancia",
    nome: "alta_vigilancia",
  }),
  Object.freeze({ id: "controlado", tipo: "CONTROLADO", nome: "CONTROLADO" }),
]);

/** Normaliza um tipo para comparação (sem acento, sem caixa, `_` no lugar de espaço). */
function chaveTipo(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function slugify(valor) {
  return chaveTipo(valor).replace(/_/g, "-");
}

/** Remove o que quebraria o arquivo TXT (separador e quebras de linha). */
function sanitizarRotulo(valor) {
  return String(valor ?? "")
    .replace(/;/g, " ")
    .replace(/\r\n|\r|\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizarLayout(layout, indice) {
  const tipoBruto = String(layout?.tipo ?? layout?.id ?? "").trim();
  const tipo = tipoBruto || `TIPO ${indice + 1}`;
  const nome =
    sanitizarRotulo(layout?.nome) ||
    sanitizarRotulo(tipo) ||
    `RÓTULO ${indice + 1}`;
  const id = slugify(layout?.id || tipo) || `layout-${indice + 1}`;
  return { id, tipo, nome };
}

function idUnico(idBase, vistosId) {
  if (!vistosId.has(idBase)) return idBase;
  let sufixo = 2;
  let id = `${idBase}-${sufixo}`;
  while (vistosId.has(id)) {
    sufixo += 1;
    id = `${idBase}-${sufixo}`;
  }
  return id;
}

/**
 * Normaliza a lista de rótulos: mantém apenas `{ id, tipo, nome }`, remove
 * duplicados e garante os três tipos essenciais. Entrada inválida cai nos
 * padrões. O `nome` preserva maiúsculas/minúsculas digitadas pela TI.
 */
export function normalizarLayouts(layouts) {
  const padroes = LAYOUTS_PADRAO.map((layout) => ({ ...layout }));
  if (!Array.isArray(layouts) || layouts.length === 0) return padroes;

  const resultado = [];
  const vistosTipo = new Set();
  const vistosId = new Set();

  layouts.forEach((layout, indice) => {
    const normalizado = normalizarLayout(layout, indice);
    const chave = chaveTipo(normalizado.tipo);
    if (!chave || vistosTipo.has(chave)) return;
    const id = idUnico(normalizado.id, vistosId);
    vistosTipo.add(chave);
    vistosId.add(id);
    resultado.push({ ...normalizado, id });
  });

  for (const padrao of padroes) {
    const chave = chaveTipo(padrao.tipo);
    if (vistosTipo.has(chave)) continue;
    const id = idUnico(padrao.id, vistosId);
    vistosTipo.add(chave);
    vistosId.add(id);
    resultado.push({ ...padrao, id });
  }

  return resultado;
}

/**
 * Devolve o texto que deve ser gravado na última coluna do TXT para o tipo
 * classificado. Sem layout correspondente, devolve o próprio tipo.
 */
export function resolverRotuloLayout(layouts, tipo) {
  const alvo = chaveTipo(tipo);
  const lista =
    Array.isArray(layouts) && layouts.length ? layouts : LAYOUTS_PADRAO;
  const achado = lista.find((layout) => chaveTipo(layout?.tipo) === alvo);
  return sanitizarRotulo(achado?.nome) || String(tipo ?? "").trim();
}
