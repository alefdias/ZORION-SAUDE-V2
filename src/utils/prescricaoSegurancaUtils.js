import { normalizeSearch } from "@/utils/searchUtils";

// Grupos farmacológicos críticos em ambiente psiquiátrico e hospitalar
const CLASSES_RISCO = {
  benzodiazepinico: [
    "diazepam",
    "clonazepam",
    "lorazepam",
    "alprazolam",
    "midazolam",
    "bromazepam",
    "nitrazepam",
    "flunitrazepam",
    "clobazam",
  ],
  antipsicotico: [
    "haloperidol",
    "clorpromazina",
    "levomepromazina",
    "quetiapina",
    "olanzapina",
    "risperidona",
    "clozapina",
    "aripiprazol",
    "ziprasidona",
    "periciazina",
    "zuclopentixol",
    "flufenazina",
  ],
  opioide: [
    "morfina",
    "tramadol",
    "codeina",
    "fentanil",
    "metadona",
    "oxicodona",
    "meperidina",
  ],
  litio: ["litio", "carbonato de litio"],
  aine: [
    "ibuprofeno",
    "diclofenaco",
    "cetoprofeno",
    "nimesulida",
    "naproxeno",
    "meloxicam",
    "piroxicam",
    "indometacina",
    "tenoxicam",
  ],
  isrs_serotoninergico: [
    "fluoxetina",
    "sertralina",
    "citalopram",
    "escitalopram",
    "paroxetina",
    "venlafaxina",
    "desvenlafaxina",
    "duloxetina",
    "clomipramina",
    "amitriptilina",
    "imipramina",
  ],
};

function detectClasses(nomeMed = "") {
  const norm = normalizeSearch(nomeMed);
  if (!norm) return [];
  const found = [];
  Object.entries(CLASSES_RISCO).forEach(([classe, termos]) => {
    if (termos.some((t) => norm.includes(t))) {
      found.push(classe);
    }
  });
  return found;
}

function extrairBasePrincipioAtivo(nomeMed = "") {
  const norm = normalizeSearch(nomeMed);
  if (!norm) return "";
  // Pega a primeira palavra relevante (>= 4 letras) para comparar duplicidade de fármaco
  const tokens = norm
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 4 && !/^(cloridrato|maleato|sulfato|tartarato|sodio|sodico|sodica|potassico|comp|comprimido|ampola|frasco|gotas|solucao|injetavel)$/i.test(t));
  return tokens[0] || norm.split(/\s+/)[0] || "";
}

/**
 * Avalia riscos clínicos ao prescrever um medicamento para um paciente:
 * - Alergia cadastrada (no cadastro do paciente ou no AlertaRiscoPaciente do Sentinela)
 * - Duplicidade exata de fármaco já ativo na prescrição
 * - Duplicidade de classe terapêutica / interações de alto risco (BZD+BZD, Antipsicóticos, Lítio+AINE, Opioide+BZD, Serotoninérgico+Tramadol)
 */
export function avaliarSegurancaPrescricao({
  medicamentoNome = "",
  paciente = null,
  prescricoesAtivasPaciente = [],
  alertasSentinelaPaciente = [],
  editingPrescricaoId = null,
}) {
  const alertas = [];
  const nomeNorm = normalizeSearch(medicamentoNome);
  if (!nomeNorm) return alertas;

  const baseNovo = extrairBasePrincipioAtivo(medicamentoNome);
  const classesNovo = detectClasses(medicamentoNome);

  // 1. Verificação de Alergias (cadastro do paciente + alerta Sentinela de alergia)
  const fontesAlergia = [];
  if (paciente?.alergias) fontesAlergia.push(String(paciente.alergias));
  if (paciente?.observacoes && /alerg/i.test(String(paciente.observacoes))) {
    fontesAlergia.push(String(paciente.observacoes));
  }
  (alertasSentinelaPaciente || []).forEach((al) => {
    const riscos = String(al?.riscos_json || "");
    if (riscos.includes("alergia_grave") || /alerg/i.test(String(al?.orientacao || ""))) {
      fontesAlergia.push(String(al.orientacao || "Alergia grave registrada no Sentinela"));
    }
  });

  if (fontesAlergia.length > 0) {
    const textoAlergiaNorm = normalizeSearch(fontesAlergia.join(" "));
    const matchDireto = baseNovo && baseNovo.length >= 4 && textoAlergiaNorm.includes(baseNovo);

    if (matchDireto) {
      alertas.push({
        nivel: "critico",
        tipo: "ALERGIA",
        titulo: "ALERTA CRÍTICO DE ALERGIA MEDICAMENTOSA",
        detalhe: `O paciente possui registro de alergia compatível com "${medicamentoNome}" (${fontesAlergia[0]}). Confirme antes de prescrever.`,
      });
    } else {
      alertas.push({
        nivel: "atencao",
        tipo: "ALERGIA_REGISTRADA",
        titulo: "Paciente possui alergia registrada",
        detalhe: `Verifique compatibilidade: ${fontesAlergia[0]}`,
      });
    }
  }

  // Filtrar prescrições ativas existentes (ignorando a que está sendo editada)
  const ativas = (prescricoesAtivasPaciente || []).filter(
    (p) =>
      !p.deleted_at &&
      p.status !== "Suspensa" &&
      p.status !== "Cancelada" &&
      p.status !== "Encerrada" &&
      String(p.id) !== String(editingPrescricaoId || "")
  );

  // 2. Duplicidade exata de princípio ativo
  const duplicado = ativas.find((p) => {
    const medExistente = p.medicamentoNome || p.medicamento_nome || "";
    const baseExist = extrairBasePrincipioAtivo(medExistente);
    return baseNovo && baseExist && baseNovo === baseExist;
  });

  if (duplicado) {
    alertas.push({
      nivel: "critico",
      tipo: "DUPLICIDADE",
      titulo: "Duplicidade de medicamento na prescrição",
      detalhe: `"${duplicado.medicamentoNome || duplicado.medicamento_nome}" já consta ativo para este paciente.`,
    });
  }

  // 3. Interações e duplicidade de classe de alto risco
  const classesAtivas = new Map();
  ativas.forEach((p) => {
    const medNome = p.medicamentoNome || p.medicamento_nome || "";
    detectClasses(medNome).forEach((cl) => {
      if (!classesAtivas.has(cl)) classesAtivas.set(cl, []);
      classesAtivas.get(cl).push(medNome);
    });
  });

  if (classesNovo.includes("benzodiazepinico") && classesAtivas.has("benzodiazepinico")) {
    alertas.push({
      nivel: "atencao",
      tipo: "INTERACAO",
      titulo: "Duplicidade de Benzodiazepínicos",
      detalhe: `Paciente já faz uso de ${classesAtivas.get("benzodiazepinico").join(", ")}. Risco elevado de sedação excessiva e queda.`,
    });
  }

  if (
    (classesNovo.includes("benzodiazepinico") && classesAtivas.has("opioide")) ||
    (classesNovo.includes("opioide") && classesAtivas.has("benzodiazepinico"))
  ) {
    alertas.push({
      nivel: "critico",
      tipo: "INTERACAO",
      titulo: "Interação Grave: Opioide + Benzodiazepínico",
      detalhe: "Associação com risco elevado de depressão respiratória e sedação profunda.",
    });
  }

  if (classesNovo.includes("antipsicotico") && classesAtivas.has("antipsicotico")) {
    alertas.push({
      nivel: "atencao",
      tipo: "INTERACAO",
      titulo: "Associação de Antipsicóticos",
      detalhe: `Paciente já usa ${classesAtivas.get("antipsicotico").join(", ")}. Atenção para prolongamento de QT, sedação e efeitos extrapiramidais.`,
    });
  }

  if (
    (classesNovo.includes("litio") && classesAtivas.has("aine")) ||
    (classesNovo.includes("aine") && classesAtivas.has("litio"))
  ) {
    alertas.push({
      nivel: "critico",
      tipo: "INTERACAO",
      titulo: "Interação Grave: Lítio + Anti-inflamatório (AINE)",
      detalhe: "AINEs reduzem a excreção renal de Lítio, com alto risco de intoxicação lítica.",
    });
  }

  if (
    (nomeNorm.includes("tramadol") && classesAtivas.has("isrs_serotoninergico")) ||
    (classesNovo.includes("isrs_serotoninergico") &&
      ativas.some((p) => normalizeSearch(p.medicamentoNome || p.medicamento_nome).includes("tramadol")))
  ) {
    alertas.push({
      nivel: "critico",
      tipo: "INTERACAO",
      titulo: "Risco de Síndrome Serotoninérgica (Tramadol + Antidepressivo)",
      detalhe: "Associação com risco aumentado de convulsões e síndrome serotoninérgica.",
    });
  }

  return alertas;
}

/**
 * Indica se uma prescrição foi criada ou alterada recentemente (padrão: últimas 6h)
 * para exibir destaque visual na checagem da Enfermagem.
 */
export function isPrescricaoRecemAlterada(prescricao, horas = 6) {
  const ref = prescricao?.updated_at || prescricao?.created_at || prescricao?.dataPrescricao;
  if (!ref) return false;
  const t = new Date(ref).getTime();
  if (Number.isNaN(t)) return false;
  const diffMs = Date.now() - t;
  return diffMs >= 0 && diffMs <= horas * 60 * 60 * 1000;
}

