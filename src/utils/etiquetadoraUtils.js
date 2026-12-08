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

/** Formata o código de 13 dígitos para o arquivo TXT (5 zeros + base 4 + seq 4, ex.: 0000033610001). */
export function formatarCodigo13Digitos(codigoBase, sequencial) {
  const base = normalizarCodigoBase(codigoBase).slice(-4).padStart(4, "0");
  const num = Number(sequencial);
  if (!base || !Number.isInteger(num) || num < 1) return "";
  const seq = String(num).padStart(4, "0");
  return `${base}${seq}`.padStart(13, "0");
}

/** Classifica o medicamento para o campo final do arquivo TXT. */
export function classificarTipoEtiqueta(medicamento) {
  if (medicamentoMav(medicamento)) return "alta_vigilancia";
  if (medicamentoControlado(medicamento)) return "CONTROLADO";
  return "COMUM";
}

/**
 * Monta a linha única do arquivo `.txt` para a etiquetadora:
 * `NOME CONCENTRACAO APRESENTACAO;LOTE;0000033610001;COMUM`.
 * `rotulo` (opcional) é o texto configurado pela TI para o tipo classificado;
 * quando ausente, usa a classificação automática.
 */
export function montarLinhaTxtEtiquetadora({ medicamento, lote, etiqueta, rotulo }) {
  const limparCampo = (v) =>
    String(v ?? "")
      .replace(/;/g, " ")
      .replace(/\r\n|\r|\n/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase();

  const descPartes = [
    medicamento?.nome || etiqueta?.medicamento_nome || "",
    medicamento?.concentracao || etiqueta?.concentracao || "",
    medicamento?.apresentacao || "",
  ]
    .map(limparCampo)
    .filter(Boolean);
  const descricao = Array.from(new Set(descPartes)).join(" ").slice(0, 80);

  const loteTxt = limparCampo(lote?.numero_lote || etiqueta?.numero_lote || "") || "S/LOTE";
  const base = etiqueta?.codigo_base || extrairCodigoBaseDoMedicamento(medicamento);
  const seq = etiqueta?.sequencial || 1;
  const codigo13 = formatarCodigo13Digitos(base, seq);
  const rotuloConfigurado = String(rotulo ?? "").replace(/;/g, " ").trim();
  const tipo =
    rotuloConfigurado ||
    classificarTipoEtiqueta(
      medicamento || {
        portaria_344: etiqueta?.controlado,
        is_mav: etiqueta?.mav,
      }
    );

  return `${descricao};${loteTxt};${codigo13};${tipo}`;
}

/** Interpreta um código lido pelo leitor (`3361-0001`, `123+001` ou 13 dígitos `0000033610001`). */
export function interpretarCodigoEtiqueta(raw) {
  const limpo = String(raw ?? "").trim().toUpperCase();
  if (!limpo) return null;

  const match13 = limpo.match(/^0*(\d{4})(\d{4})$/);
  if (match13 && limpo.length >= 8 && /^\d+$/.test(limpo)) {
    const codigoBase = normalizarCodigoBase(match13[1]);
    const sequencial = Number(match13[2]);
    return {
      codigo: formatarCodigoUnitario(codigoBase, sequencial),
      codigoBase,
      sequencial,
    };
  }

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

/** Rótulo legível do canal usado em uma impressão de etiqueta. */
export function rotuloCanalImpressao(canal) {
  const chave = String(canal || "").trim().toLowerCase();
  if (!chave) return "—";
  const mapa = {
    txt: "Pasta .TXT",
    hl7: "Tracker HL7",
    termica: "Impressora térmica",
    spooler: "Impressora térmica",
    zpl_tcp: "ZPL (rede)",
    tspl_tcp: "TSPL (rede)",
  };
  return mapa[chave] || chave;
}

/**
 * Converte um timestamp ISO (UTC) para o dia local (YYYY-MM-DD), que é o que o
 * operador enxerga no relógio. Datas já em YYYY-MM-DD passam intactas.
 */
export function dataLocalDaImpressao(valor) {
  const texto = String(valor || "").trim();
  if (!texto) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto;
  const data = new Date(texto);
  if (Number.isNaN(data.getTime())) return texto.slice(0, 10);
  const local = new Date(data.getTime() - data.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

/**
 * Filtra impressões por funcionário (nome ou id) e por período (de/até em
 * YYYY-MM-DD). Datas ausentes não eliminam a linha.
 */
export function filtrarImpressoes(linhas, { funcionario = "", de = "", ate = "" } = {}) {
  const alvo = String(funcionario || "").trim().toLowerCase();
  return (linhas || []).filter((linha) => {
    if (alvo) {
      const nome = String(linha?.usuario_nome || "").toLowerCase();
      const id = String(linha?.usuario_id || "").toLowerCase();
      if (nome !== alvo && id !== alvo) return false;
    }
    const data = dataLocalDaImpressao(linha?.data_hora || linha?.created_at);
    if (de && data && data < de) return false;
    if (ate && data && data > ate) return false;
    return true;
  });
}

/**
 * Agrupa impressões por funcionário, somando etiquetas e operações e
 * mantendo a última atividade. Ordena do maior volume para o menor.
 */
export function agregarImpressoesPorFuncionario(linhas) {
  const mapa = new Map();
  for (const linha of linhas || []) {
    const chave = String(linha?.usuario_id || linha?.usuario_nome || "desconhecido");
    const atual = mapa.get(chave) || {
      usuario_id: linha?.usuario_id || "",
      usuario_nome: linha?.usuario_nome || "Operador",
      etiquetas: 0,
      operacoes: 0,
      ultima: "",
    };
    atual.etiquetas += Number(linha?.quantidade) || 0;
    atual.operacoes += 1;
    const quando = String(linha?.data_hora || linha?.created_at || "");
    if (quando > atual.ultima) atual.ultima = quando;
    mapa.set(chave, atual);
  }
  return [...mapa.values()].sort((a, b) => b.etiquetas - a.etiquetas);
}
