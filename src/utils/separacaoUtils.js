import { extrairCodigoBaseDoMedicamento } from "./etiquetadoraUtils.js";

export const HORARIOS_PRESCRICAO = [
  { key: "08h", field: "dose08", label: "08h" },
  { key: "14h", field: "dose14", label: "14h" },
  { key: "22h", field: "dose22", label: "22h" },
  { key: "06h", field: "dose06", label: "06h" },
];

/** Data local YYYY-MM-DD (evita virar o dia às 21h em UTC-3). */
export function getLocalDateString(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Hora local HH:MM:SS. */
export function getLocalTimeString(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

/** Escapa caracteres especiais para inserção segura em HTML (evita XSS). */
export function escapeHtml(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function parseQuantidadeDose(valor) {
  if (valor === null || valor === undefined) return 0;
  const texto = String(valor).trim().replace(",", ".");
  if (!texto || texto === "-" || texto === "0") return 0;
  const match = texto.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.ceil(num);
}

/** Monta a grade estruturada por horários (08h/14h/22h/06h) a partir das prescrições vigentes. */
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

/** Compara grade vigente atual, snapshot anterior e unidades bipadas para detectar inclusões e retiradas. */
export function analisarPendenciasSeparacao({ gradeVigente = [], snapshotAnterior = [], unidadesSeparadas = [] }) {
  const ativas = unidadesSeparadas.filter((u) => (u.situacao || "separada") === "separada");

  const sepPorChave = new Map();
  for (const u of ativas) {
    const medChave = u.medicamento_id || (u.medicamento_nome || "").toLowerCase();
    const k = `${medChave}::${u.horario}`;
    const arr = sepPorChave.get(k) || [];
    arr.push(u);
    sepPorChave.set(k, arr);
  }

  const vigenteMap = new Map();
  for (const item of gradeVigente) {
    const medChave = item.medicamento_id || item.medicamento_nome.toLowerCase();
    vigenteMap.set(medChave, item);
  }

  const snapMap = new Map();
  for (const item of snapshotAnterior || []) {
    const medChave = item.medicamento_id || (item.medicamento_nome || "").toLowerCase();
    snapMap.set(medChave, item);
  }

  const inclusoes = [];
  const retiradas = [];
  let totalPrevisto = 0;
  let totalSeparado = 0;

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

