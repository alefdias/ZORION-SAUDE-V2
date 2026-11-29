import { db } from "@/api/db";
import { ProntuarioService } from "@/api/prontuarioService";
import {
  addDaysISO,
  coberturaDoPaciente,
  diasEntre,
  doseDiaria,
  dosesDaPrescricao,
  hojeISO,
  quantidadeParaDias,
  tipoDoCiclo,
} from "@/utils/medicoUtils";

export {
  addDaysISO,
  coberturaDoPaciente,
  diasEntre,
  doseDiaria,
  dosesDaPrescricao,
  hojeISO,
  quantidadeParaDias,
  tipoDoCiclo,
};

export async function registrarEvento({
  prescricaoId,
  pacienteId,
  tipo,
  motivo,
  valorAnterior,
  valorNovo,
  camposAlterados,
  usuario,
}) {
  try {
    return await db.entities.PrescricaoEvento.create({
      prescricao_id: prescricaoId,
      paciente_id: pacienteId || null,
      tipo,
      campos_alterados: camposAlterados ? JSON.stringify(camposAlterados) : null,
      valor_anterior: valorAnterior ?? null,
      valor_novo: valorNovo ?? null,
      motivo: motivo || null,
      usuario_id: usuario?.id || null,
      usuario_nome: usuario?.nome || null,
      usuario_perfil: usuario?.perfil || usuario?.cargo || "medico",
      created_at: new Date().toISOString(),
    });
  } catch (error) {
    console.warn("Não foi possível registrar o evento da prescrição:", error);
    return null;
  }
}

export async function notificarFarmacia({
  paciente,
  prescricao,
  tipo,
  motivo,
  prioridade = "Normal",
  usuario,
}) {
  try {
    return await db.entities.NotificacaoFarmacia.create({
      tipo,
      pacienteId: paciente?.id || null,
      pacienteNome: paciente?.nome || null,
      prontuario: paciente?.prontuario || null,
      alaNome: paciente?.alaNome || null,
      leito: paciente?.leito || null,
      medicamentoNome: prescricao?.medicamentoNome || null,
      esquemaPosologico: prescricao?.esquemaPosologico || null,
      motivo: motivo || null,
      medicoNome: usuario?.nome || null,
      crm: usuario?.crm || null,
      status: "Pendente",
      prioridade,
      created_at: new Date().toISOString(),
    });
  } catch (error) {
    console.warn("Não foi possível notificar a farmácia:", error);
    return null;
  }
}

export async function criarPrescricao({ payload, paciente, usuario }) {
  const prescricao = await db.entities.PrescricaoPaciente.create(payload);

  await registrarEvento({
    prescricaoId: prescricao.id,
    pacienteId: paciente?.id,
    tipo: "criada",
    motivo: "Prescrição criada pelo médico.",
    valorNovo: prescricao.esquemaPosologico || null,
    usuario,
  });

  await notificarFarmacia({
    paciente,
    prescricao,
    tipo: "Nova prescrição",
    motivo: "Prescrição médica criada. Avaliar ciclo de entrega.",
    usuario,
  });

  return prescricao;
}

export async function alterarPrescricao({ original, payload, paciente, usuario, motivo }) {
  if (!motivo?.trim()) {
    throw new Error("O motivo da alteração é obrigatório.");
  }

  await db.entities.PrescricaoPaciente.update(original.id, {
    status: "Substituida",
    dataFim: hojeISO(),
    motivo_alteracao: motivo.trim(),
    medico_alterou: usuario?.nome || "",
    data_alteracao: new Date().toISOString(),
  });

  const nova = await db.entities.PrescricaoPaciente.create({
    ...payload,
    prescricao_anterior_id: original.id,
    status: "Ativa",
  });

  await registrarEvento({
    prescricaoId: nova.id,
    pacienteId: paciente?.id,
    tipo: "alterada",
    motivo: motivo.trim(),
    valorAnterior: original.esquemaPosologico || null,
    valorNovo: nova.esquemaPosologico || null,
    camposAlterados: ["medicamento", "dose", "horarios", "via", "frequencia", "periodo"],
    usuario,
  });

  await notificarFarmacia({
    paciente,
    prescricao: nova,
    tipo: "Prescrição alterada",
    motivo: `Prescrição alterada pelo médico: ${motivo.trim()}`,
    prioridade: "Alta",
    usuario,
  });

  return nova;
}

export async function listarCiclos({ pacienteId, prescricaoId } = {}) {
  let todos = [];
  try {
    todos = await db.entities.PrescricaoCiclo.list("-created_at");
  } catch (error) {
    console.warn("Não foi possível listar os ciclos:", error);
    return [];
  }
  return (Array.isArray(todos) ? todos : []).filter((ciclo) => {
    if (ciclo.deleted_at) return false;
    if (pacienteId && String(ciclo.paciente_id) !== String(pacienteId)) return false;
    if (prescricaoId && String(ciclo.prescricao_id) !== String(prescricaoId)) return false;
    return true;
  });
}

export async function suspenderPrescricao({ prescricao, paciente, usuario, motivo }) {
  if (!motivo?.trim()) {
    throw new Error("O motivo da suspensão é obrigatório.");
  }

  await db.entities.PrescricaoPaciente.update(prescricao.id, {
    status: "Suspensa",
    motivo_alteracao: motivo.trim(),
    medico_alterou: usuario?.nome || "",
    data_alteracao: new Date().toISOString(),
  });

  const ciclos = await listarCiclos({ prescricaoId: prescricao.id });
  for (const ciclo of ciclos) {
    if (["planejado", "parcial"].includes(String(ciclo.status))) {
      await db.entities.PrescricaoCiclo.update(ciclo.id, {
        status: "cancelado",
        justificativa: motivo.trim(),
      });
    }
  }

  await registrarEvento({
    prescricaoId: prescricao.id,
    pacienteId: paciente?.id,
    tipo: "suspensa",
    motivo: motivo.trim(),
    valorAnterior: prescricao.status || "Ativa",
    valorNovo: "Suspensa",
    usuario,
  });

  await notificarFarmacia({
    paciente,
    prescricao,
    tipo: "Prescrição suspensa",
    motivo: motivo.trim(),
    prioridade: "Alta",
    usuario,
  });
}

export async function reativarPrescricao({ prescricao, paciente, usuario, motivo }) {
  await db.entities.PrescricaoPaciente.update(prescricao.id, {
    status: "Ativa",
    motivo_alteracao: motivo?.trim() || "Prescrição reativada.",
    medico_alterou: usuario?.nome || "",
    data_alteracao: new Date().toISOString(),
  });

  await registrarEvento({
    prescricaoId: prescricao.id,
    pacienteId: paciente?.id,
    tipo: "reativada",
    motivo: motivo?.trim() || "Prescrição reativada.",
    valorAnterior: "Suspensa",
    valorNovo: "Ativa",
    usuario,
  });

  await notificarFarmacia({
    paciente,
    prescricao,
    tipo: "Prescrição reativada",
    motivo: "Prescrição reativada pelo médico. Avaliar novo ciclo.",
    usuario,
  });
}

export async function programarCiclo({
  prescricao,
  paciente,
  dias,
  dataInicio,
  complemento = false,
  justificativa,
  usuario,
}) {
  const inicio = dataInicio || hojeISO();
  const quantidade = quantidadeParaDias(prescricao, dias);
  const fim = addDaysISO(inicio, Math.max(1, Number(dias)) - 1);

  const ciclo = await db.entities.PrescricaoCiclo.create({
    prescricao_id: prescricao.id,
    paciente_id: paciente.id,
    tipo: tipoDoCiclo(dias, complemento),
    dias: Number(dias),
    data_inicio: inicio,
    data_fim: fim,
    quantidade_planejada: quantidade,
    quantidade_dispensada: 0,
    unidade: prescricao.unidade_dose || prescricao.unidade_medida || "unidade",
    status: "planejado",
    justificativa: justificativa || null,
    criado_por_id: usuario?.id || null,
    criado_por_nome: usuario?.nome || null,
    criado_por_perfil: usuario?.perfil || usuario?.cargo || "farmaceutico",
    created_at: new Date().toISOString(),
  });

  await registrarEvento({
    prescricaoId: prescricao.id,
    pacienteId: paciente.id,
    tipo: complemento ? "ciclo_complementado" : "ciclo_programado",
    motivo: justificativa || null,
    valorNovo: `${dias} dias (${inicio} a ${fim})`,
    usuario,
  });

  return ciclo;
}

export async function registrarCiclosDispensados({
  paciente,
  prescricoes = [],
  dias,
  dataInicio,
  complemento = false,
  justificativa,
  usuario,
}) {
  const inicio = dataInicio || hojeISO();
  const fim = addDaysISO(inicio, Math.max(1, Number(dias)) - 1);
  const now = new Date().toISOString();

  const ativas = (Array.isArray(prescricoes) ? prescricoes : []).filter(
    (pr) =>
      !pr.deleted_at &&
      String(pr.status || "Ativa") === "Ativa" &&
      (String(pr.pacienteId || pr.paciente_id) === String(paciente?.id))
  );

  const criados = [];
  for (const prescricao of ativas) {
    const quantidade = quantidadeParaDias(prescricao, dias);
    const ciclo = await db.entities.PrescricaoCiclo.create({
      prescricao_id: prescricao.id,
      paciente_id: paciente.id,
      tipo: tipoDoCiclo(dias, complemento),
      dias: Number(dias),
      data_inicio: inicio,
      data_fim: fim,
      quantidade_planejada: quantidade,
      quantidade_dispensada: quantidade,
      unidade: prescricao.unidade_dose || prescricao.unidade_medida || "unidade",
      status: "dispensado",
      justificativa: justificativa || null,
      criado_por_id: usuario?.id || null,
      criado_por_nome: usuario?.nome || null,
      criado_por_perfil: usuario?.perfil || usuario?.cargo || "farmaceutico",
      dispensado_por_id: usuario?.id || null,
      dispensado_por_nome: usuario?.nome || null,
      dispensado_em: now,
      created_at: now,
    });

    await registrarEvento({
      prescricaoId: prescricao.id,
      pacienteId: paciente.id,
      tipo: "dispensada",
      motivo: justificativa || `Ciclo de ${dias} dias dispensado.`,
      valorNovo: `${dias} dias (${inicio} a ${fim})`,
      usuario,
    });

    criados.push(ciclo);
  }

  return criados;
}

export const Prontuario = ProntuarioService;

export default {
  hojeISO,
  addDaysISO,
  diasEntre,
  dosesDaPrescricao,
  doseDiaria,
  quantidadeParaDias,
  tipoDoCiclo,
  coberturaDoPaciente,
  registrarEvento,
  notificarFarmacia,
  criarPrescricao,
  alterarPrescricao,
  listarCiclos,
  suspenderPrescricao,
  reativarPrescricao,
  programarCiclo,
  registrarCiclosDispensados,
  Prontuario,
};
