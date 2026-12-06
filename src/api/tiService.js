import { invoke } from "@tauri-apps/api/core";
import { db, registrarAuditoria, setModoManutencaoSomenteLeitura } from "@/api/db";
import { getPgConfig } from "@/api/dbConfig";
import { carregarConfiguracaoTracker } from "@/api/etiquetadoraService";
import { agruparCatalogo } from "@/utils/catalogoAnvisaUtils";

export const CONFIG_KEYS = {
  AVISO_GLOBAL: "aviso_global",
  SLA_PRIORIDADES: "sla_prioridades",
  CATEGORIAS: "categorias_chamado",
  PLANTAO_TI: "plantao_ti",
};

export const SLA_PADRAO = {
  Crítica: 2,
  Alta: 4,
  Normal: 24,
  Baixa: 72,
};

export const AVISO_GLOBAL_PADRAO = {
  ativo: false,
  titulo: "Manutenção Programada",
  mensagem: "",
  somenteLeitura: false,
  nivel: "warning", // info | warning | critical
  updatedAt: "",
  updatedBy: "",
};

function getUsuarioAtualNome() {
  try {
    const raw =
      localStorage.getItem("pharma_user") ||
      localStorage.getItem("zorion_current_user");
    const u = raw ? JSON.parse(raw) : null;
    return u?.nome || u?.full_name || u?.login || "TI";
  } catch {
    return "TI";
  }
}

export async function registrarLogTI(tipo, operacao, status, detalhes, duracaoMs = 0) {
  const usuarioNome = getUsuarioAtualNome();
  try {
    await db.entities.TILogOperacao.create({
      tipo,
      operacao,
      status,
      detalhes: typeof detalhes === "string" ? detalhes : JSON.stringify(detalhes || {}),
      usuario_nome: usuarioNome,
      duracao_ms: Math.round(duracaoMs),
      created_at: new Date().toISOString(),
    });
  } catch {
    // best-effort
  }
}

// ─── ConfigTI (chave-valor persistido no PostgreSQL) ─────────────────────────

export async function lerConfigTI(chave, fallback = null) {
  try {
    const rows = await invoke("query_postgres_params", {
      query: `SELECT "valor" FROM "ConfigTI" WHERE "id" = $1 LIMIT 1`,
      params: [chave],
    });
    if (Array.isArray(rows) && rows.length > 0 && rows[0].valor) {
      return JSON.parse(rows[0].valor);
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export async function salvarConfigTI(chave, valor) {
  const now = new Date().toISOString();
  const usuario = getUsuarioAtualNome();
  const json = JSON.stringify(valor);
  try {
    await db.entities.ConfigTI.list(); // garante tabela criada
  } catch {
    // ignore
  }
  await invoke("execute_postgres_params", {
    query: `INSERT INTO "ConfigTI" ("id", "valor", "updated_by", "updated_at", "created_at")
            VALUES ($1, $2, $3, $4, $4)
            ON CONFLICT ("id") DO UPDATE
            SET "valor" = EXCLUDED."valor",
                "updated_by" = EXCLUDED."updated_by",
                "updated_at" = EXCLUDED."updated_at"`,
    params: [chave, json, usuario, now],
  });
  await registrarAuditoria("Configurar", "ConfigTI", chave, { chave, valor });
  return valor;
}

export async function carregarAvisoGlobal() {
  const cfg = await lerConfigTI(CONFIG_KEYS.AVISO_GLOBAL, AVISO_GLOBAL_PADRAO);
  const merged = { ...AVISO_GLOBAL_PADRAO, ...(cfg || {}) };
  setModoManutencaoSomenteLeitura(Boolean(merged.ativo && merged.somenteLeitura));
  return merged;
}

export async function salvarAvisoGlobal(dados) {
  const payload = {
    ...AVISO_GLOBAL_PADRAO,
    ...dados,
    updatedAt: new Date().toISOString(),
    updatedBy: getUsuarioAtualNome(),
  };
  await salvarConfigTI(CONFIG_KEYS.AVISO_GLOBAL, payload);
  setModoManutencaoSomenteLeitura(Boolean(payload.ativo && payload.somenteLeitura));
  await registrarLogTI(
    "comunicacao",
    payload.ativo ? "Publicar aviso global" : "Desativar aviso global",
    "ok",
    payload
  );
  return payload;
}

// ─── Diagnóstico (somente leitura) ───────────────────────────────────────────

export async function testarConexaoPostgres() {
  const inicio = performance.now();
  const cfg = getPgConfig();
  try {
    const res = await invoke("query_postgres", {
      query: `SELECT version() AS versao, current_database() AS banco, now()::text AS hora_servidor`,
    });
    const duracao = Math.round(performance.now() - inicio);
    const info = Array.isArray(res) && res[0] ? res[0] : {};
    await registrarLogTI("diagnostico", "Testar PostgreSQL", "ok", { duracao, banco: info.banco }, duracao);
    return {
      ok: true,
      latenciaMs: duracao,
      ip: cfg.ip,
      banco: info.banco || cfg.dbName,
      versao: String(info.versao || "").split(",")[0],
      horaServidor: info.hora_servidor || "",
    };
  } catch (err) {
    const duracao = Math.round(performance.now() - inicio);
    await registrarLogTI("diagnostico", "Testar PostgreSQL", "erro", String(err), duracao);
    return { ok: false, latenciaMs: duracao, erro: String(err) };
  }
}

export async function testarTrackerHL7() {
  const inicio = performance.now();
  const cfg = carregarConfiguracaoTracker();
  try {
    const resposta = await invoke("enviar_hl7_tracker", {
      host: cfg.host,
      porta: Number(cfg.porta),
      mensagem: "MSH|^~\\&|ZORION_TI|HOSP|TRACKER|HOSP||PING|TESTE_TI|P|2.5\r",
    });
    const duracao = Math.round(performance.now() - inicio);
    await registrarLogTI("diagnostico", "Testar Tracker HL7", "ok", { host: cfg.host, porta: cfg.porta, resposta }, duracao);
    return { ok: true, host: cfg.host, porta: cfg.porta, latenciaMs: duracao, resposta: String(resposta || "Conectado") };
  } catch (err) {
    const duracao = Math.round(performance.now() - inicio);
    await registrarLogTI("diagnostico", "Testar Tracker HL7", "erro", String(err), duracao);
    return { ok: false, host: cfg.host, porta: cfg.porta, latenciaMs: duracao, erro: String(err) };
  }
}

export async function executarChecagemIntegridade() {
  const inicio = performance.now();
  const tabelasPrincipais = [
    "Medicamento",
    "Lote",
    "Entrada",
    "Saida",
    "Paciente",
    "PrescricaoPaciente",
    "Usuario",
    "ChamadoTI",
    "Auditoria",
  ];

  const contagens = [];
  for (const tab of tabelasPrincipais) {
    try {
      const rows = await invoke("query_postgres", {
        query: `SELECT COUNT(*)::int AS total FROM "${tab}"`,
      });
      contagens.push({ tabela: tab, total: rows?.[0]?.total ?? 0 });
    } catch {
      contagens.push({ tabela: tab, total: null });
    }
  }

  const medicamentos = await db.entities.Medicamento.list().catch(() => []);
  const lotes = await db.entities.Lote.list().catch(() => []);

  // Estoque negativo em medicamentos ou lotes
  const estoqueNegativo = [];
  medicamentos.forEach((m) => {
    if (Number(m.estoque_atual) < 0 || Number(m.estoque_satelite) < 0) {
      estoqueNegativo.push({
        tipo: "Medicamento",
        id: m.id,
        nome: m.nome,
        estoque_atual: Number(m.estoque_atual || 0),
        estoque_satelite: Number(m.estoque_satelite || 0),
      });
    }
  });
  lotes.forEach((l) => {
    if (Number(l.quantidade_atual) < 0 || Number(l.quantidade_satelite) < 0) {
      estoqueNegativo.push({
        tipo: "Lote",
        id: l.id,
        nome: `${l.medicamento_nome || l.medicamento_id} (Lote ${l.numero_lote || l.id})`,
        estoque_atual: Number(l.quantidade_atual || 0),
        estoque_satelite: Number(l.quantidade_satelite || 0),
      });
    }
  });

  // Divergência estoque_atual vs soma dos lotes
  const somaPorMed = new Map();
  lotes.forEach((l) => {
    if (!l.medicamento_id) return;
    const prev = somaPorMed.get(l.medicamento_id) || { central: 0, satelite: 0, qtdLotes: 0 };
    prev.central += Number(l.quantidade_atual || 0);
    prev.satelite += Number(l.quantidade_satelite || 0);
    prev.qtdLotes += 1;
    somaPorMed.set(l.medicamento_id, prev);
  });

  const divergencias = [];
  medicamentos.forEach((m) => {
    const soma = somaPorMed.get(m.id);
    if (!soma || soma.qtdLotes === 0) return;
    const atual = Number(m.estoque_atual || 0);
    if (atual !== soma.central) {
      divergencias.push({
        id: m.id,
        nome: m.nome,
        estoque_atual: atual,
        soma_lotes: soma.central,
        diferenca: soma.central - atual,
      });
    }
  });

  // Medicamentos duplicados (usando agrupamento ANVISA)
  const grupos = agruparCatalogo(medicamentos);
  const duplicados = grupos
    .filter((g) => (g.variantes || []).length > 1)
    .map((g) => ({
      chave: g.chave,
      nome: g.nome,
      concentracao: g.concentracao,
      quantidade: g.variantes.length,
      ids: g.variantes.map((v) => v.id),
    }));

  const duracao = Math.round(performance.now() - inicio);
  await registrarLogTI(
    "diagnostico",
    "Checagem de integridade",
    "ok",
    {
      negativos: estoqueNegativo.length,
      divergencias: divergencias.length,
      duplicados: duplicados.length,
    },
    duracao
  );

  return {
    duracaoMs: duracao,
    contagens,
    estoqueNegativo,
    divergencias,
    duplicados,
  };
}

// ─── Correções auditadas ─────────────────────────────────────────────────────

export async function recalcularEstoquePorLotes(divergencias = []) {
  const inicio = performance.now();
  let corrigidos = 0;
  for (const item of divergencias) {
    await db.entities.Medicamento.update(item.id, {
      estoque_atual: item.soma_lotes,
    });
    corrigidos += 1;
  }
  const duracao = Math.round(performance.now() - inicio);
  await registrarAuditoria("RecalcularEstoque", "Medicamento", "lote_batch", {
    corrigidos,
    itens: divergencias.slice(0, 20),
  });
  await registrarLogTI("correcao", "Recalcular estoque pelos lotes", "ok", { corrigidos }, duracao);
  return { corrigidos, duracaoMs: duracao };
}

export async function exportarTabelaJSON(tabela) {
  const rows = await invoke("query_postgres", {
    query: `SELECT * FROM "${tabela}"`,
  });
  const blob = new Blob([JSON.stringify(rows || [], null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `zorion_${tabela}_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);

  await registrarAuditoria("Exportar", tabela, "full_export", { registros: (rows || []).length });
  await registrarLogTI("backup", `Exportar ${tabela} (JSON)`, "ok", { registros: (rows || []).length });
  return (rows || []).length;
}

export async function limparAuditoriaAntiga(diasRetencao = 90) {
  const dias = Math.max(7, Number(diasRetencao) || 90);
  const limite = new Date(Date.now() - dias * 24 * 3600 * 1000).toISOString();
  const removidos = await invoke("execute_postgres_params", {
    query: `DELETE FROM "Auditoria" WHERE COALESCE("data_hora", "created_at") < $1`,
    params: [limite],
  });
  await registrarAuditoria("LimpezaAuditoria", "Auditoria", "retencao", {
    diasRetencao: dias,
    limite,
    removidos,
  });
  await registrarLogTI("manutencao", `Limpeza de auditoria (> ${dias} dias)`, "ok", { removidos });
  return Number(removidos || 0);
}

// ─── Consolidação de medicamentos duplicados (ANVISA) ────────────────────────

export async function consolidarDuplicadosAnvisa(grupo) {
  const ids = grupo?.ids || [];
  if (ids.length < 2) return { consolidados: 0 };
  const inicio = performance.now();
  const [principalId, ...duplicadosIds] = ids;
  const now = new Date().toISOString();

  for (const dupId of duplicadosIds) {
    for (const tabela of ["Lote", "Entrada", "Saida", "MedicamentoEtiqueta"]) {
      try {
        await invoke("execute_postgres_params", {
          query: `UPDATE "${tabela}" SET "medicamento_id" = $1 WHERE "medicamento_id" = $2`,
          params: [principalId, dupId],
        });
      } catch {
        // tabela pode não ter registros
      }
    }
    await invoke("execute_postgres_params", {
      query: `UPDATE "Medicamento" SET "deleted_at" = $1 WHERE "id" = $2`,
      params: [now, dupId],
    });
  }

  // Recalcula estoque do principal após unificar os lotes
  const soma = await invoke("query_postgres_params", {
    query: `SELECT COALESCE(SUM("quantidade_atual"), 0)::int AS central,
                   COALESCE(SUM("quantidade_satelite"), 0)::int AS satelite
            FROM "Lote"
            WHERE "medicamento_id" = $1 AND "deleted_at" IS NULL`,
    params: [principalId],
  }).catch(() => []);

  if (soma?.[0]) {
    await db.entities.Medicamento.update(principalId, {
      estoque_atual: Number(soma[0].central || 0),
      estoque_satelite: Number(soma[0].satelite || 0),
    });
  }

  const duracao = Math.round(performance.now() - inicio);
  await registrarAuditoria("ConsolidarDuplicados", "Medicamento", principalId, {
    nome: grupo.nome,
    principalId,
    removidos: duplicadosIds,
  });
  await registrarLogTI(
    "correcao",
    `Consolidar duplicados (${grupo.nome})`,
    "ok",
    { principalId, removidos: duplicadosIds.length },
    duracao
  );
  return { consolidados: duplicadosIds.length, principalId };
}

// ─── Correção rápida: Reatribuir Leito/Ala e Prescrições ─────────────────────

export async function reatribuirLeitoPaciente({ pacienteId, alaId, alaNome, leito }) {
  await db.entities.Paciente.update(pacienteId, {
    alaId: alaId || "",
    alaNome: alaNome || "",
    leito: String(leito || "").trim(),
  });
  await registrarAuditoria("ReatribuirLeitoTI", "Paciente", pacienteId, {
    alaId,
    alaNome,
    leito,
  });
  await registrarLogTI("correcao", `Reatribuir leito (${alaNome} - ${leito})`, "ok", {
    pacienteId,
    alaNome,
    leito,
  });
}

export async function corrigirPrescricoesVencidas() {
  const hoje = new Date().toISOString().slice(0, 10);
  const todas = await db.entities.PrescricaoPaciente.list().catch(() => []);
  const inconsistentes = (todas || []).filter(
    (p) =>
      String(p.status || "").toLowerCase() === "ativa" &&
      p.dataFim &&
      String(p.dataFim).slice(0, 10) < hoje
  );
  for (const p of inconsistentes) {
    await db.entities.PrescricaoPaciente.update(p.id, {
      status: "Encerrada",
    });
  }
  if (inconsistentes.length > 0) {
    await registrarAuditoria("CorrigirPrescricoesTI", "PrescricaoPaciente", "lote_batch", {
      corrigidas: inconsistentes.length,
    });
    await registrarLogTI("correcao", "Encerrar prescrições vencidas", "ok", {
      corrigidas: inconsistentes.length,
    });
  }
  return inconsistentes.length;
}

// ─── Monitoramento Automático (abre chamado sozinho) ─────────────────────────

export async function executarMonitoramentoAutomatico() {
  const pg = await testarConexaoPostgres();
  const integ = await executarChecagemIntegridade();
  const chamadosAbertos = (await db.entities.ChamadoTI.list().catch(() => [])).filter(
    (c) => !["Resolvido", "Fechado"].includes(c.status)
  );

  const criados = [];
  const criarSeNaoExiste = async ({ chave, titulo, descricao, categoria, prioridade }) => {
    const jaExiste = chamadosAbertos.some((c) => (c.titulo || "").includes(chave));
    if (jaExiste) return;
    const now = new Date().toISOString();
    const numero = `TI-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const horasSla = prioridade === "Crítica" ? 2 : 4;
    const novo = await db.entities.ChamadoTI.create({
      numero,
      titulo,
      descricao,
      categoria,
      prioridade,
      status: "Aberto",
      modulo_origem: "Monitor TI",
      solicitante_id: "monitor_ti",
      solicitante_nome: "Monitor Automático TI",
      responsavel_id: "",
      responsavel_nome: "",
      contexto_tipo: "",
      contexto_id: "",
      contexto_label: "",
      anexo_nome: "",
      anexo_data: "",
      sla_prazo: new Date(Date.now() + horasSla * 3600 * 1000).toISOString(),
      artigo_kb_id: "",
      resolvido_em: "",
      fechado_em: "",
      created_at: now,
      updated_at: now,
    });
    criados.push(novo);
  };

  if (!pg.ok || pg.latenciaMs > 800) {
    await criarSeNaoExiste({
      chave: "[AUTO] Banco PostgreSQL",
      titulo: pg.ok
        ? `[AUTO] Banco PostgreSQL lento (${pg.latenciaMs} ms)`
        : "[AUTO] Banco PostgreSQL indisponível",
      descricao: pg.ok
        ? `Latência detectada acima de 800 ms (${pg.latenciaMs} ms) no servidor ${pg.ip}.`
        : `Falha de conexão detectada: ${pg.erro}`,
      categoria: "Banco de dados",
      prioridade: pg.ok ? "Alta" : "Crítica",
    });
  }

  if (integ.estoqueNegativo.length > 0) {
    await criarSeNaoExiste({
      chave: "[AUTO] Estoque negativo",
      titulo: `[AUTO] Estoque negativo detectado (${integ.estoqueNegativo.length} item(ns))`,
      descricao: `Itens com saldo negativo: ${integ.estoqueNegativo
        .slice(0, 10)
        .map((i) => `${i.nome} (${i.estoque_atual})`)
        .join(", ")}.`,
      categoria: "Banco de dados",
      prioridade: "Alta",
    });
  }

  if (integ.divergencias.length > 0) {
    await criarSeNaoExiste({
      chave: "[AUTO] Divergência de estoque",
      titulo: `[AUTO] Divergência de estoque x lotes (${integ.divergencias.length} item(ns))`,
      descricao: `Execute 'Recalcular pelos lotes' em Manutenção do Sistema para regularizar.`,
      categoria: "Correção de cadastro",
      prioridade: "Alta",
    });
  }

  await registrarLogTI("automacao", "Monitoramento automático", "ok", {
    chamadosCriados: criados.length,
    latenciaMs: pg.latenciaMs,
  });

  return { pg, integ, criados };
}

