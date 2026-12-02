export const TIPOS_ALTA = [
  {
    value: "Alta Médica / Melhorada",
    label: "Alta Médica / Melhorada",
    short: "Médica",
    desc: "Conclusão do tratamento ou melhora clínica com liberação médica.",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  {
    value: "Alta Programada",
    label: "Alta Programada (Contagem Regressiva)",
    short: "Programada",
    desc: "Define data prevista em X dias para preparar família, equipe, receita e leito.",
    badgeClass: "bg-blue-100 text-blue-800 border-blue-200",
  },
  {
    value: "Alta a Pedido",
    label: "Alta a Pedido",
    short: "A Pedido",
    desc: "Solicitada pelo paciente ou responsável legal — requer Termo de Responsabilidade.",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
  },
  {
    value: "Alta Judicial",
    label: "Alta Judicial",
    short: "Judicial",
    desc: "Determinação por mandado/ofício judicial — prioridade máxima para cumprimento.",
    badgeClass: "bg-red-100 text-red-800 border-red-200",
  },
  {
    value: "Transferência Externa",
    label: "Transferência Externa",
    short: "Transferência",
    desc: "Encaminhamento para outro hospital, CAPS ou Residência Terapêutica.",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
  },
  {
    value: "Evasão / Abandono",
    label: "Evasão / Abandono",
    short: "Evasão",
    desc: "Saída sem autorização médica ou abandono da unidade.",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
  },
  {
    value: "Alta Administrativa",
    label: "Alta Administrativa",
    short: "Administrativa",
    desc: "Desligamento por critério administrativo ou disciplinar.",
    badgeClass: "bg-slate-200 text-slate-800 border-slate-300",
  },
  {
    value: "Óbito",
    label: "Óbito",
    short: "Óbito",
    desc: "Encerramento da internação por óbito.",
    badgeClass: "bg-slate-800 text-white border-slate-900",
  },
];

export function getTipoAltaMeta(tipo) {
  const normalizado = String(tipo || "").trim().toLowerCase();
  const encontrado = TIPOS_ALTA.find(
    (t) =>
      t.value.toLowerCase() === normalizado ||
      t.short.toLowerCase() === normalizado
  );
  if (encontrado) return encontrado;
  if (normalizado.includes("judicial")) return TIPOS_ALTA[3];
  if (normalizado.includes("pedido")) return TIPOS_ALTA[2];
  if (normalizado.includes("program")) return TIPOS_ALTA[1];
  if (normalizado.includes("transfer")) return TIPOS_ALTA[4];
  if (normalizado.includes("evas")) return TIPOS_ALTA[5];
  if (normalizado.includes("admin")) return TIPOS_ALTA[6];
  if (normalizado.includes("obito") || normalizado.includes("óbito"))
    return TIPOS_ALTA[7];
  return TIPOS_ALTA[0];
}

export function hojeISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function somarDiasISO(dias) {
  const d = new Date();
  d.setDate(d.getDate() + Number(dias || 0));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function fmtDataBR(iso) {
  if (!iso) return "—";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  if (!y || !m || !d) return String(iso);
  return `${d}/${m}/${y}`;
}

/**
 * Calcula quantos dias faltam de hoje até `dataPrevista` (YYYY-MM-DD).
 * Retorna null se não houver data válida.
 */
export function diasAteAlta(dataPrevista) {
  if (!dataPrevista) return null;
  const iso = String(dataPrevista).slice(0, 10);
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  const alvo = new Date(y, m - 1, d);
  const hoje = new Date();
  const hojeZero = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  return Math.round((alvo.getTime() - hojeZero.getTime()) / 86400000);
}

/**
 * Formata a contagem regressiva para exibição em badges (Médico, Enfermagem, Recepção, NIR).
 */
export function formatarContagemAlta(dataPrevista, status) {
  const st = String(status || "").trim();
  if (st === "Liberado Portaria" || st === "Concluída") {
    return {
      texto: "Alta Concluída",
      badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
      urgente: false,
      dias: null,
    };
  }
  if (st === "Cancelada") {
    return {
      texto: "Cancelada",
      badgeClass: "bg-slate-100 text-slate-500 border-slate-200",
      urgente: false,
      dias: null,
    };
  }

  const dias = diasAteAlta(dataPrevista);
  if (dias === null) {
    return {
      texto: st || "Prevista",
      badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
      urgente: false,
      dias: null,
    };
  }
  if (dias < 0) {
    const atr = Math.abs(dias);
    return {
      texto: `Prevista há ${atr}d`,
      badgeClass: "bg-red-100 text-red-800 border-red-300",
      urgente: true,
      dias,
    };
  }
  if (dias === 0) {
    return {
      texto: "Alta HOJE",
      badgeClass: "bg-amber-500 text-white border-amber-600",
      urgente: true,
      dias: 0,
    };
  }
  if (dias === 1) {
    return {
      texto: "Alta AMANHÃ",
      badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
      urgente: true,
      dias: 1,
    };
  }
  return {
    texto: `Alta em ${dias} dias`,
    badgeClass: "bg-blue-100 text-blue-800 border-blue-200",
    urgente: false,
    dias,
  };
}

