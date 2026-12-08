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
import { db, ensureTable, garantirEscritaPermitida } from "@/api/db";
import { ehErroDeSchema, mensagemErroSchemaTabela } from "@/utils/dbErros";
import {
  gerarEtiquetasTSPL,
  gerarEtiquetasZPL,
  textoParaBytes,
} from "@/utils/thermalPrinterUtils";
import {
  escapeHtml,
  getLocalDateString,
  getLocalTimeString,
} from "@/utils/separacaoUtils";
import {
  classificarTipoEtiqueta,
  extrairCodigoBaseDoMedicamento,
  filtrarComEstoque,
  formatarDataValidade,
  gerarCodigoBaseAleatorio,
  gerarCodigos,
  medicamentoControlado,
  medicamentoMav,
  montarLinhaTxtEtiquetadora,
  montarMensagemHL7,
  normalizarCodigoBase,
  proximaSequencia,
  respostaIndicaErro,
} from "@/utils/etiquetadoraUtils";
import {
  LAYOUTS_PADRAO,
  normalizarLayouts,
  resolverRotuloLayout,
} from "@/utils/etiquetaLayoutUtils";

function getOperadorAtual() {
  try {
    const raw =
      localStorage.getItem("pharma_user") ||
      localStorage.getItem("zorion_current_user");
    const u = raw ? JSON.parse(raw) : null;
    return {
      id: u?.id || "",
      nome: u?.nome || u?.full_name || u?.login || "Operador",
    };
  } catch {
    return { id: "", nome: "Operador" };
  }
}

function sqlLit(v) {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") return String(v);
  return `'${String(v).replace(/'/g, "''")}'`;
}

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

/** Garante que todo medicamento listado já possua um codigo_base de 4 dígitos único no banco. */
async function garantirCodigosBaseAutomaticos(medicamentos = []) {
  const usados = new Set(
    medicamentos.map((m) => extrairCodigoBaseDoMedicamento(m)).filter(Boolean)
  );
  const semBase = medicamentos.filter((m) => !extrairCodigoBaseDoMedicamento(m));
  if (semBase.length === 0) return medicamentos;

  for (const med of semBase) {
    const base = gerarCodigoBaseAleatorio(Array.from(usados));
    usados.add(base);
    med.codigo_base = base;
    await invoke("execute_postgres_params", {
      query: `UPDATE "Medicamento" SET "codigo_base" = $1 WHERE "id" = $2`,
      params: [base, med.id],
    }).catch(() => {});
  }
  return medicamentos;
}

/** Lista medicamentos com estoque central (e, opcionalmente, satélite). */
export async function listarMedicamentosComEstoque(incluirSatelite = false) {
  const [medicamentos, lotes] = await Promise.all([
    db.entities.Medicamento.list("nome"),
    db.entities.Lote.list(),
  ]);

  await garantirCodigosBaseAutomaticos(medicamentos);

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

/** Atribui um código-base aleatório de 4 dígitos (1000–9999) único ao medicamento. */
export async function definirCodigoBase(medicamentoId) {
  const id = String(medicamentoId || "").trim();
  if (!id) throw new Error("Medicamento inválido.");

  const linhas = await invoke("query_postgres_params", {
    query: `SELECT "codigo_base" FROM "Medicamento" WHERE "codigo_base" IS NOT NULL`,
    params: [],
  });
  const usados = (linhas || [])
    .map((r) => normalizarCodigoBase(r.codigo_base))
    .filter(Boolean);

  // Reserva atômica: só grava se o código ainda não pertence a outro
  // medicamento. O índice único garante que duas estações nunca fiquem com o
  // mesmo código-base; numa corrida, o UPDATE afeta 0 linhas (ou o índice
  // rejeita com 23505) e tentamos outro código.
  for (let tentativa = 0; tentativa < 10; tentativa += 1) {
    const base = gerarCodigoBaseAleatorio(usados);

    let afetadas = 0;
    try {
      afetadas = await invoke("execute_postgres_params", {
        query: `UPDATE "Medicamento" m
                SET "codigo_base" = $1
                WHERE m."id" = $2
                  AND NOT EXISTS (
                    SELECT 1 FROM "Medicamento" o
                    WHERE o."codigo_base" = $1 AND o."id" <> m."id"
                  )`,
        params: [base, id],
      });
    } catch (err) {
      const msg = String(err || "").toLowerCase();
      if (msg.includes("23505") || msg.includes("unique") || msg.includes("duplicate")) {
        usados.push(base);
        continue;
      }
      throw err;
    }

    if (Number(afetadas) > 0) {
      await db.logAction("Atualizar", "Medicamento", id, {
        codigo_base: base,
        origem: "etiquetadora",
      });
      return base;
    }

    // Outra estação reservou este código entre a leitura e o UPDATE.
    usados.push(base);
  }

  throw new Error(
    "Não foi possível reservar um código-base único. Tente novamente."
  );
}

export async function proximaSequenciaMedicamento(medicamentoId) {
  const linhas = await invoke("query_postgres_params", {
    query: `SELECT COALESCE(MAX("sequencial"), 0) AS max_seq
            FROM "MedicamentoEtiqueta"
            WHERE "medicamento_id" = $1`,
    params: [String(medicamentoId)],
  });
  return Number(linhas?.[0]?.max_seq || 0) + 1;
}

export async function listarEtiquetasRecentes(limite = 200) {
  const total = Math.min(Math.max(Number(limite) || 200, 1), 1000);
  await ensureTable("MedicamentoEtiqueta");
  return await comSchemaEtiqueta(() =>
    invoke("query_postgres_params", {
      query: `SELECT "id", "medicamento_id", "medicamento_nome", "concentracao",
                   "codigo_base", "sequencial", "codigo", "lote_id", "numero_lote",
                   "data_validade", "controlado", "mav", "status",
                   COALESCE("situacao", 'disponivel') AS "situacao",
                   "usuario_id", "usuario_nome", "paciente_id", "paciente_nome",
                   "separacao_id", "horario", "utilizada_em", "retirada_em",
                   "impressa_em", "impresso_por_id", "impresso_por_nome", "created_at"
            FROM "MedicamentoEtiqueta"
            WHERE "deleted_at" IS NULL
            ORDER BY "created_at" DESC
            LIMIT $1`,
      params: [total],
    })
  );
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
 * Executa uma operação na tabela de etiquetas. Se o banco do terminal estiver
 * atrás do schema (coluna/tabela ausente), reaplica o schema uma vez e tenta de
 * novo. Assim o fluxo de TXT não quebra em terminais que ainda não rodaram a
 * atualização, e o erro final orienta a aplicar a migração.
 */
async function comSchemaEtiqueta(operacao) {
  try {
    return await operacao();
  } catch (erro) {
    if (!ehErroDeSchema(erro)) throw erro;
    await ensureTable("MedicamentoEtiqueta", { forcar: true });
    try {
      return await operacao();
    } catch (erroFinal) {
      if (!ehErroDeSchema(erroFinal)) throw erroFinal;
      throw new Error(mensagemErroSchemaTabela("MedicamentoEtiqueta", erroFinal));
    }
  }
}

/**
 * Gera e persiste N códigos unitizados para um medicamento.
 * A quantidade é limitada e o sequencial continua do último já emitido.
 */
export async function gerarEtiquetas({ medicamento, lote, quantidade }) {
  garantirEscritaPermitida("MedicamentoEtiqueta");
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

  const agoraDate = new Date();
  const agora = agoraDate.toISOString();
  const dataOp = getLocalDateString(agoraDate);
  const horaOp = getLocalTimeString(agoraDate);
  const operador = getOperadorAtual();
  const controlado = medicamentoControlado(medicamento);
  const mav = medicamentoMav(medicamento);
  const validade = formatarDataValidade(lote?.data_validade);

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
    "situacao",
    "usuario_id",
    "usuario_nome",
    "created_at",
  ];
  const colSql = colunas.map((c) => `"${c}"`).join(", ");

  // Garante as colunas usadas abaixo (o schema compilado do instalador pode ser
  // mais antigo que esta versão do app).
  await ensureTable("MedicamentoEtiqueta");

  let codigos = [];
  let registros = [];
  let ultimoErro = null;

  for (let tentativa = 0; tentativa < 3; tentativa += 1) {
    const inicio = await proximaSequenciaMedicamento(medicamento.id);
    codigos = gerarCodigos(codigoBase, inicio, total);
    if (codigos.length !== total) {
      throw new Error("Não foi possível gerar os códigos unitizados.");
    }

    registros = codigos.map((codigo, indice) => ({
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
      situacao: "disponivel",
      usuario_id: operador.id,
      usuario_nome: operador.nome,
      created_at: agora,
    }));

    const stmts = ["BEGIN;"];
    for (let i = 0; i < registros.length; i += 200) {
      const bloco = registros.slice(i, i + 200);
      const valuesSql = bloco
        .map((r) => `(${colunas.map((c) => sqlLit(r[c])).join(", ")})`)
        .join(",\n");
      stmts.push(`INSERT INTO "MedicamentoEtiqueta" (${colSql}) VALUES ${valuesSql};`);
    }
    stmts.push("COMMIT;");

    try {
      await comSchemaEtiqueta(() =>
        invoke("execute_postgres", { query: stmts.join("\n") })
      );
      ultimoErro = null;
      break;
    } catch (err) {
      ultimoErro = err;
      const msg = String(err || "").toLowerCase();
      if (!msg.includes("unique") && !msg.includes("23505") && !msg.includes("duplicate")) {
        throw err;
      }
    }
  }

  if (ultimoErro) {
    throw ultimoErro;
  }

  // Log de rastreabilidade best-effort fora da transação principal
  try {
    await db.entities.SeparacaoMovimentacao.create({
      medicamento_id: medicamento.id,
      medicamento_nome: medicamento.nome || "",
      codigo_base: codigoBase,
      etiqueta_codigo: `${codigos[0]}..${codigos[codigos.length - 1]}`,
      tipo: "etiquetagem",
      data_operacao: dataOp,
      hora_operacao: horaOp,
      usuario_id: operador.id,
      usuario_nome: operador.nome,
      numero_lote: lote?.numero_lote || "",
      data_validade: validade || "",
      situacao: "disponivel",
      detalhes: `Geração de ${total} etiquetas (${codigos[0]} até ${codigos[codigos.length - 1]})`,
      created_at: agora,
    });
  } catch {
    // não aborta geração de etiquetas
  }

  try {
    await db.logAction("Gerar", "MedicamentoEtiqueta", medicamento.id, {
      codigo_base: codigoBase,
      quantidade: total,
      primeiro: codigos[0],
      ultimo: codigos[codigos.length - 1],
      lote: lote?.numero_lote || null,
    });
  } catch {
    // log secundário não deve abortar a geração
  }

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
  if (!ids.length) return { atualizadas: 0, erro: null };

  const agora = new Date().toISOString();
  const operador = getOperadorAtual();
  let atualizadas = 0;
  try {
    for (let i = 0; i < ids.length; i += 500) {
      const bloco = ids.slice(i, i + 500);
      const placeholders = bloco.map((_, indice) => `$${indice + 4}`).join(", ");
      const afetadas = await comSchemaEtiqueta(() =>
        invoke("execute_postgres_params", {
          query: `UPDATE "MedicamentoEtiqueta"
                  SET "status" = 'impressa', "impressa_em" = $1,
                      "impresso_por_id" = $2, "impresso_por_nome" = $3
                  WHERE "id" IN (${placeholders})`,
          params: [agora, operador.id || "", operador.nome, ...bloco],
        })
      );
      atualizadas += Number(afetadas) || 0;
    }
    return { atualizadas, erro: null };
  } catch (erro) {
    // A etiqueta já foi impressa/gravada; falhar aqui não deve esconder isso.
    console.warn("[etiquetadora] Falha ao marcar etiquetas como impressas:", erro);
    return { atualizadas, erro: String(erro?.message || erro) };
  }
}

/**
 * Registra no histórico quem imprimiu quais etiquetas, por qual canal e para
 * onde. É best-effort: uma falha de registro nunca impede a impressão em si.
 */
export async function registrarImpressao({
  etiquetas = [],
  canal = "",
  destino = "",
} = {}) {
  if (!etiquetas.length) return null;
  const operador = getOperadorAtual();
  const primeira = etiquetas[0];
  const ultima = etiquetas[etiquetas.length - 1];
  const agora = new Date().toISOString();
  const registro = {
    id: crypto.randomUUID(),
    medicamento_id: primeira?.medicamento_id || "",
    medicamento_nome: primeira?.medicamento_nome || "",
    codigo_base: primeira?.codigo_base || "",
    primeiro_codigo: primeira?.codigo || "",
    ultimo_codigo: ultima?.codigo || "",
    quantidade: etiquetas.length,
    etiqueta_ids: etiquetas.map((etiqueta) => etiqueta.id).filter(Boolean).join(","),
    numero_lote: primeira?.numero_lote || "",
    data_validade: primeira?.data_validade || "",
    canal: String(canal || "").trim(),
    destino: String(destino || "").trim(),
    usuario_id: operador.id || "",
    usuario_nome: operador.nome,
    data_hora: agora,
    created_at: agora,
  };

  try {
    await ensureTable("EtiquetaImpressao");
    await invoke("execute_postgres_params", {
      query: `INSERT INTO "EtiquetaImpressao"
                ("id", "medicamento_id", "medicamento_nome", "codigo_base",
                 "primeiro_codigo", "ultimo_codigo", "quantidade", "etiqueta_ids",
                 "numero_lote", "data_validade", "canal", "destino",
                 "usuario_id", "usuario_nome", "data_hora", "created_at")
              VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      params: [
        registro.id,
        registro.medicamento_id,
        registro.medicamento_nome,
        registro.codigo_base,
        registro.primeiro_codigo,
        registro.ultimo_codigo,
        registro.quantidade,
        registro.etiqueta_ids,
        registro.numero_lote,
        registro.data_validade,
        registro.canal,
        registro.destino,
        registro.usuario_id,
        registro.usuario_nome,
        registro.data_hora,
        registro.created_at,
      ],
    });
  } catch (erro) {
    console.warn("[etiquetadora] Falha ao registrar impressão:", erro);
  }

  try {
    await db.logAction("Imprimir", "EtiquetaImpressao", registro.id, {
      canal: registro.canal,
      destino: registro.destino,
      quantidade: registro.quantidade,
      inicio: registro.primeiro_codigo,
      fim: registro.ultimo_codigo,
      operador: registro.usuario_nome,
    });
  } catch {
    // log secundário não interrompe
  }

  return registro;
}

/** Histórico de impressões (mais recentes primeiro). */
export async function listarImpressoes(limite = 500) {
  const total = Math.min(Math.max(Number(limite) || 500, 1), 2000);
  await ensureTable("EtiquetaImpressao");
  return await invoke("query_postgres_params", {
    query: `SELECT * FROM "EtiquetaImpressao"
            WHERE "deleted_at" IS NULL
            ORDER BY "data_hora" DESC
            LIMIT $1`,
    params: [total],
  }).catch(() => []);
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
    await registrarImpressao({
      etiquetas,
      canal: "hl7",
      destino: `${config.host}:${config.porta}`,
    });
  }

  return { mensagem, resposta: textoResposta, erro };
}

// ─── Fila de Etiquetagem (Central -> Etiquetadora -> Satélite) ───────────────

export async function listarFilaEtiquetagem() {
  const rows = await invoke("query_postgres_params", {
    query: `SELECT t.*, l."data_validade" AS lote_validade
            FROM "TransferenciaPendente" t
            LEFT JOIN "Lote" l ON l."id" = t."lote_id"
            WHERE t."deleted_at" IS NULL
              AND t."status" = 'Em Etiquetagem'
            ORDER BY t."created_at" ASC`,
    params: [],
  }).catch(() => []);
  return (rows || []).map((r) => ({
    ...r,
    data_validade: r.data_validade || r.lote_validade || "",
    qtd_etiquetada: Number(r.qtd_etiquetada || 0),
    quantidade: Number(r.quantidade || 0),
  }));
}

export async function registrarProgressoEtiquetagem(transferenciaId, qtdAdicional) {
  const id = String(transferenciaId || "").trim();
  const qtd = Number(qtdAdicional || 0);
  if (!id || qtd <= 0) return;
  await invoke("execute_postgres_params", {
    query: `UPDATE "TransferenciaPendente"
            SET "qtd_etiquetada" = COALESCE("qtd_etiquetada", 0) + $1
            WHERE "id" = $2`,
    params: [qtd, id],
  });
}

export async function concluirEtiquetagemTransferencia(transferencia) {
  garantirEscritaPermitida("TransferenciaPendente");
  if (!transferencia?.id) throw new Error("Item da fila inválido.");
  const operador = getOperadorAtual();
  const agora = new Date().toISOString();

  await invoke("execute_postgres_params", {
    query: `UPDATE "TransferenciaPendente"
            SET "status" = 'Pendente',
                "etiquetado_por" = $1,
                "etiquetado_em" = $2
            WHERE "id" = $3 AND "status" = 'Em Etiquetagem'`,
    params: [operador.nome, agora, transferencia.id],
  });

  await db.logAction("EtiquetagemConcluida", "TransferenciaPendente", transferencia.id, {
    medicamento: transferencia.medicamento_nome,
    lote: transferencia.numero_lote,
    quantidade: transferencia.quantidade,
    qtd_etiquetada: transferencia.qtd_etiquetada,
    operador: operador.nome,
  });

  try {
    await db.entities.NotificacaoFarmacia.create({
      titulo: `Etiquetagem concluída: ${transferencia.medicamento_nome}`,
      mensagem: `Lote ${transferencia.numero_lote || "S/L"} (${transferencia.quantidade} un.) pronto para recebimento na Satélite.`,
      tipo: "etiquetagem_concluida",
      lida: false,
      modulo: "satelite",
      created_at: agora,
    });
  } catch {
    // best-effort
  }
}

/** Reimprime uma etiqueta já existente (mesmo código, mesmo lote) sem gerar novo código. */
export async function reimprimirEtiqueta(etiqueta, config = carregarConfiguracaoTracker()) {
  const res = await enviarEtiquetasParaTracker({ etiquetas: [etiqueta], config });
  const agora = new Date().toISOString();
  const operador = getOperadorAtual();
  try {
    await db.entities.SeparacaoMovimentacao.create({
      medicamento_id: etiqueta.medicamento_id || "",
      medicamento_nome: etiqueta.medicamento_nome || "",
      codigo_base: etiqueta.codigo_base || "",
      etiqueta_codigo: etiqueta.codigo || "",
      tipo: "reimpressao",
      data_operacao: agora.slice(0, 10),
      hora_operacao: agora.slice(11, 19),
      usuario_id: operador.id,
      usuario_nome: operador.nome,
      numero_lote: etiqueta.numero_lote || "",
      data_validade: etiqueta.data_validade || "",
      situacao: etiqueta.situacao || "disponivel",
      detalhes: "Reimpressão de etiqueta unitária via Tracker HL7",
      created_at: agora,
    });
  } catch {
    // best-effort
  }
  return res;
}

/** Cancela uma unidade (nunca poderá ser utilizada nem reutilizada). */
export async function cancelarEtiqueta(etiqueta, motivo = "Cancelada pelo operador") {
  garantirEscritaPermitida("MedicamentoEtiqueta");
  if (!etiqueta?.id) throw new Error("Etiqueta inválida.");
  if (etiqueta.situacao === "utilizada") {
    throw new Error("Não é possível cancelar uma unidade já utilizada em separação.");
  }
  await ensureTable("MedicamentoEtiqueta");
  const agoraDate = new Date();
  const agora = agoraDate.toISOString();
  const operador = getOperadorAtual();
  await invoke("execute_postgres_params", {
    query: `UPDATE "MedicamentoEtiqueta" SET "situacao" = 'cancelada', "cancelada_em" = $1 WHERE "id" = $2`,
    params: [agora, etiqueta.id],
  });
  try {
    await db.entities.SeparacaoMovimentacao.create({
      medicamento_id: etiqueta.medicamento_id || "",
      medicamento_nome: etiqueta.medicamento_nome || "",
      codigo_base: etiqueta.codigo_base || "",
      etiqueta_codigo: etiqueta.codigo || "",
      tipo: "cancelamento",
      data_operacao: getLocalDateString(agoraDate),
      hora_operacao: getLocalTimeString(agoraDate),
      usuario_id: operador.id,
      usuario_nome: operador.nome,
      numero_lote: etiqueta.numero_lote || "",
      data_validade: etiqueta.data_validade || "",
      situacao: "cancelada",
      detalhes: motivo,
      created_at: agora,
    });
  } catch {
    // best-effort
  }
  await db.logAction("Cancelar", "MedicamentoEtiqueta", etiqueta.id, {
    codigo: etiqueta.codigo,
    motivo,
  });
}

/** Gera código de barras Code 39 simples em SVG nítido para impressão térmica direta. */
const CODE39_MAP = {
  "0": "nnnwwnwnn", "1": "wnnwnnnnw", "2": "nnwwnnnnw", "3": "wnwwnnnnn",
  "4": "nnnwwnnnw", "5": "wnnwwnnnn", "6": "nnwwwnnnn", "7": "nnnwnnwnw",
  "8": "wnnwnnwnn", "9": "nnwwnnwnn", "-": "nwnnnnwnw", "+": "nwnnnwnwn",
  "*": "nwnnwnwnn",
};

function gerarSvgCode39(texto) {
  const limpo = String(texto || "").toUpperCase();
  if (!/^[0-9\-+]+$/.test(limpo)) {
    throw new Error(`Código incompatível com Code39: ${texto}`);
  }
  const cod = `*${limpo}*`;
  const quietZone = 10;
  let x = quietZone;
  const bars = [];
  for (const ch of cod) {
    const pat = CODE39_MAP[ch];
    for (let i = 0; i < pat.length; i += 1) {
      const w = pat[i] === "w" ? 3 : 1;
      if (i % 2 === 0) {
        bars.push(`<rect x="${x}" y="0" width="${w}" height="34" fill="#000"/>`);
      }
      x += w;
    }
    x += 1;
  }
  x += quietZone;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x} 34" width="100%" height="32" preserveAspectRatio="none">${bars.join("")}</svg>`;
}

const CONFIG_PASTA_TXT_KEY = "zorion_etiquetadora_pasta_txt";

export function carregarConfigPastaTxt() {
  try {
    const raw = localStorage.getItem(CONFIG_PASTA_TXT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        pasta: parsed.pasta || "",
        nomeArquivo: parsed.nomeArquivo || "etiqueta.txt",
      };
    }
  } catch {
    // ignore
  }
  return {
    pasta: "",
    nomeArquivo: "etiqueta.txt",
  };
}

export function salvarConfigPastaTxt({ pasta, nomeArquivo }) {
  const pastaLimpa = String(pasta ?? "").trim();
  const nomeLimpo = String(nomeArquivo ?? "").trim() || "etiqueta.txt";
  if (!pastaLimpa) {
    throw new Error("Informe o caminho da pasta compartilhada (ex.: \\\\SERVIDOR\\Etiquetas ou C:\\Etiquetas).");
  }
  const cfg = { pasta: pastaLimpa, nomeArquivo: nomeLimpo };
  localStorage.setItem(CONFIG_PASTA_TXT_KEY, JSON.stringify(cfg));
  return cfg;
}

// ─── Rótulos do TXT (COMUM / alta_vigilancia / CONTROLADO + customizados) ─────

export const CONFIG_KEY_LAYOUTS_ETIQUETA = "etiqueta_layouts";

/** Lê os layouts salvos no banco e devolve sempre uma lista válida. */
export async function carregarLayoutsEtiqueta() {
  try {
    const linhas = await invoke("query_postgres_params", {
      query: `SELECT "valor" FROM "ConfigTI" WHERE "id" = $1 LIMIT 1`,
      params: [CONFIG_KEY_LAYOUTS_ETIQUETA],
    });
    const bruto = linhas?.[0]?.valor;
    if (!bruto) return normalizarLayouts(LAYOUTS_PADRAO);
    const parsed = typeof bruto === "string" ? JSON.parse(bruto) : bruto;
    return normalizarLayouts(parsed);
  } catch (erro) {
    console.warn("[etiquetadora] Falha ao carregar layouts do TXT:", erro);
    return normalizarLayouts(LAYOUTS_PADRAO);
  }
}

/** Salva a lista de layouts no banco (ConfigTI). Devolve a lista normalizada. */
export async function salvarLayoutsEtiqueta(layouts) {
  const normalizados = normalizarLayouts(layouts);
  const operador = getOperadorAtual();
  const agora = new Date().toISOString();

  await ensureTable("ConfigTI");
  await invoke("execute_postgres_params", {
    query: `INSERT INTO "ConfigTI" ("id", "valor", "updated_by", "updated_at", "created_at")
            VALUES ($1, $2, $3, $4, $4)
            ON CONFLICT ("id") DO UPDATE
            SET "valor" = EXCLUDED."valor",
                "updated_by" = EXCLUDED."updated_by",
                "updated_at" = EXCLUDED."updated_at"`,
    params: [
      CONFIG_KEY_LAYOUTS_ETIQUETA,
      JSON.stringify(normalizados),
      operador.nome,
      agora,
    ],
  });

  try {
    await db.logAction("Configurar", "ConfigTI", CONFIG_KEY_LAYOUTS_ETIQUETA, {
      layouts: normalizados.map((layout) => ({
        id: layout.id,
        tipo: layout.tipo,
        nome: layout.nome,
      })),
    });
  } catch {
    // log secundário não deve interromper
  }

  return normalizados;
}

/**
 * Monta a linha do TXT aplicando o rótulo configurado para o tipo classificado.
 * O tipo NUNCA é escolhido manualmente: é sempre a classificação automática.
 */
export function montarLinhaTxtComLayouts({ medicamento, lote, etiqueta, layouts }) {
  const tipo = classificarTipoEtiqueta(
    medicamento || {
      portaria_344: etiqueta?.controlado,
      is_mav: etiqueta?.mav,
    }
  );
  const rotulo = resolverRotuloLayout(layouts, tipo);
  return montarLinhaTxtEtiquetadora({
    medicamento,
    lote,
    etiqueta,
    rotulo,
  });
}

/**
 * Grava 1 único arquivo `.txt` com 1 linha contendo o código inicial do lote (13 dígitos)
 * na pasta compartilhada da etiquetadora.
 */
export async function enviarEtiquetaParaPastaTxt({
  medicamento,
  lote,
  etiquetas = [],
  configPasta = carregarConfigPastaTxt(),
}) {
  if (!etiquetas.length) throw new Error("Nenhuma etiqueta gerada para gravar.");
  if (!configPasta?.pasta?.trim()) {
    throw new Error("Configure a Pasta Compartilhada (.txt) no botão 'Pasta .TXT' no topo antes de imprimir.");
  }

  const primeira = etiquetas[0];
  const layouts = await carregarLayoutsEtiqueta();
  const linha = montarLinhaTxtComLayouts({
    medicamento,
    lote,
    etiqueta: primeira,
    layouts,
  });

  const caminhoGravado = await invoke("gravar_arquivo_etiqueta_txt", {
    pasta: configPasta.pasta.trim(),
    nomeArquivo: configPasta.nomeArquivo || "etiqueta.txt",
    conteudo: linha,
  });

  const marcacao = await marcarComoImpressas(etiquetas);
  await registrarImpressao({
    etiquetas,
    canal: "txt",
    destino: caminhoGravado,
  });

  return {
    caminhoGravado,
    linha,
    quantidade: etiquetas.length,
    aviso: marcacao.erro
      ? `Arquivo .TXT gravado, mas o status no banco não foi atualizado: ${marcacao.erro}`
      : "",
  };
}

export function montarPreviaTxtEtiqueta({ medicamento, lote, sequencial, codigoBase, layouts }) {
  return montarLinhaTxtComLayouts({
    layouts,
    medicamento,
    lote,
    etiqueta: {
      medicamento_nome: medicamento?.nome || "",
      concentracao: medicamento?.concentracao || "",
      codigo_base: codigoBase || extrairCodigoBaseDoMedicamento(medicamento),
      sequencial: sequencial || 1,
      numero_lote: lote?.numero_lote || "",
      controlado: medicamentoControlado(medicamento),
      mav: medicamentoMav(medicamento),
    },
  });
}

const CONFIG_TERMICA_ETQ_KEY = "zorion_etiquetadora_termica_cfg";

export function carregarConfigImpressoraEtiqueta() {
  try {
    const raw = localStorage.getItem(CONFIG_TERMICA_ETQ_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {
    modo: "spooler", // spooler | zpl_tcp | tspl_tcp | hl7
    host: "127.0.0.1",
    porta: 9100,
    larguraMm: 50,
    alturaMm: 25,
  };
}

export function salvarConfigImpressoraEtiqueta(cfg) {
  localStorage.setItem(CONFIG_TERMICA_ETQ_KEY, JSON.stringify(cfg));
  return cfg;
}

/**
 * Impressão universal de etiquetas: funciona com qualquer impressora térmica
 * (Spooler Windows/Linux USB, ZPL Zebra/Argox TCP 9100, TSPL Elgin/TSC TCP 9100 ou Tracker HL7).
 */
export async function imprimirEtiquetasUniversal(etiquetas = [], { ehReimpressao = false } = {}) {
  if (!etiquetas.length) return;
  const cfg = carregarConfigImpressoraEtiqueta();
  if (cfg.modo === "zpl_tcp") {
    const zpl = gerarEtiquetasZPL(etiquetas, {
      larguraMm: Number(cfg.larguraMm) || 50,
      alturaMm: Number(cfg.alturaMm) || 25,
      ehReimpressao,
    });
    const resultado = await invoke("enviar_raw_impressora", {
      host: cfg.host,
      porta: Number(cfg.porta) || 9100,
      dados: textoParaBytes(zpl),
    });
    await registrarImpressao({
      etiquetas,
      canal: "zpl_tcp",
      destino: `${cfg.host}:${Number(cfg.porta) || 9100}`,
    });
    return resultado;
  }
  if (cfg.modo === "tspl_tcp") {
    const tspl = gerarEtiquetasTSPL(etiquetas, {
      larguraMm: Number(cfg.larguraMm) || 50,
      alturaMm: Number(cfg.alturaMm) || 25,
      ehReimpressao,
    });
    const resultado = await invoke("enviar_raw_impressora", {
      host: cfg.host,
      porta: Number(cfg.porta) || 9100,
      dados: textoParaBytes(tspl),
    });
    await registrarImpressao({
      etiquetas,
      canal: "tspl_tcp",
      destino: `${cfg.host}:${Number(cfg.porta) || 9100}`,
    });
    return resultado;
  }
  if (cfg.modo === "hl7") {
    return await enviarEtiquetasParaTracker({ etiquetas });
  }
  imprimirEtiquetasTermicasHTML(etiquetas, {
    ehReimpressao,
    larguraMm: Number(cfg.larguraMm) || 50,
    alturaMm: Number(cfg.alturaMm) || 25,
  });
  await registrarImpressao({
    etiquetas,
    canal: "termica",
    destino: "Janela de impressão do sistema",
  });
  return "spooler";
}

/** Abre janela de impressão térmica formatada para qualquer impressora instalada no Windows/Linux. */
export function imprimirEtiquetasTermicasHTML(
  etiquetas = [],
  { ehReimpressao = false, larguraMm = 50, alturaMm = 25 } = {}
) {
  if (!etiquetas.length) return;
  const htmlEtiquetas = etiquetas
    .map(
      (e) => `
      <div class="etq">
        <div class="topo">
          <strong>${escapeHtml(String(e.medicamento_nome || "").slice(0, 26))}</strong>
          ${ehReimpressao ? `<span class="reimp">REIMP</span>` : ""}
        </div>
        <div class="sub">${escapeHtml(e.concentracao || "")} ${e.numero_lote ? `· L:${escapeHtml(e.numero_lote)}` : ""} ${e.data_validade ? `· V:${escapeHtml(e.data_validade)}` : ""}</div>
        <div class="bar">${gerarSvgCode39(e.codigo)}</div>
        <div class="cod">${escapeHtml(e.codigo)}</div>
      </div>`
    )
    .join("");

  const win = window.open("", "_blank", "width=420,height=600");
  if (!win) return;
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Etiquetas ZORION</title>
  <style>
    @page { size: 50mm 25mm; margin: 1mm; }
    body { margin: 0; font-family: Arial, sans-serif; }
    .etq { width: 48mm; height: 23mm; padding: 1mm 1.5mm; box-sizing: border-box; page-break-after: always; display: flex; flex-direction: column; justify-content: space-between; border: 0.2mm dashed #cbd5e1; }
    @media print { .etq { border: none; } }
    .topo { font-size: 7.5pt; display: flex; justify-content: space-between; align-items: center; }
    .reimp { font-size: 6pt; border: 1px solid #000; padding: 0 2px; font-weight: bold; }
    .sub { font-size: 6pt; color: #1e293b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bar { margin: 0.5mm 0; }
    .cod { font-family: monospace; font-size: 8.5pt; font-weight: bold; text-align: center; letter-spacing: 0.6px; }
  </style></head><body>${htmlEtiquetas}<script>window.onload=function(){window.print();}</script></body></html>`);
  win.document.close();
}

/** Prévia da mensagem sem gravar nem enviar. */
export function montarPreviaHL7({ itens, medicamento, lote }) {
  return montarMensagemHL7({ itens, medicamento, lote });
}

/** Atalho usado pela tela para saber se já existe sequência emitida. */
export function calcularProximaSequencia(etiquetas = []) {
  return proximaSequencia(etiquetas);
}
