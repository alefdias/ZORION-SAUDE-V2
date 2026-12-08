import { invoke } from "@tauri-apps/api/core";
import { db, registrarAuditoria } from "@/api/db";
import { isPrescricaoAtiva, isPrescricaoDoPaciente } from "@/utils/prescricaoUtils";
import { interpretarCodigoEtiqueta, extrairCodigoBaseDoMedicamento } from "@/utils/etiquetadoraUtils";
import { gerarCupomEscPosBytes } from "@/utils/thermalPrinterUtils";

export const HORARIOS_PRESCRICAO = [
  { key: "08h", field: "dose08", label: "08h" },
  { key: "14h", field: "dose14", label: "14h" },
  { key: "22h", field: "dose22", label: "22h" },
  { key: "06h", field: "dose06", label: "06h" },
];

const CONFIG_IMPRESSAO_KEY = "zorion_separacao_impressao_cfg";
const ULTIMA_DIARIA_KEY = "zorion_separacao_ultima_diaria";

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

export function parseQuantidadeDose(valor) {
  if (valor === null || valor === undefined) return 0;
  const texto = String(valor).trim().replace(",", ".");
  if (!texto || texto === "-" || texto === "0") return 0;
  const match = texto.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num <= 0) return 0;
  // Para comprimidos fracionados (ex: 0.5), exige ao menos 1 unidade física
  return Math.ceil(num);
}

/**
 * Monta os itens estruturados por horário (08h/14h/22h/06h) a partir da prescrição vigente.
 */
export function extrairGradePrescricaoVigente(prescricoes = [], medicamentosMap = new Map()) {
  const mapa = new Map();
  for (const pr of prescricoes) {
    const medId = pr.medicamentoId || pr.medicamento_id || "";
    const medObj = medicamentosMap.get(medId);
    const nome = pr.medicamentoNome || medObj?.nome || "Medicamento";
    const codigoBase = extrairCodigoBaseDoMedicamento(medObj || { codigo: pr.medicamentoCodigo });
    const chave = medId || nome.toLowerCase();

    const atual = mapa.get(chave) || {
      medicamento_id: medId,
      medicamento_nome: nome,
      concentracao: pr.concentracao || medObj?.concentracao || "",
      apresentacao: pr.apresentacao || medObj?.apresentacao || "",
      codigo_base: codigoBase,
      prescricao_ids: [],
      horarios: { "08h": 0, "14h": 0, "22h": 0, "06h": 0 },
      dosesTexto: { "08h": "", "14h": "", "22h": "", "06h": "" },
      total: 0,
    };

    if (pr.id) atual.prescricao_ids.push(pr.id);
    for (const h of HORARIOS_PRESCRICAO) {
      const qtd = parseQuantidadeDose(pr[h.field]);
      if (qtd > 0) {
        atual.horarios[h.key] += qtd;
        atual.dosesTexto[h.key] = atual.dosesTexto[h.key]
          ? `${atual.dosesTexto[h.key]}+${pr[h.field]}`
          : String(pr[h.field]);
      }
    }
    atual.total =
      atual.horarios["08h"] +
      atual.horarios["14h"] +
      atual.horarios["22h"] +
      atual.horarios["06h"];

    if (atual.total > 0) {
      mapa.set(chave, atual);
    }
  }

  return Array.from(mapa.values()).sort((a, b) =>
    a.medicamento_nome.localeCompare(b.medicamento_nome, "pt-BR")
  );
}

/** Hash determinístico da grade vigente para detectar qualquer alteração na prescrição. */
export function calcularHashPrescricao(grade = []) {
  return grade
    .map(
      (g) =>
        `${g.medicamento_id || g.medicamento_nome}:${g.horarios["08h"]}-${g.horarios["14h"]}-${g.horarios["22h"]}-${g.horarios["06h"]}`
    )
    .sort()
    .join("|");
}

/**
 * Compara a grade vigente atual com o snapshot anterior e com as unidades já bipadas,
 * identificando exatamente inclusões e retiradas pendentes por medicamento e horário.
 */
export function analisarPendenciasSeparacao({ gradeVigente = [], snapshotAnterior = [], unidadesSeparadas = [] }) {
  const ativas = unidadesSeparadas.filter((u) => (u.situacao || "separada") === "separada");

  // Mapa de unidades já separadas por medicamento + horário
  const sepPorChave = new Map();
  for (const u of ativas) {
    const medChave = u.medicamento_id || (u.medicamento_nome || "").toLowerCase();
    const k = `${medChave}::${u.horario}`;
    const arr = sepPorChave.get(k) || [];
    arr.push(u);
    sepPorChave.set(k, arr);
  }

  // Mapa da grade vigente por medicamento
  const vigenteMap = new Map();
  for (const item of gradeVigente) {
    const medChave = item.medicamento_id || item.medicamento_nome.toLowerCase();
    vigenteMap.set(medChave, item);
  }

  // Mapa do snapshot anterior (para diferenciar "inclusão por alteração" de "separação inicial")
  const snapMap = new Map();
  for (const item of snapshotAnterior || []) {
    const medChave = item.medicamento_id || (item.medicamento_nome || "").toLowerCase();
    snapMap.set(medChave, item);
  }

  const inclusoes = [];
  const retiradas = [];
  let totalPrevisto = 0;
  let totalSeparado = 0;

  // 1) Verifica cada item da prescrição vigente
  for (const [medChave, item] of vigenteMap.entries()) {
    const snap = snapMap.get(medChave);
    for (const h of HORARIOS_PRESCRICAO) {
      const necessario = Number(item.horarios[h.key] || 0);
      totalPrevisto += necessario;
      const bipadas = sepPorChave.get(`${medChave}::${h.key}`) || [];
      totalSeparado += Math.min(bipadas.length, necessario);

      if (bipadas.length < necessario) {
        const faltam = necessario - bipadas.length;
        const eraAntes = Number(snap?.horarios?.[h.key] || 0);
        const ehAlteracao = snapshotAnterior.length > 0 && necessario > eraAntes;
        inclusoes.push({
          medicamento_id: item.medicamento_id,
          medicamento_nome: item.medicamento_nome,
          codigo_base: item.codigo_base,
          horario: h.key,
          necessario,
          separado: bipadas.length,
          faltam,
          ehAlteracao,
        });
      } else if (bipadas.length > necessario) {
        retiradas.push({
          medicamento_id: item.medicamento_id,
          medicamento_nome: item.medicamento_nome,
          codigo_base: item.codigo_base,
          horario: h.key,
          necessario,
          separado: bipadas.length,
          excesso: bipadas.length - necessario,
          unidadesCandidatas: bipadas,
        });
      }
    }
  }

  // 2) Verifica medicamentos que foram completamente removidos da prescrição mas têm unidades bipadas
  for (const [k, bipadas] of sepPorChave.entries()) {
    const [medChave, horario] = k.split("::");
    if (!vigenteMap.has(medChave) && bipadas.length > 0) {
      retiradas.push({
        medicamento_id: bipadas[0].medicamento_id,
        medicamento_nome: bipadas[0].medicamento_nome,
        codigo_base: bipadas[0].codigo_base,
        horario,
        necessario: 0,
        separado: bipadas.length,
        excesso: bipadas.length,
        unidadesCandidatas: bipadas,
      });
    }
  }

  const hashAtual = calcularHashPrescricao(gradeVigente);
  const hashAnterior = snapshotAnterior.length > 0 ? calcularHashPrescricao(snapshotAnterior) : hashAtual;
  const prescricaoAlterada = snapshotAnterior.length > 0 && hashAtual !== hashAnterior;

  return {
    hashAtual,
    prescricaoAlterada,
    totalPrevisto,
    totalSeparado,
    inclusoes,
    retiradas,
    totalInclusoes: inclusoes.reduce((acc, i) => acc + i.faltam, 0),
    totalRetiradas: retiradas.reduce((acc, r) => acc + r.excesso, 0),
  };
}

/** Carrega o painel completo de pacientes, prescrições vigentes e estado da separação para uma data. */
export async function carregarPainelSeparacao(dataRef = new Date().toISOString().slice(0, 10)) {
  const [pacientes, prescricoes, medicamentos, separacoes, unidades] = await Promise.all([
    db.entities.Paciente.list().catch(() => []),
    db.entities.PrescricaoPaciente.list().catch(() => []),
    db.entities.Medicamento.list().catch(() => []),
    db.entities.SeparacaoPaciente.filter({ data_separacao: dataRef }).catch(() => []),
    db.entities.SeparacaoUnidade.list().catch(() => []),
  ]);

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

    // Determina status consolidado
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

/** Garante que exista um cabeçalho SeparacaoPaciente para o paciente/data. */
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
}

/**
 * Bipa uma unidade individual (ex.: 3361-0001) para separação/inclusão ou retirada.
 */
export async function biparUnidadeSeparacao({
  codigoLido,
  paciente,
  dataRef,
  gradeVigente,
  unidadesAtuais,
  horarioPreferido = "",
  modo = "separar", // "separar" | "retirar"
}) {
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
  const agora = new Date().toISOString();
  const dataOp = agora.slice(0, 10);
  const horaOp = agora.slice(11, 19);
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

    // Marca a unidade como RETIRADA (nunca volta automaticamente para disponível)
    await invoke("execute_postgres_params", {
      query: `UPDATE "MedicamentoEtiqueta" SET "situacao" = 'retirada', "retirada_em" = $1 WHERE "id" = $2`,
      params: [agora, etiqueta.id],
    });
    await db.entities.SeparacaoUnidade.update(unidadeAlvo.id, {
      situacao: "retirada",
      updated_at: agora,
    });
    await db.entities.SeparacaoMovimentacao.create({
      paciente_id: paciente.id,
      paciente_nome: paciente.nome || "",
      medicamento_id: etiqueta.medicamento_id || "",
      medicamento_nome: etiqueta.medicamento_nome || "",
      codigo_base: etiqueta.codigo_base || "",
      etiqueta_codigo: etiqueta.codigo,
      tipo: "retirada",
      horario_administracao: unidadeAlvo.horario || "",
      data_operacao: dataOp,
      hora_operacao: horaOp,
      usuario_id: operador.id,
      usuario_nome: operador.nome,
      prescricao_id: unidadeAlvo.prescricao_id || "",
      separacao_id: sep.id,
      numero_lote: etiqueta.numero_lote || "",
      data_validade: etiqueta.data_validade || "",
      situacao: "retirada",
      detalhes: "Retirada de unidade por alteração/redução de prescrição",
      created_at: agora,
    });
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

  // Encontra o item correspondente na prescrição vigente do paciente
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

  // Determina o horário pendente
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

  const ehInclusao = sep.status === "Concluída" || sep.alterada;
  const tipoMov = ehInclusao ? "inclusao" : "separacao";

  // Atualiza etiqueta atomicamente garantindo situacao = 'disponivel'
  const afetadas = await invoke("execute_postgres_params", {
    query: `UPDATE "MedicamentoEtiqueta"
            SET "situacao" = 'utilizada',
                "paciente_id" = $1,
                "paciente_nome" = $2,
                "separacao_id" = $3,
                "horario" = $4,
                "utilizada_em" = $5
            WHERE "id" = $6 AND COALESCE("situacao", 'disponivel') = 'disponivel'`,
    params: [paciente.id, paciente.nome || "", sep.id, horarioEscolhido, agora, etiqueta.id],
  });

  if (!afetadas || Number(afetadas) === 0) {
    throw new Error(`Conflito: a unidade ${etiqueta.codigo} acabou de ser utilizada em outra estação.`);
  }

  await db.entities.SeparacaoUnidade.create({
    separacao_id: sep.id,
    paciente_id: paciente.id,
    paciente_nome: paciente.nome || "",
    prescricao_id: itemPrescrito.prescricao_ids?.[0] || "",
    medicamento_id: itemPrescrito.medicamento_id || etiqueta.medicamento_id || "",
    medicamento_nome: itemPrescrito.medicamento_nome || etiqueta.medicamento_nome || "",
    codigo_base: etiqueta.codigo_base || itemPrescrito.codigo_base || "",
    etiqueta_id: etiqueta.id,
    etiqueta_codigo: etiqueta.codigo,
    horario: horarioEscolhido,
    tipo: tipoMov,
    situacao: "separada",
    numero_lote: etiqueta.numero_lote || "",
    data_validade: etiqueta.data_validade || "",
    usuario_id: operador.id,
    usuario_nome: operador.nome,
    created_at: agora,
    updated_at: agora,
  });

  await db.entities.SeparacaoMovimentacao.create({
    paciente_id: paciente.id,
    paciente_nome: paciente.nome || "",
    medicamento_id: itemPrescrito.medicamento_id || etiqueta.medicamento_id || "",
    medicamento_nome: itemPrescrito.medicamento_nome || etiqueta.medicamento_nome || "",
    codigo_base: etiqueta.codigo_base || itemPrescrito.codigo_base || "",
    etiqueta_codigo: etiqueta.codigo,
    tipo: tipoMov,
    horario_administracao: horarioEscolhido,
    data_operacao: dataOp,
    hora_operacao: horaOp,
    usuario_id: operador.id,
    usuario_nome: operador.nome,
    prescricao_id: itemPrescrito.prescricao_ids?.[0] || "",
    separacao_id: sep.id,
    numero_lote: etiqueta.numero_lote || "",
    data_validade: etiqueta.data_validade || "",
    situacao: "utilizada",
    detalhes: `${ehInclusao ? "Inclusão por alteração" : "Separação"} no horário ${horarioEscolhido}`,
    created_at: agora,
  });

  return { acao: tipoMov, etiqueta, horario: horarioEscolhido };
}

/** Finaliza a separação após validar que não faltam unidades, não há retiradas pendentes e a prescrição está atualizada. */
export async function concluirSeparacaoPaciente({ paciente, dataRef, gradeVigente, unidadesAtuais }) {
  const analise = analisarPendenciasSeparacao({
    gradeVigente,
    snapshotAnterior: gradeVigente,
    unidadesSeparadas: unidadesAtuais,
  });

  if (analise.totalInclusoes > 0) {
    throw new Error(`Ainda faltam ${analise.totalInclusoes} unidade(s) para bipar antes de concluir.`);
  }
  if (analise.totalRetiradas > 0) {
    throw new Error(`Existem ${analise.totalRetiradas} unidade(s) pendentes de retirada por alteração de prescrição.`);
  }

  // Revalida no banco se a prescrição vigente mudou neste instante
  const prescricoesBanco = await db.entities.PrescricaoPaciente.list().catch(() => []);
  const medicamentosBanco = await db.entities.Medicamento.list().catch(() => []);
  const medsMap = new Map((medicamentosBanco || []).map((m) => [m.id, m]));
  const vigentesAgora = (prescricoesBanco || []).filter(
    (pr) => isPrescricaoDoPaciente(pr, paciente) && isPrescricaoAtiva(pr, dataRef)
  );
  const gradeAgora = extrairGradePrescricaoVigente(vigentesAgora, medsMap);
  if (calcularHashPrescricao(gradeAgora) !== analise.hashAtual) {
    throw new Error(
      "A prescrição médica deste paciente foi alterada! Recarregue a separação e atenda as pendências antes de concluir."
    );
  }

  const sep = await garantirSeparacaoPaciente({ paciente, dataRef, gradeVigente });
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

// ─── Impressão Diária & Individual (Térmica 80mm) ────────────────────────────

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
    modo: "spooler", // spooler | escpos_tcp
    host: "127.0.0.1",
    porta: 9100,
    impressoraNome: "Impressora Térmica Padrão",
  };
}

export function salvarConfigImpressaoDiaria(cfg) {
  localStorage.setItem(CONFIG_IMPRESSAO_KEY, JSON.stringify(cfg));
  return cfg;
}

export function jaExecutouImpressaoDiariaHoje(dataRef = new Date().toISOString().slice(0, 10)) {
  try {
    return localStorage.getItem(ULTIMA_DIARIA_KEY) === dataRef;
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
          <strong>${g.medicamento_nome}</strong>
          <div class="sub">${g.concentracao || ""} ${g.codigo_base ? `[${g.codigo_base}]` : ""}</div>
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
        <div class="data">Data: ${dataRef} · Emitido: ${new Date().toLocaleTimeString("pt-BR")}</div>
      </div>
      <div class="pac">
        <div><strong>${paciente.nome}</strong></div>
        <div>Pront.: ${paciente.prontuario || "—"} · ${paciente.alaNome || ""} Leito ${paciente.leito || "—"}</div>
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
    throw new Error("Pop-up bloqueado ou impressora indisponível para abrir janela de impressão.");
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
  const agora = new Date().toISOString();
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
    data_operacao: agora.slice(0, 10),
    hora_operacao: agora.slice(11, 19),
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

export async function executarImpressaoDiaria(itensPainel = [], dataRef = new Date().toISOString().slice(0, 10)) {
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

  if (status === "enviada") {
    try {
      localStorage.setItem(ULTIMA_DIARIA_KEY, dataRef);
    } catch {
      // ignore
    }
  } else {
    throw new Error(`Impressão diária falhou (salva na fila de reenvio): ${erroMsg}`);
  }

  return validos.length;
}

