import { isEmbalagemTopicaOuBisnaga, isLiquido } from "./liquidUtils.js";

const HORAS = ["06:00", "08:00", "14:00", "22:00"];

export function hojeISO() {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysISO(iso, days) {
  const base = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + Number(days || 0));
  return base.toISOString().slice(0, 10);
}

export function diasEntre(inicio, fim) {
  const a = new Date(`${String(inicio).slice(0, 10)}T00:00:00Z`);
  const b = new Date(`${String(fim).slice(0, 10)}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

export function dosesDaPrescricao(prescricao) {
  if (prescricao?.dose_por_horario) {
    try {
      const parsed = JSON.parse(prescricao.dose_por_horario);
      if (Array.isArray(parsed)) {
        return parsed
          .map((d) => ({
            hora: d.hora,
            dose: Number(d.dose) || 0,
            unidade: d.unidade,
          }))
          .filter((d) => d.dose > 0);
      }
    } catch {
      // segue para o formato legado
    }
  }

  return HORAS.map((hora) => {
    const key = `dose${hora.slice(0, 2)}`;
    return { hora, dose: Number(prescricao?.[key]) || 0 };
  }).filter((d) => d.dose > 0);
}

export function doseDiaria(prescricao) {
  const soma = dosesDaPrescricao(prescricao).reduce(
    (total, d) => total + d.dose,
    0
  );
  return soma > 0 ? soma : Number(prescricao?.totalDiario) || 0;
}

export function quantidadeParaDias(prescricao, dias) {
  const numDias = Math.max(1, Number(dias) || 1);
  const doseDia = doseDiaria(prescricao);
  if (doseDia <= 0) return 0;

  const medRef = {
    nome: prescricao?.medicamentoNome || prescricao?.medicamento_nome || "",
    apresentacao: prescricao?.apresentacao || "",
    is_liquido: prescricao?.is_liquido,
  };

  // Pomadas, bisnagas, cremes, géis, sprays e colírios: sempre 1 embalagem inteira por ciclo
  if (isEmbalagemTopicaOuBisnaga(medRef)) {
    return 1;
  }

  const unidade = String(prescricao?.unidade_dose || "").toLowerCase();
  const ehLiquido =
    Boolean(prescricao?.is_liquido) ||
    unidade === "gotas" ||
    unidade === "ml" ||
    isLiquido(medRef);

  // Líquidos, xaropes, suspensões (Domperidona, Dexclorfeniramina), Óleo Mineral e Gotas:
  // a farmácia libera sempre em FRASCOS INTEIROS (nunca fracionado)
  if (ehLiquido) {
    const volFrasco = Number(prescricao?.volume_frasco_ml) || (unidade === "gotas" ? 20 : 100);
    const consumoDiaMl = unidade === "gotas" ? doseDia / 20 : doseDia;
    const consumoTotalMl = consumoDiaMl * numDias;
    return Math.max(1, Math.ceil(consumoTotalMl / volFrasco));
  }

  const total = doseDia * numDias;
  return Math.ceil(total);
}

export function tipoDoCiclo(dias, complemento = false) {
  if (complemento) return "complemento";
  if (Number(dias) === 8) return "padrao_8";
  if (Number(dias) === 15) return "estendido_15";
  return "personalizado";
}

export function coberturaDoPaciente(paciente) {
  return String(paciente?.ciclo_coberto_ate || "").slice(0, 10) || null;
}

/**
 * Classifica a cobertura do paciente em dias restantes.
 * Retorna nível e rótulo prontos para UI.
 */
export function classificarCobertura(paciente) {
  const cobertura = coberturaDoPaciente(paciente);
  if (!cobertura) {
    return { dias: null, nivel: "sem", label: "Sem cobertura", data: null };
  }
  const dias = diasEntre(hojeISO(), cobertura);
  if (!Number.isFinite(dias)) {
    return { dias: null, nivel: "sem", label: "Data inválida", data: cobertura };
  }
  if (dias < 0) {
    return { dias, nivel: "vencida", label: `Vencida há ${Math.abs(dias)}d`, data: cobertura };
  }
  if (dias === 0) {
    return { dias, nivel: "critica", label: "Vence hoje", data: cobertura };
  }
  if (dias <= 2) {
    return { dias, nivel: "critica", label: `Vence em ${dias}d`, data: cobertura };
  }
  if (dias <= 7) {
    return { dias, nivel: "atencao", label: `Vence em ${dias}d`, data: cobertura };
  }
  return { dias, nivel: "ok", label: `Coberto por ${dias}d`, data: cobertura };
}

export function classificarCoberturaPorData(dataCobertura) {
  return classificarCobertura({ ciclo_coberto_ate: dataCobertura });
}
