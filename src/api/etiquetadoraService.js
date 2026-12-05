/**
 * Serviço da Etiquetadora.
 *
 * Responsabilidades:
 *  - listar medicamentos com estoque na farmácia;
 *  - garantir/atribuir o código-base do medicamento;
 *  - gerar e persistir códigos unitizados (`123+001`);
 *  - montar e enviar a mensagem HL7 ao tracker (TCP 21000).
 *
 * A impressão é sempre feita pelo tracker do fornecedor. Este módulo só
 * entrega a mensagem; não fala TSPL/ZPL com a impressora.
 */

import { invoke } from "@tauri-apps/api/core";
import { db } from "@/api/db";
import {
  extrairCodigoBaseDoMedicamento,
  filtrarComEstoque,
  formatarDataValidade,
  gerarCodigos,
  medicamentoControlado,
  medicamentoMav,
  montarMensagemHL7,
  normalizarCodigoBase,
  proximaSequencia,
  respostaIndicaErro,
} from "@/utils/etiquetadoraUtils";

const TRACKER_HOST_KEY = "zorion_tracker_host";
const TRACKER_PORTA_KEY = "zorion_tracker_porta";
const TRACKER_PORTA_PADRAO = 21000;
const TRACKER_HOST_PADRAO = "127.0.0.1";
const LIMITE_ETIQUETAS = 10000;

export function carregarConfiguracaoTracker() {
  try {
    const porta = Number(localStorage.getItem(TRACKER_PORTA_KEY));
    return {
      host: localStorage.getItem(TRACKER_HOST_KEY) || TRACKER_HOST_PADRAO,
      porta: Number.isInteger(porta) && porta > 0 ? porta : TRACKER_PORTA_PADRAO,
    };
  } catch {
    return { host: TRACKER_HOST_PADRAO, porta: TRACKER_PORTA_PADRAO };
  }
}

export function salvarConfiguracaoTracker({ host, porta }) {
  const hostLimpo = String(host ?? "").trim();
  const portaLimpa = Number(porta);

  if (!/^[a-zA-Z0-9.\-:\[\]]{1,253}$/.test(hostLimpo)) {
    throw new Error("Host inválido. Use um IP ou nome de máquina, sem espaços.");
  }
  if (!Number.isInteger(portaLimpa) || portaLimpa < 1 || portaLimpa > 65535) {
    throw new Error("Porta inválida. Use um número entre 1 e 65535.");
  }

  try {
    localStorage.setItem(TRACKER_HOST_KEY, hostLimpo);
    localStorage.setItem(TRACKER_PORTA_KEY, String(portaLimpa));
  } catch {
    throw new Error("Não foi possível salvar a configuração do tracker.");
  }

  return { host: hostLimpo, porta: portaLimpa };
}

function ordenarLotes(lotes = []) {
  return [...lotes].sort((a, b) => {
    const validadeA = String(a?.data_validade || "");
    const validadeB = String(b?.data_validade || "");
    if (!validadeA && !validadeB) return 0;
    if (!validadeA) return 1;
    if (!validadeB) return -1;
    return validadeA.localeCompare(validadeB);
  });
}

/** Lista medicamentos com estoque central (e, opcionalmente, satélite). */
export async function listarMedicamentosComEstoque(incluirSatelite = false) {
  const [medicamentos, lotes] = await Promise.all([
    db.entities.Medicamento.list("nome"),
    db.entities.Lote.list(),
  ]);

  const lotesPorMedicamento = new Map();
  for (const lote of lotes) {
    const chave = lote?.medicamento_id || lote?.medicamentoId;
    if (!chave) continue;
    if (!lotesPorMedicamento.has(chave)) lotesPorMedicamento.set(chave, []);
    lotesPorMedicamento.get(chave).push(lote);
  }

  // O saldo real da Central é a soma dos lotes ativos; `estoque_atual` só é
  // usado como fallback para cadastros antigos que ainda não têm lote.
  const comEstoqueReal = medicamentos.map((medicamento) => {
    const lotesMedicamento = lotesPorMedicamento.get(medicamento.id) || [];
    const lotesAtivos = lotesMedicamento.filter((lote) => lote.status !== "Inativo");
    const soma = lotesAtivos.reduce(
      (total, lote) => total + (Number(lote.quantidade_atual) || 0),
      0
    );
    const estoqueCentral =
      lotesAtivos.length > 0 ? soma : Number(medicamento.estoque_atual) || 0;

    return {
      ...medicamento,
      estoque_atual: estoqueCentral,
      codigo_base: extrairCodigoBaseDoMedicamento(medicamento),
      lotes: ordenarLotes(lotesAtivos),
    };
  });

  return filtrarComEstoque(comEstoqueReal, { incluirSatelite }).sort((a, b) =>
    String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR")
  );
}

/** Atribui um código-base novo a um medicamento que ainda não tem. */
export async function definirCodigoBase(medicamentoId) {
  const id = String(medicamentoId || "").trim();
  if (!id) throw new Error("Medicamento inválido.");

  const linhas = await invoke("query_postgres_params", {
    query: `SELECT COALESCE(MAX(CASE WHEN "codigo_base" ~ '^[0-9]+$' THEN "codigo_base"::INTEGER ELSE 0 END), 0) AS max_num
            FROM "Medicamento"`,
    params: [],
  });
  const proximo = Number(linhas?.[0]?.max_num || 0) + 1;
  const base = normalizarCodigoBase(proximo);

  await invoke("execute_postgres_params", {
    query: `UPDATE "Medicamento" SET "codigo_base" = $1 WHERE "id" = $2`,
    params: [base, id],
  });

  await db.logAction("Atualizar", "Medicamento", id, {
    codigo_base: base,
    origem: "etiquetadora",
  });

  return base;
}

export async function proximaSequenciaMedicamento(medicamentoId) {
  const linhas = await invoke("query_postgres_params", {
    query: `SELECT COALESCE(MAX("sequencial"), 0) AS max_seq
            FROM "MedicamentoEtiqueta"
            WHERE "medicamento_id" = $1 AND "deleted_at" IS NULL`,
    params: [String(medicamentoId)],
  });
  return Number(linhas?.[0]?.max_seq || 0) + 1;
}

export async function listarEtiquetasRecentes(limite = 100) {
  const total = Math.min(Math.max(Number(limite) || 100, 1), 500);
  return await invoke("query_postgres_params", {
    query: `SELECT "id", "medicamento_id", "medicamento_nome", "concentracao",
                   "codigo_base", "sequencial", "codigo", "lote_id", "numero_lote",
                   "data_validade", "controlado", "mav", "status", "impressa_em", "created_at"
            FROM "MedicamentoEtiqueta"
            WHERE "deleted_at" IS NULL
            ORDER BY "created_at" DESC
            LIMIT $1`,
    params: [total],
  });
}

function inserirEmLotes(colunas, registros, tamanhoLote = 200) {
  const consultas = [];
  for (let inicio = 0; inicio < registros.length; inicio += tamanhoLote) {
    const bloco = registros.slice(inicio, inicio + tamanhoLote);
    const valores = [];
    const placeholders = bloco.map((registro, linha) => {
      const campos = colunas.map((coluna, colunaIndice) => {
        valores.push(registro[coluna] ?? null);
        return `$${linha * colunas.length + colunaIndice + 1}`;
      });
      return `(${campos.join(", ")})`;
    });

    consultas.push({
      query: `INSERT INTO "MedicamentoEtiqueta" (${colunas
        .map((coluna) => `"${coluna}"`)
        .join(", ")}) VALUES ${placeholders.join(", ")}`,
      params: valores,
    });
  }
  return consultas;
}

/**
 * Gera e persiste N códigos unitizados para um medicamento.
 * A quantidade é limitada e o sequencial continua do último já emitido.
 */
export async function gerarEtiquetas({ medicamento, lote, quantidade }) {
  if (!medicamento?.id) throw new Error("Selecione um medicamento.");

  const total = Number(quantidade);
  if (!Number.isInteger(total) || total < 1 || total > LIMITE_ETIQUETAS) {
    throw new Error(`Quantidade inválida. Informe de 1 a ${LIMITE_ETIQUETAS}.`);
  }

  const codigoBase = extrairCodigoBaseDoMedicamento(medicamento);
  if (!codigoBase) {
    throw new Error(
      "Medicamento sem código-base. Defina o código-base antes de gerar etiquetas."
    );
  }

  const inicio = await proximaSequenciaMedicamento(medicamento.id);
  const codigos = gerarCodigos(codigoBase, inicio, total);
  if (codigos.length !== total) {
    throw new Error("Não foi possível gerar os códigos unitizados.");
  }

  const agora = new Date().toISOString();
  const controlado = medicamentoControlado(medicamento);
  const mav = medicamentoMav(medicamento);
  const validade = formatarDataValidade(lote?.data_validade);

  const registros = codigos.map((codigo, indice) => ({
    id: crypto.randomUUID(),
    medicamento_id: medicamento.id,
    medicamento_nome: medicamento.nome || "",
    concentracao: medicamento.concentracao || medicamento.apresentacao || "",
    codigo_base: codigoBase,
    sequencial: inicio + indice,
    codigo,
    lote_id: lote?.id || null,
    numero_lote: lote?.numero_lote || null,
    data_validade: validade || null,
    controlado,
    mav,
    status: "gerada",
    created_at: agora,
  }));

  const colunas = [
    "id",
    "medicamento_id",
    "medicamento_nome",
    "concentracao",
    "codigo_base",
    "sequencial",
    "codigo",
    "lote_id",
    "numero_lote",
    "data_validade",
    "controlado",
    "mav",
    "status",
    "created_at",
  ];

  for (const consulta of inserirEmLotes(colunas, registros)) {
    await invoke("execute_postgres_params", consulta);
  }

  await db.logAction("Gerar", "MedicamentoEtiqueta", medicamento.id, {
    codigo_base: codigoBase,
    quantidade: total,
    primeiro: codigos[0],
    ultimo: codigos[codigos.length - 1],
    lote: lote?.numero_lote || null,
  });

  return registros;
}

function montarMensagemParaEtiquetas(etiquetas = []) {
  if (!etiquetas.length) throw new Error("Nenhuma etiqueta para enviar.");
  const primeira = etiquetas[0];

  return montarMensagemHL7({
    itens: etiquetas.map((etiqueta) => ({
      sequencial: etiqueta.sequencial,
      codigo: etiqueta.codigo,
    })),
    medicamento: {
      nome: primeira.medicamento_nome,
      concentracao: primeira.concentracao,
      portaria_344: primeira.controlado,
      is_mav: primeira.mav,
    },
    lote: {
      numero_lote: primeira.numero_lote,
      data_validade: primeira.data_validade,
    },
  });
}

async function marcarComoImpressas(etiquetas = []) {
  const ids = etiquetas.map((etiqueta) => etiqueta.id).filter(Boolean);
  if (!ids.length) return;

  const placeholders = ids.map((_, indice) => `$${indice + 2}`).join(", ");
  await invoke("execute_postgres_params", {
    query: `UPDATE "MedicamentoEtiqueta"
            SET "status" = 'impressa', "impressa_em" = $1
            WHERE "id" IN (${placeholders})`,
    params: [new Date().toISOString(), ...ids],
  });
}

/** Envia as etiquetas ao tracker. Retorna a mensagem, a resposta e o erro. */
export async function enviarEtiquetasParaTracker({
  etiquetas,
  config = carregarConfiguracaoTracker(),
}) {
  const mensagem = montarMensagemParaEtiquetas(etiquetas);
  const resposta = await invoke("enviar_hl7_tracker", {
    host: config.host,
    porta: config.porta,
    mensagem,
  });

  const textoResposta = String(resposta ?? "").trim();
  const erro = respostaIndicaErro(textoResposta);

  if (!erro) {
    await marcarComoImpressas(etiquetas);
    await db.logAction("Imprimir", "MedicamentoEtiqueta", etiquetas[0]?.medicamento_id || "", {
      quantidade: etiquetas.length,
      host: config.host,
      porta: config.porta,
      resposta: textoResposta || "(sem resposta)",
    });
  }

  return { mensagem, resposta: textoResposta, erro };
}

/** Reimprime uma etiqueta já existente (mesmo código, mesmo lote). */
export async function reimprimirEtiqueta(etiqueta, config = carregarConfiguracaoTracker()) {
  return enviarEtiquetasParaTracker({ etiquetas: [etiqueta], config });
}

/** Prévia da mensagem sem gravar nem enviar. */
export function montarPreviaHL7({ itens, medicamento, lote }) {
  return montarMensagemHL7({ itens, medicamento, lote });
}

/** Atalho usado pela tela para saber se já existe sequência emitida. */
export function calcularProximaSequencia(etiquetas = []) {
  return proximaSequencia(etiquetas);
}
