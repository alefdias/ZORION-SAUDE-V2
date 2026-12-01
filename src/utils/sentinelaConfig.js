// ─── Configuração Compartilhada do ZORION Sentinela ──────────────────────────
// Usada pelo Painel TV (Sentinela.jsx) e pela Gestão (Médico e Enfermagem)

export const TIPOS_RISCO = [
  // Vermelho (ALTO)
  {
    id: "queda",
    label: "Risco de Queda",
    labelCompleto: "Risco elevado de queda",
    nivel: "vermelho",
    grau: "ALTO",
    orientacaoPadrao: "Acompanhar durante a locomoção.",
  },
  {
    id: "agressividade",
    label: "Risco de Agitação",
    labelCompleto: "Risco de agressividade ou agitação grave",
    nivel: "vermelho",
    grau: "ALTO",
    orientacaoPadrao: "Manter vigilância contínua e abordagem calma.",
  },
  {
    id: "abstinencia",
    label: "Risco de Abstinência",
    labelCompleto: "Risco de abstinência grave",
    nivel: "vermelho",
    grau: "ALTO",
    orientacaoPadrao: "Monitorar sinais vitais, tremores e agitação.",
  },
  {
    id: "fuga_evasao",
    label: "Risco de Evasão",
    labelCompleto: "Risco de fuga ou evasão",
    nivel: "vermelho",
    grau: "ALTO",
    orientacaoPadrao: "Manter vigilância reforçada de acessos e circulação.",
  },
  {
    id: "autoagressao",
    label: "Risco Autoagressão",
    labelCompleto: "Risco de autoagressão — vigilância contínua",
    nivel: "vermelho",
    grau: "ALTO",
    orientacaoPadrao: "Manter observação direta contínua e ambiente seguro.",
  },

  // Laranja (MÉDIO)
  {
    id: "observacao_especial",
    label: "Observação Especial",
    labelCompleto: "Necessita observação especial",
    nivel: "laranja",
    grau: "MÉDIO",
    orientacaoPadrao: "Manter checagem frequente no leito.",
  },
  {
    id: "alergia_grave",
    label: "Alergia Grave",
    labelCompleto: "Alergia medicamentosa grave",
    nivel: "laranja",
    grau: "MÉDIO",
    orientacaoPadrao: "Conferir alergias rigorosamente antes de qualquer medicação.",
  },
  {
    id: "precaucao_isolamento",
    label: "Precaução / Isolamento",
    labelCompleto: "Precaução de contato ou isolamento",
    nivel: "laranja",
    grau: "MÉDIO",
    orientacaoPadrao: "Utilizar EPI adequado ao entrar no leito.",
  },
];

/**
 * Retorna informações do plantão atual:
 * - Diurno: 07:00 às 18:59
 * - Noturno: 19:00 às 06:59
 * E indica se estamos na faixa de Silêncio Noturno (22:00 às 05:59).
 */
export function getTurnoAtualInfo(now = new Date()) {
  const hour = now.getHours();
  const isDiurno = hour >= 7 && hour < 19;
  const start = new Date(now);

  if (isDiurno) {
    start.setHours(7, 0, 0, 0);
  } else if (hour >= 19) {
    start.setHours(19, 0, 0, 0);
  } else {
    // Madrugada (00h–06h59): turno noturno começou ontem às 19h
    start.setDate(start.getDate() - 1);
    start.setHours(19, 0, 0, 0);
  }

  const isSilencioNoturno = hour >= 22 || hour < 6;

  return {
    turno: isDiurno ? "diurno" : "noturno",
    label: isDiurno ? "Plantão Diurno (07h–19h)" : "Plantão Noturno (19h–07h)",
    labelCurto: isDiurno ? "Diurno" : "Noturno",
    startMs: start.getTime(),
    isSilencioNoturno,
  };
}

/**
 * Retorna a confirmação de leitura mais recente feita DENTRO do plantão atual, ou null.
 */
export function getCienciaNoTurnoAtual(confirmacoes = [], now = new Date()) {
  if (!Array.isArray(confirmacoes) || confirmacoes.length === 0) return null;
  const { startMs } = getTurnoAtualInfo(now);
  for (const c of confirmacoes) {
    const t = new Date(c?.data_hora || 0).getTime();
    if (!Number.isNaN(t) && t >= startMs) {
      return c;
    }
  }
  return null;
}

/**
 * Verifica se a avaliação de risco está vencida (padrão > 24 horas).
 */
export function getReavaliacaoStatus(avaliadoEm, limiteHoras = 24, now = new Date()) {
  if (!avaliadoEm) return { vencida: true, horasAtras: null };
  const t = new Date(avaliadoEm).getTime();
  if (Number.isNaN(t)) return { vencida: true, horasAtras: null };
  const diffHoras = Math.floor((now.getTime() - t) / (1000 * 60 * 60));
  return {
    vencida: diffHoras >= limiteHoras,
    horasAtras: Math.max(0, diffHoras),
  };
}

