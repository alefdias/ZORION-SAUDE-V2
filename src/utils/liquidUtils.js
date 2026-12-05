/**
 * Utilitários para gestão e inteligência de medicamentos líquidos
 * (Xaropes, suspensões, soluções orais, gotas, etc.)
 */

// 20 gotas = 1 mL (padrão médico e farmacopéico internacional)
export const GOTAS_POR_ML = 20;

// Quando a apresentação não informa volume, usamos um ciclo padrão de 30 dias.
// A dispensação em si é sempre por frasco fechado (frascos_dispensa).
export const DURACAO_PADRAO_FRASCO_DIAS = 30;

/**
 * Identifica se o medicamento é tópico / bisnaga / tubo / spray / colírio
 * (liberado sempre como 1 embalagem inteira por ciclo — nunca fracionado).
 */
export function isEmbalagemTopicaOuBisnaga(med) {
  if (!med) return false;
  const texto = `${med.apresentacao || ""} ${med.nome || ""}`.toUpperCase().trim();
  const termosTopicos = [
    "POMADA",
    "BISNAGA",
    "CREME",
    "GEL ",
    " GEL",
    "LOÇÃO",
    "LOCAO",
    "UNGUENTO",
    "PASTA",
    "TUBO",
    "SPRAY",
    "COLÍRIO",
    "COLIRIO",
    "AEROSSOL",
    "AEROSOL",
    "INALADOR",
  ];
  return termosTopicos.some((t) => texto.includes(t)) || texto === "GEL";
}

/**
 * Identifica se o medicamento é uma formulação multidose de frasco/bisnaga inteiro
 * (Xaropes, suspensões como Domperidona/Dexclorfeniramina, Óleo Mineral, Gotas, Pomadas, Bisnagas, Cremes, etc.)
 * Exclui formulações estéreis de dose única como FRASCO AMPOLA e AMPOLA.
 */
export function isLiquido(med) {
  if (!med) return false;
  if (med.is_liquido === true || med.is_liquido === 1 || med.is_liquido === "true") return true;

  const apresentacao = (med.apresentacao || "").toUpperCase().trim();
  const nome = (med.nome || "").toUpperCase().trim();

  // Excluir injetáveis dose única (ampolas e frascos-ampola)
  if (apresentacao.includes("FRASCO AMPOLA") || apresentacao.includes("FRASCO-AMPOLA")) return false;
  if (apresentacao.startsWith("AMPOLA")) return false;

  if (isEmbalagemTopicaOuBisnaga(med)) return true;

  // Identificadores de formulação líquida multidose (frasco inteiro)
  const termosLiquidos = [
    "GOTAS",
    "XAROPE",
    "SUSPENSÃO",
    "SUSPENSAO",
    "SOLUÇÃO",
    "SOLUCAO",
    "SOL. ORAL",
    "SOL ORAL",
    "EMULSÃO",
    "EMULSAO",
    "ELIXIR",
    "ÓLEO",
    "OLEO",
  ];

  for (const termo of termosLiquidos) {
    if (apresentacao.includes(termo) || nome.includes(termo)) return true;
  }

  // Qualquer FRASCO (que não seja Frasco-Ampola) é liberado inteiro
  if (apresentacao.startsWith("FRASCO") || apresentacao === "FR") {
    return true;
  }

  return false;
}

/**
 * Extrai o volume em mL apenas a partir do RÓTULO (apresentação ou nome).
 *
 * O campo `volume_frasco_ml` não é mais usado para cálculo: líquidos são
 * dispensados por frasco fechado. Se o rótulo não trouxer volume, retorna null
 * para o chamador decidir (ex.: usar a duração padrão).
 *
 * Ex: "GOTAS FRASCO 60 ML" -> 60, "FRASCO 100 ML" -> 100.
 */
export function extrairVolumeMl(med) {
  if (!med) return null;

  const texto = `${med.apresentacao || ""} ${med.nome || ""}`.toUpperCase();

  // Procura padrão como 100 ML, 100ML, 20 ML, 1000 ML
  const matchMl = texto.match(/(\d+(?:[.,]\d+)?)\s*(?:ML|MLS)\b/i);
  if (matchMl) {
    const val = parseFloat(matchMl[1].replace(",", "."));
    if (!isNaN(val) && val > 0) return val;
  }

  // Gotas sem volume explícito costumam vir em frasco de 20 mL.
  if (texto.includes("GOTAS")) {
    return 20;
  }

  // Xarope/suspensão sem volume explícito costumam vir em frasco de 100 mL.
  if (texto.includes("XAROPE") || texto.includes("SUSPENS")) {
    return 100;
  }

  return null;
}

/**
 * Converte quantidade de gotas para mL.
 * @param {number} gotas 
 * @returns {number} mL
 */
export function converterGotasParaMl(gotas) {
  const g = Number(gotas) || 0;
  return Number((g / GOTAS_POR_ML).toFixed(2));
}

/**
 * Converte mL para quantidade de gotas.
 * @param {number} ml 
 * @returns {number} gotas
 */
export function converterMlParaGotas(ml) {
  const m = Number(ml) || 0;
  return Math.round(m * GOTAS_POR_ML);
}

/**
 * Regra hospitalar de dispensação de líquidos: a farmácia entrega sempre
 * FRASCO FECHADO INTEIRO (nunca fração, nunca mL avulso).
 *
 * O médico prescreve a posologia normalmente (gotas/mL) para a enfermagem,
 * mas a quantidade que segue para a Farmácia é o número de frascos inteiros.
 * O padrão é 1 frasco; o médico pode aumentar manualmente (2, 3...).
 *
 * @param {object} prescricao
 * @returns {number} quantidade de frascos inteiros (mínimo 1)
 */
export function quantidadeFrascosDispensacao(prescricao) {
  const bruto =
    prescricao?.frascos_dispensa ??
    prescricao?.quantidade_frascos ??
    prescricao?.quantidadeFrascos ??
    prescricao?.frascos ??
    1;
  const n = Math.floor(Number(bruto));
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/**
 * Identifica se a prescrição é de um medicamento líquido multidose,
 * que deve ser dispensado por frasco fechado inteiro.
 */
export function isPrescricaoLiquida(prescricao) {
  if (!prescricao) return false;
  if (
    prescricao.is_liquido === true ||
    prescricao.is_liquido === 1 ||
    prescricao.is_liquido === "true"
  ) {
    return true;
  }
  const unidade = String(prescricao.unidade_dose || "").toLowerCase();
  if (unidade === "gotas" || unidade === "ml") return true;
  return isLiquido({
    nome: prescricao.medicamentoNome || prescricao.medicamento_nome || "",
    apresentacao: prescricao.apresentacao || "",
    is_liquido: prescricao.is_liquido,
  });
}

/**
 * Calcula quantos dias um frasco durará para o paciente com base no consumo diário em mL.
 * Retorna null quando não há volume/consumo válido (o chamador aplica a duração padrão).
 * @param {number} volumeFrascoMl
 * @param {number} consumoDiarioMl
 * @returns {number|null} dias inteiros de duração
 */
export function calcularDuracaoFrascoDias(volumeFrascoMl, consumoDiarioMl) {
  const vol = Number(volumeFrascoMl);
  const consumo = Number(consumoDiarioMl);
  if (!Number.isFinite(vol) || vol <= 0) return null;
  if (!Number.isFinite(consumo) || consumo <= 0) return null;
  return Math.max(1, Math.floor(vol / consumo));
}
