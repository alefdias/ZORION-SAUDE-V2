/**
 * Utilitários do Catálogo Nacional ANVISA / CMED.
 *
 * Regra de identidade do catálogo:
 *   princípio ativo + concentração + forma farmacêutica
 *
 * A marca (nome comercial) e a apresentação NÃO entram na identidade: viram
 * informação dentro do grupo. Assim "morfina" não aparece repetida por marca,
 * mas mantém todas as apresentações/concentrações reais (que o estoque precisa
 * separar).
 *
 * Este módulo é intencionalmente sem dependências para poder ser testado com
 * `node --test` sem resolver o alias `@`.
 */

/** Normaliza texto para comparação: sem acento, minúsculo, espaço único. */
export function normalizarTexto(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Normaliza a concentração para comparação e para exibição.
 *
 * - "10,0 MG/ML" e "10 MG/ML"  -> "10 MG/ML"
 * - "0,150 MG + 0,020 MG"       -> "0,15 MG + 0,02 MG"
 * - "2.5 MG/ML"                 -> "2,5 MG/ML"
 */
export function normalizarConcentracao(valor) {
  const texto = String(valor ?? "").trim();
  if (!texto) return "";
  return texto
    .replace(/(\d+),(\d+)/g, "$1.$2") // vírgula decimal -> ponto (para calcular)
    .replace(/(\d+\.\d*?)0+(?=\D|$)/g, "$1") // remove zeros finais da fração
    .replace(/(\d+)\.(?=\D|$)/g, "$1") // remove ponto sobrando
    .replace(/(\d+)\.(\d+)/g, "$1,$2"); // devolve no padrão pt-BR
}

/** Chave de agrupamento: ativo + concentração normalizada + forma. */
export function chaveGrupoCatalogo(item) {
  return [
    normalizarTexto(item?.n),
    normalizarConcentracao(item?.c),
    normalizarTexto(item?.f),
  ].join("|");
}

function tokensDe(texto) {
  return normalizarTexto(texto)
    .replace(/\([^)]*\)/g, " ") // ignora conteúdo entre parênteses (ex.: Portaria 344)
    .replace(/[(),]/g, " ")
    .split(/[\s+]+/)
    .filter(Boolean)
    .sort()
    .join(" ");
}

/**
 * Separa o campo `mc` (que às vezes traz "MARCA1, MARCA2" e às vezes repete o
 * próprio princípio ativo) em uma lista limpa de marcas.
 */
export function separarMarcas(item) {
  const bruto = String(item?.mc ?? "").trim();
  if (!bruto) return [];

  const nomeAtivo = tokensDe(item?.n);
  const vistos = new Set();

  return bruto
    .split(",")
    .map((marca) => marca.trim())
    .filter(Boolean)
    .filter((marca) => {
      const chave = normalizarTexto(marca);
      if (!chave) return false;
      // "DESOGESTREL + ETINILESTRADIOL" é o próprio ativo, não uma marca.
      if (nomeAtivo && tokensDe(marca) === nomeAtivo) return false;
      if (vistos.has(chave)) return false;
      vistos.add(chave);
      return true;
    });
}

function acumularMarcas(destino, novas) {
  for (const marca of novas) {
    const chave = normalizarTexto(marca);
    if (!destino.some((m) => normalizarTexto(m) === chave)) {
      destino.push(marca);
    }
  }
}

function criarFlags() {
  return { p: false, b: false, m: false, l: false };
}

function acumularFlags(destino, item) {
  destino.p = destino.p || Boolean(item.p);
  destino.b = destino.b || Boolean(item.b);
  destino.m = destino.m || Boolean(item.m);
  destino.l = destino.l || Boolean(item.l);
}

/**
 * Agrupa as apresentações do catálogo.
 *
 * Retorna uma lista de grupos; cada grupo tem `variantes` (uma por
 * apresentação), o que permite exibir a concentração uma vez e escolher a
 * embalagem certa ao importar.
 */
export function agruparCatalogo(itens = []) {
  const mapa = new Map();

  for (const item of itens) {
    if (!item) continue;

    const chave = chaveGrupoCatalogo(item);
    let grupo = mapa.get(chave);
    if (!grupo) {
      grupo = {
        chave,
        nome: item.n,
        concentracao: normalizarConcentracao(item.c),
        forma: item.f || "",
        via: item.v || "",
        grupoTerapeutico: item.g || "",
        marcas: [],
        variantes: [],
        flags: criarFlags(),
        totalItens: 0,
      };
      mapa.set(chave, grupo);
    }

    grupo.totalItens += 1;
    acumularFlags(grupo.flags, item);
    acumularMarcas(grupo.marcas, separarMarcas(item));

    const chaveApresentacao = normalizarTexto(item.a);
    let variante = grupo.variantes.find((v) => v.chave === chaveApresentacao);
    if (!variante) {
      variante = {
        chave: chaveApresentacao,
        apresentacao: item.a || "",
        itens: [],
        codigos: [],
        marcas: [],
        flags: criarFlags(),
      };
      grupo.variantes.push(variante);
    }

    variante.itens.push(item);
    acumularFlags(variante.flags, item);
    acumularMarcas(variante.marcas, separarMarcas(item));
    if (item.cod && !variante.codigos.includes(item.cod)) {
      variante.codigos.push(item.cod);
    }
  }

  return [...mapa.values()];
}

/** Código canônico de uma variante (o primeiro cadastrado no catálogo). */
export function codigoCanonico(variante) {
  return variante?.codigos?.[0] || "";
}
