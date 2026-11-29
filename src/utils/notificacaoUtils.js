export const STATUS_PENDENTE = "Pendente";
export const STATUS_EM_ANALISE = "Em análise";
export const STATUS_RESOLVIDA = "Resolvida";
export const STATUS_CANCELADA = "Cancelada";

export function normalizarStatus(status) {
  const valor = String(status || "").trim().toLowerCase();
  if (["resolvida", "resolvido", "atendido", "atendida", "ciente"].includes(valor)) {
    return STATUS_RESOLVIDA;
  }
  if (["cancelada", "cancelado"].includes(valor)) return STATUS_CANCELADA;
  if (["em análise", "em analise", "analise", "em_andamento"].includes(valor)) {
    return STATUS_EM_ANALISE;
  }
  return STATUS_PENDENTE;
}

export function normalizarNotificacao(notificacao = {}) {
  return {
    ...notificacao,
    pacienteNome:
      notificacao.pacienteNome ?? notificacao.paciente_nome ?? "",
    medicamentoNome:
      notificacao.medicamentoNome ?? notificacao.medicamento_nome ?? "",
    alaNome: notificacao.alaNome ?? notificacao.ala_nome ?? "",
    medicoNome: notificacao.medicoNome ?? notificacao.medico_nome ?? "",
    prontuario: notificacao.prontuario ?? "",
    tipo: notificacao.tipo || "Notificação",
    prioridade: notificacao.prioridade || "Normal",
    status: normalizarStatus(notificacao.status),
    createdAt: notificacao.created_at || notificacao.createdAt || null,
  };
}

export function notificacaoPendente(notificacao) {
  return normalizarStatus(notificacao?.status) === STATUS_PENDENTE;
}

export function classeDoTipo(tipo) {
  const valor = String(tipo || "").toLowerCase();
  if (valor.includes("suspens")) return "suspensao";
  if (valor.includes("altera")) return "alteracao";
  if (valor.includes("reativ")) return "reativacao";
  if (valor.includes("nova") || valor.includes("prescri")) return "nova";
  return "outro";
}

export function contarNotificacoes(lista = []) {
  const normalizadas = (Array.isArray(lista) ? lista : [])
    .filter((n) => !n.deleted_at)
    .map(normalizarNotificacao);

  const pendentes = normalizadas.filter((n) => n.status === STATUS_PENDENTE);
  return {
    total: normalizadas.length,
    pendentes: pendentes.length,
    urgentes: pendentes.filter((n) =>
      ["Alta", "Urgente", "Emergência"].includes(String(n.prioridade))
    ).length,
    porTipo: {
      suspensao: pendentes.filter((n) => classeDoTipo(n.tipo) === "suspensao").length,
      alteracao: pendentes.filter((n) => classeDoTipo(n.tipo) === "alteracao").length,
      nova: pendentes.filter((n) => classeDoTipo(n.tipo) === "nova").length,
    },
  };
}
