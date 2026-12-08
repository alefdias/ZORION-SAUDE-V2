import { invoke } from "@tauri-apps/api/core";
import { db, garantirEscritaPermitida, registrarAuditoria } from "@/api/db";
import { isPrescricaoAtiva, isPrescricaoDoPaciente } from "@/utils/prescricaoUtils";
import { interpretarCodigoEtiqueta } from "@/utils/etiquetadoraUtils";
import { gerarCupomEscPosBytes } from "@/utils/thermalPrinterUtils";
import {
  HORARIOS_PRESCRICAO,
  getLocalDateString,
  getLocalTimeString,
  escapeHtml,
  parseQuantidadeDose,
  extrairGradePrescricaoVigente,
  calcularHashPrescricao,
  analisarPendenciasSeparacao,
} from "@/utils/separacaoUtils";

export {
  HORARIOS_PRESCRICAO,
  getLocalDateString,
  getLocalTimeString,
  parseQuantidadeDose,
  extrairGradePrescricaoVigente,
  calcularHashPrescricao,
  analisarPendenciasSeparacao,
};

const CONFIG_IMPRESSAO_KEY = "zorion_separacao_impressao_cfg";

export function getOperadorSeparacao() {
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

/** Carrega o painel de pacientes, prescrições vigentes e unidades apenas da data selecionada. */
export async function carregarPainelSeparacao(dataRef = getLocalDateString()) {
  const [pacientes, prescricoes, medicamentos, separacoes] = await Promise.all([
    db.entities.Paciente.list().catch(() => []),
    db.entities.PrescricaoPaciente.list().catch(() => []),
    db.entities.Medicamento.list().catch(() => []),
    db.entities.SeparacaoPaciente.filter({ data_separacao: dataRef }).catch(() => []),
  ]);

  // Busca somente as SeparacaoUnidade pertencentes às separações do dia (não lê a tabela inteira)
  const sepIds = (separacoes || []).map((s) => s.id).filter(Boolean);
  let unidades = [];
  if (sepIds.length > 0) {
    const placeholders = sepIds.map((_, i) => `$${i + 1}`).join(", ");
    unidades = await invoke("query_postgres_params", {
      query: `SELECT * FROM "SeparacaoUnidade" WHERE "deleted_at" IS NULL AND "separacao_id" IN (${placeholders})`,
      params: sepIds,
    }).catch(() => []);
  }

  const medsMap = new Map((medicamentos || []).map((m) => [m.id, m]));
  const sepPorPaciente = new Map((separacoes || []).map((s) => [s.paciente_id, s]));
  const unidadesPorSep = new Map();
  for (const u of unidades || []) {
    if (!u.separacao_id) continue;
    const arr = unidadesPorSep.get(u.separacao_id) || [];
    arr.push(u);
    unidadesPorSep.set(u.separacao_id, arr);
  }

  const ativos = (pacientes || []).filter((p) => String(p.status || "Ativo") === "Ativo");
  const itens = [];

  for (const pac of ativos) {
    const prescPac = (prescricoes || []).filter(
      (pr) => isPrescricaoDoPaciente(pr, pac) && isPrescricaoAtiva(pr, dataRef)
    );
    const gradeVigente = extrairGradePrescricaoVigente(prescPac, medsMap);
    const sep = sepPorPaciente.get(pac.id) || null;
    const unidadesPac = sep ? unidadesPorSep.get(sep.id) || [] : [];

    let snapshotAnterior = [];
    if (sep?.snapshot_prescricao) {
      try {
        snapshotAnterior = JSON.parse(sep.snapshot_prescricao);
      } catch {
        snapshotAnterior = [];
      }
    }

    const analise = analisarPendenciasSeparacao({
      gradeVigente,
      snapshotAnterior,
      unidadesSeparadas: unidadesPac,
    });

    let statusCalculado = "Aguardando";
    if (gradeVigente.length === 0 && unidadesPac.length === 0) {
      statusCalculado = "Sem prescrição";
    } else if (analise.prescricaoAlterada && (analise.totalInclusoes > 0 || analise.totalRetiradas > 0)) {
      statusCalculado = "Prescrição alterada";
    } else if (sep?.status === "Concluída" && analise.totalInclusoes === 0 && analise.totalRetiradas === 0) {
      statusCalculado = "Concluída";
    } else if (analise.totalPrevisto > 0 && analise.totalInclusoes === 0 && analise.totalRetiradas === 0) {
      statusCalculado = "Conferência";
    } else if (analise.totalSeparado > 0 || unidadesPac.length > 0) {
      statusCalculado = "Em andamento";
    }

    itens.push({
      paciente: pac,
      separacao: sep,
      gradeVigente,
      unidades: unidadesPac,
      analise,
      statusCalculado,
    });
  }

  return {
    dataRef,
    itens: itens.filter((i) => i.statusCalculado !== "Sem prescrição"),
  };
}

/** Garante cabeçalho único SeparacaoPaciente (resiliente a corrida via UNIQUE index). */
export async function garantirSeparacaoPaciente({ paciente, dataRef, gradeVigente }) {
  const existentes = await db.entities.SeparacaoPaciente.filter({
    paciente_id: paciente.id,
    data_separacao: dataRef,
  }).catch(() => []);

  if (existentes?.length) return existentes[0];

  const operador = getOperadorSeparacao();
  const agora = new Date().toISOString();
  const hash = calcularHashPrescricao(gradeVigente);
  const totalPrevisto = gradeVigente.reduce((acc, g) => acc + g.total, 0);

  try {
    return await db.entities.SeparacaoPaciente.create({
      paciente_id: paciente.id,
      paciente_nome: paciente.nome || "",
      prontuario: paciente.prontuario || "",
      ala_nome: paciente.alaNome || "",
      leito: paciente.leito || "",
      data_separacao: dataRef,
      status: "Em andamento",
      snapshot_prescricao: JSON.stringify(gradeVigente),
      prescricao_hash: hash,
      alterada: false,
      pendencias_inclusao: totalPrevisto,
      pendencias_retirada: 0,
      total_previsto: totalPrevisto,
      total_separado: 0,
      usuario_id: operador.id,
      usuario_nome: operador.nome,
      created_at: agora,
      updated_at: agora,
    });
  } catch (err) {
    // Em caso de corrida entre duas estações (violação do índice único), relê o registro vencedor
    const retry = await db.entities.SeparacaoPaciente.filter({
      paciente_id: paciente.id,
      data_separacao: dataRef,
    }).catch(() => []);
    if (retry?.length) return retry[0];
    throw err;
  }
}

/** Bipa uma unidade individual (ex.: 3361-0001) para separação/inclusão ou retirada. */
export async function biparUnidadeSeparacao({
  codigoLido,
  paciente,
  dataRef,
  gradeVigente,
  unidadesAtuais,
  horarioPreferido = "",
  modo = "separar",
}) {
  garantirEscritaPermitida("SeparacaoUnidade");

  const parsed = interpretarCodigoEtiqueta(codigoLido);
  if (!parsed) {
    throw new Error(`Código inválido: "${codigoLido}". Esperado formato como 3361-0001.`);
  }

  const rows = await invoke("query_postgres_params", {
    query: `SELECT * FROM "MedicamentoEtiqueta" WHERE UPPER("codigo") = UPPER($1) AND "deleted_at" IS NULL LIMIT 1`,
    params: [parsed.codigo],
  });
  const etiqueta = rows?.[0];
  if (!etiqueta) {
    throw new Error(`Identificação "${parsed.codigo}" não encontrada na ETIQUETADORA.`);
  }

  const operador = getOperadorSeparacao();
  const agoraDate = new Date();
  const agora = agoraDate.toISOString();
  const dataOp = getLocalDateString(agoraDate);
  const horaOp = getLocalTimeString(agoraDate);
  const sit = etiqueta.situacao || "disponivel";

  const sep = await garantirSeparacaoPaciente({ paciente, dataRef, gradeVigente });

  if (modo === "retirar") {
    if (sit !== "utilizada" || etiqueta.separacao_id !== sep.id) {
      throw new Error(
        `A unidade ${etiqueta.codigo} não está separada para este paciente (situação atual: ${sit}).`
      );
    }

    const unidadeAlvo = (unidadesAtuais || []).find(
      (u) =>
        u.etiqueta_codigo?.toUpperCase() === etiqueta.codigo.toUpperCase() &&
        (u.situacao || "separada") === "separada"
    );
    if (!unidadeAlvo) {
      throw new Error(`Unidade ${etiqueta.codigo} não encontrada como ativa nesta separação.`);
    }

    // Retirada atômica (statement único com CTEs): a etiqueta só muda se a
    // unidade ainda estiver ativa. Se qualquer guarda falhar, nem a etiqueta,
    // nem a unidade, nem a movimentação são gravadas.
    const movId = crypto.randomUUID();
    const retiradaSql = `
      WITH etq AS (
        UPDATE "MedicamentoEtiqueta"
        SET "situacao" = 'retirada', "retirada_em" = $1
        WHERE "id" = $2
          AND COALESCE("situacao", 'disponivel') = 'utilizada'
          AND "separacao_id" = $16
          AND EXISTS (
            SELECT 1 FROM "SeparacaoUnidade"
            WHERE "id" = $3 AND COALESCE("situacao", 'separada') = 'separada'
          )
        RETURNING "id"
      ),
      uni AS (
        UPDATE "SeparacaoUnidade" u
        SET "situacao" = 'retirada', "updated_at" = $1
        FROM etq
        WHERE u."id" = $3
        RETURNING u."id"
      ),
      mov AS (
        INSERT INTO "SeparacaoMovimentacao"
          ("id","paciente_id","paciente_nome","medicamento_id","medicamento_nome",
           "codigo_base","etiqueta_codigo","tipo","horario_administracao",
           "data_operacao","hora_operacao","usuario_id","usuario_nome",
           "prescricao_id","separacao_id","numero_lote","data_validade",
           "situacao","detalhes","created_at")
        SELECT $19,$4,$5,$6,$7,$8,$9,'retirada',$10,$11,$12,$13,$14,$15,$16,$17,$18,
               'retirada','Retirada de unidade por alteração/redução de prescrição',$1
        FROM etq
        RETURNING "id"
      )
      SELECT (SELECT count(*) FROM etq)::int AS "etiquetas",
             (SELECT count(*) FROM uni)::int AS "unidades",
             (SELECT count(*) FROM mov)::int AS "movimentos";
    `;
    const retiradaRes = await invoke("query_postgres_params", {
      query: retiradaSql,
      params: [
        agora,
        etiqueta.id,
        unidadeAlvo.id,
        paciente.id,
        paciente.nome || "",
        etiqueta.medicamento_id || "",
        etiqueta.medicamento_nome || "",
        etiqueta.codigo_base || "",
        etiqueta.codigo,
        unidadeAlvo.horario || "",
        dataOp,
        horaOp,
        operador.id,
        operador.nome,
        unidadeAlvo.prescricao_id || "",
        sep.id,
        etiqueta.numero_lote || "",
        etiqueta.data_validade || "",
        movId,
      ],
    });

    if (Number(retiradaRes?.[0]?.etiquetas || 0) === 0) {
      throw new Error(
        `Conflito: a unidade ${etiqueta.codigo} mudou de estado em outra estação. Recarregue a lista.`
      );
    }

    await registrarAuditoria("RetirarUnidade", "SeparacaoUnidade", unidadeAlvo.id, {
      paciente: paciente.nome,
      codigo: etiqueta.codigo,
      horario: unidadeAlvo.horario,
    });

    return { acao: "retirada", etiqueta, horario: unidadeAlvo.horario };
  }

  // MODO SEPARAR / INCLUIR
  if (sit !== "disponivel") {
    throw new Error(
      `A unidade ${etiqueta.codigo} não está disponível (situação atual: ${sit}${
        etiqueta.paciente_nome ? ` — paciente ${etiqueta.paciente_nome}` : ""
      }).`
    );
  }

  const itemPrescrito = gradeVigente.find(
    (g) =>
      (g.medicamento_id && g.medicamento_id === etiqueta.medicamento_id) ||
      (g.codigo_base && g.codigo_base === etiqueta.codigo_base)
  );
  if (!itemPrescrito) {
    throw new Error(
      `Medicamento "${etiqueta.medicamento_nome}" (${etiqueta.codigo}) NÃO consta na prescrição vigente deste paciente!`
    );
  }

  const ativas = (unidadesAtuais || []).filter((u) => (u.situacao || "separada") === "separada");
  const horariosCandidatos = horarioPreferido
    ? [horarioPreferido]
    : HORARIOS_PRESCRICAO.map((h) => h.key);

  let horarioEscolhido = "";
  for (const hKey of horariosCandidatos) {
    const necessario = Number(itemPrescrito.horarios[hKey] || 0);
    if (necessario <= 0) continue;
    const jaBipadas = ativas.filter(
      (u) =>
        (u.medicamento_id === itemPrescrito.medicamento_id ||
          u.codigo_base === itemPrescrito.codigo_base) &&
        u.horario === hKey
    ).length;
    if (jaBipadas < necessario) {
      horarioEscolhido = hKey;
      break;
    }
  }

  if (!horarioEscolhido) {
    throw new Error(
      horarioPreferido
        ? `O horário ${horarioPreferido} de "${itemPrescrito.medicamento_nome}" já está completo ou não prescrito.`
        : `Todas as doses de "${itemPrescrito.medicamento_nome}" para este paciente já foram bipadas!`
    );
  }

  let snapAnterior = [];
  try {
    snapAnterior = sep.snapshot_prescricao ? JSON.parse(sep.snapshot_prescricao) : [];
  } catch {
    snapAnterior = [];
  }
  const hashAtual = calcularHashPrescricao(gradeVigente);
  const hashSnap = snapAnterior.length ? calcularHashPrescricao(snapAnterior) : hashAtual;
  const ehInclusao = sep.status === "Concluída" || hashAtual !== hashSnap;
  const tipoMov = ehInclusao ? "inclusao" : "separacao";

  // Inclusão atômica (statement único com CTEs): etiqueta, unidade e
  // movimentação são gravadas juntas. Se o UPDATE da etiqueta não pegar a
  // unidade disponível (corrida entre estações), nada é inserido.
  const unidadeId = crypto.randomUUID();
  const movId = crypto.randomUUID();
  const separarSql = `
    WITH etq AS (
      UPDATE "MedicamentoEtiqueta"
      SET "situacao" = 'utilizada',
          "paciente_id" = $1,
          "paciente_nome" = $2,
          "separacao_id" = $3,
          "horario" = $4,
          "utilizada_em" = $5
      WHERE "id" = $6 AND COALESCE("situacao", 'disponivel') = 'disponivel'
      RETURNING "id"
    ),
    uni AS (
      INSERT INTO "SeparacaoUnidade"
        ("id","separacao_id","paciente_id","paciente_nome","prescricao_id",
         "medicamento_id","medicamento_nome","codigo_base","etiqueta_id",
         "etiqueta_codigo","horario","tipo","situacao","numero_lote",
         "data_validade","usuario_id","usuario_nome","created_at","updated_at")
      SELECT $7,$3,$1,$2,$8,$9,$10,$11,$6,$12,$4,$13,'separada',$14,$15,$16,$17,$5,$5
      FROM etq
      RETURNING "id"
    ),
    mov AS (
      INSERT INTO "SeparacaoMovimentacao"
        ("id","paciente_id","paciente_nome","medicamento_id","medicamento_nome",
         "codigo_base","etiqueta_codigo","tipo","horario_administracao",
         "data_operacao","hora_operacao","usuario_id","usuario_nome",
         "prescricao_id","separacao_id","numero_lote","data_validade",
         "situacao","detalhes","created_at")
      SELECT $18,$1,$2,$9,$10,$11,$12,$13,$4,$19,$20,$16,$17,$8,$3,$14,$15,
             'utilizada',$21,$5
      FROM etq
      RETURNING "id"
    )
    SELECT (SELECT count(*) FROM etq)::int AS "etiquetas",
           (SELECT count(*) FROM uni)::int AS "unidades",
           (SELECT count(*) FROM mov)::int AS "movimentos";
  `;
  const separarRes = await invoke("query_postgres_params", {
    query: separarSql,
    params: [
      paciente.id,
      paciente.nome || "",
      sep.id,
      horarioEscolhido,
      agora,
      etiqueta.id,
      unidadeId,
      itemPrescrito.prescricao_ids?.[0] || "",
      itemPrescrito.medicamento_id || etiqueta.medicamento_id || "",
      itemPrescrito.medicamento_nome || etiqueta.medicamento_nome || "",
      etiqueta.codigo_base || itemPrescrito.codigo_base || "",
      etiqueta.codigo,
      tipoMov,
      etiqueta.numero_lote || "",
      etiqueta.data_validade || "",
      operador.id,
      operador.nome,
      movId,
      dataOp,
      horaOp,
      `${ehInclusao ? "Inclusão por alteração" : "Separação"} no horário ${horarioEscolhido}`,
    ],
  });

  if (Number(separarRes?.[0]?.etiquetas || 0) === 0) {
    throw new Error(`Conflito: a unidade ${etiqueta.codigo} acabou de ser utilizada em outra estação.`);
  }

  return { acao: tipoMov, etiqueta, horario: horarioEscolhido };
}

/** Finaliza a separação após validar snapshot real, pendências e prescrição atual no banco. */
export async function concluirSeparacaoPaciente({ paciente, dataRef, gradeVigente, unidadesAtuais }) {
  const sep = await garantirSeparacaoPaciente({ paciente, dataRef, gradeVigente });

  let snapshotAnterior = [];
  if (sep?.snapshot_prescricao) {
    try {
      snapshotAnterior = JSON.parse(sep.snapshot_prescricao);
    } catch {
      snapshotAnterior = [];
    }
  }

  const analise = analisarPendenciasSeparacao({
    gradeVigente,
    snapshotAnterior,
    unidadesSeparadas: unidadesAtuais,
  });

  if (analise.totalInclusoes > 0) {
    throw new Error(`Ainda faltam ${analise.totalInclusoes} unidade(s) para bipar antes de concluir.`);
  }
  if (analise.totalRetiradas > 0) {
    throw new Error(`Existem ${analise.totalRetiradas} unidade(s) pendentes de retirada por alteração de prescrição.`);
  }

  const prescricoesBanco = await db.entities.PrescricaoPaciente.list().catch(() => []);
  const medicamentosBanco = await db.entities.Medicamento.list().catch(() => []);
  const medsMap = new Map((medicamentosBanco || []).map((m) => [m.id, m]));
  const vigentesAgora = (prescricoesBanco || []).filter(
    (pr) => isPrescricaoDoPaciente(pr, paciente) && isPrescricaoAtiva(pr, dataRef)
  );
  const gradeAgora = extrairGradePrescricaoVigente(vigentesAgora, medsMap);
  if (calcularHashPrescricao(gradeAgora) !== analise.hashAtual) {
    await db.entities.SeparacaoPaciente.update(sep.id, { alterada: true }).catch(() => {});
    throw new Error(
      "A prescrição médica deste paciente foi alterada! Recarregue a separação e atenda as pendências antes de concluir."
    );
  }

  const operador = getOperadorSeparacao();
  const agora = new Date().toISOString();

  await db.entities.SeparacaoPaciente.update(sep.id, {
    status: "Concluída",
    snapshot_prescricao: JSON.stringify(gradeVigente),
    prescricao_hash: analise.hashAtual,
    alterada: false,
    pendencias_inclusao: 0,
    pendencias_retirada: 0,
    total_previsto: analise.totalPrevisto,
    total_separado: analise.totalSeparado,
    conferido_por: operador.nome,
    conferido_em: agora,
    concluida_em: agora,
    updated_at: agora,
  });

  await registrarAuditoria("ConcluirSeparacao", "SeparacaoPaciente", sep.id, {
    paciente: paciente.nome,
    dataRef,
    totalSeparado: analise.totalSeparado,
  });

  return sep;
}

/** Lista movimentações filtradas no SQL (sem carregar a tabela inteira). */
export async function listarHistoricoSeparacao({ dataOp = "", limite = 200 } = {}) {
  const lim = Math.min(Math.max(Number(limite) || 200, 1), 500);
  if (dataOp) {
    return await invoke("query_postgres_params", {
      query: `SELECT * FROM "SeparacaoMovimentacao" WHERE "deleted_at" IS NULL AND "data_operacao" = $1 ORDER BY "created_at" DESC LIMIT $2`,
      params: [dataOp, lim],
    }).catch(() => []);
  }
  return await invoke("query_postgres_params", {
    query: `SELECT * FROM "SeparacaoMovimentacao" WHERE "deleted_at" IS NULL ORDER BY "created_at" DESC LIMIT $1`,
    params: [lim],
  }).catch(() => []);
}

// ─── Impressão Diária & Individual (ESC/POS TCP padrão + Spooler) ────────────

export function carregarConfigImpressaoDiaria() {
  try {
    const raw = localStorage.getItem(CONFIG_IMPRESSAO_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {
    ativo: true,
    horario: "06:00",
    larguraMm: 80,
    modo: "escpos_tcp", // escpos_tcp (default confiável no Tauri) | spooler
    host: "127.0.0.1",
    porta: 9100,
    impressoraNome: "Impressora Térmica Padrão",
  };
}

export function salvarConfigImpressaoDiaria(cfg) {
  localStorage.setItem(CONFIG_IMPRESSAO_KEY, JSON.stringify(cfg));
  return cfg;
}

/** Consulta no PostgreSQL se a impressão diária já foi enviada hoje (evita duplicação entre estações). */
export async function jaExecutouImpressaoDiariaHoje(dataRef = getLocalDateString()) {
  try {
    const rows = await invoke("query_postgres_params", {
      query: `SELECT COUNT(*)::int AS total FROM "SeparacaoImpressao" WHERE "data_referencia" = $1 AND "tipo" = 'diaria' AND "status" = 'enviada'`,
      params: [dataRef],
    });
    return Number(rows?.[0]?.total || 0) > 0;
  } catch {
    return false;
  }
}

function montarCupomHtml({ paciente, gradeVigente, dataRef, ehReimpressao, larguraMm = 80 }) {
  const linhas = gradeVigente
    .map(
      (g) => `
      <tr>
        <td class="med">
          <strong>${escapeHtml(g.medicamento_nome)}</strong>
          <div class="sub">${escapeHtml(g.concentracao || "")} ${g.codigo_base ? `[${escapeHtml(g.codigo_base)}]` : ""}</div>
        </td>
        <td class="c">${g.horarios["08h"] || 0}</td>
        <td class="c">${g.horarios["14h"] || 0}</td>
        <td class="c">${g.horarios["22h"] || 0}</td>
        <td class="c">${g.horarios["06h"] || 0}</td>
      </tr>`
    )
    .join("");

  return `
    <div class="cupom" style="width:${larguraMm - 4}mm">
      <div class="cab">
        <div class="titulo">ZORION SAÚDE — SEPARAÇÃO</div>
        ${ehReimpressao ? `<div class="reimp">*** REIMPRESSÃO ***</div>` : `<div class="orig">PRESCRIÇÃO VIGENTE</div>`}
        <div class="data">Data: ${escapeHtml(dataRef)} · Emitido: ${escapeHtml(getLocalTimeString())}</div>
      </div>
      <div class="pac">
        <div><strong>${escapeHtml(paciente.nome)}</strong></div>
        <div>Pront.: ${escapeHtml(paciente.prontuario || "—")} · ${escapeHtml(paciente.alaNome || "")} Leito ${escapeHtml(paciente.leito || "—")}</div>
      </div>
      <table>
        <thead>
          <tr><th>Medicamento</th><th>08h</th><th>14h</th><th>22h</th><th>06h</th></tr>
        </thead>
        <tbody>${linhas}</tbody>
      </table>
      <div class="rodape">Total de unidades: <strong>${gradeVigente.reduce((a, g) => a + g.total, 0)}</strong></div>
    </div>`;
}

function abrirJanelaImpressaoCupons(cuponsHtml, larguraMm = 80) {
  const win = window.open("", "_blank", "width=460,height=680");
  if (!win) {
    throw new Error("Pop-up bloqueado ou modo Spooler indisponível neste WebView. Use ESC/POS Rede TCP 9100.");
  }
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Prescrição Separação</title>
  <style>
    @page { size: ${larguraMm}mm auto; margin: 2mm; }
    body { margin: 0; font-family: Arial, sans-serif; color: #000; }
    .cupom { padding: 2mm; page-break-after: always; border-bottom: 1px dashed #000; margin-bottom: 4mm; }
    .cab { text-align: center; border-bottom: 1px solid #000; padding-bottom: 2mm; margin-bottom: 2mm; }
    .titulo { font-weight: bold; font-size: 10pt; }
    .reimp { font-weight: bold; font-size: 9pt; border: 1px solid #000; display: inline-block; padding: 1px 6px; margin: 2px 0; }
    .orig { font-size: 8pt; font-weight: bold; }
    .data { font-size: 7.5pt; }
    .pac { font-size: 8.5pt; margin-bottom: 2mm; }
    table { width: 100%; border-collapse: collapse; font-size: 8pt; }
    th, td { border-bottom: 1px dotted #666; padding: 2px; }
    th { text-align: center; font-weight: bold; border-bottom: 1px solid #000; }
    th:first-child { text-align: left; }
    .c { text-align: center; font-weight: bold; }
    .sub { font-size: 7pt; color: #333; }
    .rodape { margin-top: 3mm; font-size: 8.5pt; text-align: right; }
  </style></head><body>${cuponsHtml}<script>window.onload=function(){window.print();}</script></body></html>`);
  win.document.close();
}

export async function imprimirPrescricaoIndividual({ paciente, gradeVigente, dataRef }) {
  if (!gradeVigente?.length) {
    throw new Error("Este paciente não possui prescrição vigente para imprimir.");
  }
  const cfg = carregarConfigImpressaoDiaria();
  const operador = getOperadorSeparacao();
  const agoraDate = new Date();
  const agora = agoraDate.toISOString();
  const hash = calcularHashPrescricao(gradeVigente);

  const anteriores = await db.entities.SeparacaoImpressao.filter({
    paciente_id: paciente.id,
    data_referencia: dataRef,
  }).catch(() => []);
  const ehReimpressao = (anteriores || []).some((i) => i.status === "enviada");

  let status = "enviada";
  let erroMsg = "";
  try {
    if (cfg.modo === "escpos_tcp") {
      const dados = gerarCupomEscPosBytes(
        [{ paciente, gradeVigente, dataRef, ehReimpressao }],
        { larguraMm: cfg.larguraMm || 80 }
      );
      await invoke("enviar_raw_impressora", {
        host: cfg.host || "127.0.0.1",
        porta: Number(cfg.porta) || 9100,
        dados,
      });
    } else {
      const html = montarCupomHtml({
        paciente,
        gradeVigente,
        dataRef,
        ehReimpressao,
        larguraMm: cfg.larguraMm || 80,
      });
      abrirJanelaImpressaoCupons(html, cfg.larguraMm || 80);
    }
  } catch (err) {
    status = "falha";
    erroMsg = err?.message || String(err);
  }

  const reg = await db.entities.SeparacaoImpressao.create({
    paciente_id: paciente.id,
    paciente_nome: paciente.nome || "",
    prontuario: paciente.prontuario || "",
    data_referencia: dataRef,
    tipo: ehReimpressao ? "reimpressao" : "individual",
    eh_reimpressao: ehReimpressao,
    status,
    erro: erroMsg,
    tentativas: 1,
    prescricao_hash: hash,
    conteudo_resumo: `${gradeVigente.length} medicamento(s) · ${gradeVigente.reduce((a, g) => a + g.total, 0)} un.`,
    usuario_id: operador.id,
    usuario_nome: operador.nome,
    impressa_em: status === "enviada" ? agora : "",
    created_at: agora,
  });

  await db.entities.SeparacaoMovimentacao.create({
    paciente_id: paciente.id,
    paciente_nome: paciente.nome || "",
    tipo: ehReimpressao ? "reimpressao" : "impressao_individual",
    data_operacao: getLocalDateString(agoraDate),
    hora_operacao: getLocalTimeString(agoraDate),
    usuario_id: operador.id,
    usuario_nome: operador.nome,
    situacao: status,
    detalhes: ehReimpressao
      ? `Reimpressão de prescrição vigente (${reg.conteudo_resumo})`
      : `Impressão individual (${reg.conteudo_resumo})`,
    created_at: agora,
  });

  if (status === "falha") {
    throw new Error(`Falha na impressão (registrada para reenvio): ${erroMsg}`);
  }
  return { ehReimpressao, reg };
}

export async function executarImpressaoDiaria(itensPainel = [], dataRef = getLocalDateString()) {
  const validos = itensPainel.filter((i) => i.gradeVigente?.length > 0);
  if (!validos.length) {
    throw new Error("Nenhum paciente com prescrição vigente para a impressão diária.");
  }
  const cfg = carregarConfigImpressaoDiaria();
  const operador = getOperadorSeparacao();
  const agora = new Date().toISOString();

  let status = "enviada";
  let erroMsg = "";
  try {
    if (cfg.modo === "escpos_tcp") {
      const dados = gerarCupomEscPosBytes(
        validos.map((i) => ({
          paciente: i.paciente,
          gradeVigente: i.gradeVigente,
          dataRef,
          ehReimpressao: false,
        })),
        { larguraMm: cfg.larguraMm || 80 }
      );
      await invoke("enviar_raw_impressora", {
        host: cfg.host || "127.0.0.1",
        porta: Number(cfg.porta) || 9100,
        dados,
      });
    } else {
      const html = validos
        .map((i) =>
          montarCupomHtml({
            paciente: i.paciente,
            gradeVigente: i.gradeVigente,
            dataRef,
            ehReimpressao: false,
            larguraMm: cfg.larguraMm || 80,
          })
        )
        .join("");
      abrirJanelaImpressaoCupons(html, cfg.larguraMm || 80);
    }
  } catch (err) {
    status = "falha";
    erroMsg = err?.message || String(err);
  }

  for (const item of validos) {
    await db.entities.SeparacaoImpressao.create({
      paciente_id: item.paciente.id,
      paciente_nome: item.paciente.nome || "",
      prontuario: item.paciente.prontuario || "",
      data_referencia: dataRef,
      tipo: "diaria",
      eh_reimpressao: false,
      status,
      erro: erroMsg,
      tentativas: 1,
      prescricao_hash: item.analise.hashAtual,
      conteudo_resumo: `${item.gradeVigente.length} med. · ${item.analise.totalPrevisto} un.`,
      usuario_id: operador.id,
      usuario_nome: operador.nome,
      impressa_em: status === "enviada" ? agora : "",
      created_at: agora,
    });
  }

  if (status === "falha") {
    throw new Error(`Impressão diária falhou (salva na fila de reenvio): ${erroMsg}`);
  }

  return validos.length;
}
