import { db } from "@/api/db";
import { turnoInfo } from "@/utils/escalaUtils";

async function listarSeguro(entity, orderBy) {
  try {
    const dados = await entity.list(orderBy);
    return Array.isArray(dados) ? dados : [];
  } catch (error) {
    console.warn("Não foi possível carregar os dados de escala:", error);
    return [];
  }
}

export async function listarEscalas() {
  return listarSeguro(db.entities.Escala, "-created_at");
}

export async function listarItensEscala() {
  return listarSeguro(db.entities.EscalaItem, "data");
}

export async function salvarEscala({ escala, itens = [], usuario }) {
  const now = new Date().toISOString();
  const escalaId = escala.id || crypto.randomUUID();

  const payloadEscala = {
    nome: escala.nome.trim(),
    equipe: escala.equipe,
    setor: escala.setor || null,
    data_inicio: escala.dataInicio,
    data_fim: escala.dataFim,
    turno_padrao: escala.turnoPadrao || null,
    status: escala.status || "Publicada",
    observacoes: escala.observacoes || null,
    criado_por_id: escala.criadoPorId || usuario?.id || null,
    criado_por_nome: escala.criadoPorNome || usuario?.nome || null,
  };

  if (escala.id) {
    await db.entities.Escala.update(escalaId, payloadEscala);
  } else {
    await db.entities.Escala.create({
      id: escalaId,
      ...payloadEscala,
      created_at: now,
    });
  }

  // Substitui os itens da escala.
  let existentes = [];
  try {
    existentes = await db.entities.EscalaItem.list();
  } catch {
    existentes = [];
  }
  for (const item of existentes) {
    if (
      !item.deleted_at &&
      String(item.escala_id) === String(escalaId)
    ) {
      try {
        await db.entities.EscalaItem.delete(item.id);
      } catch (error) {
        console.warn("Erro ao remover item antigo da escala:", error);
      }
    }
  }

  const itensValidos = itens.filter(
    (item) => item.turno && item.turno !== "folga"
  );

  for (const item of itensValidos) {
    const turno = turnoInfo(item.turno);
    await db.entities.EscalaItem.create({
      escala_id: escalaId,
      funcionario_id: item.funcionario_id,
      funcionario_nome: item.funcionario_nome || "",
      data: String(item.data).slice(0, 10),
      turno: item.turno,
      hora_inicio: turno.inicio,
      hora_fim: turno.fim,
      funcao: item.funcao || "",
      status: item.status || "Ativo",
      observacoes: item.observacoes || null,
      created_at: now,
    });
  }

  return { ...payloadEscala, id: escalaId, itens: itensValidos.length };
}

export async function excluirEscala(escalaId) {
  if (!escalaId) return;
  let itens = [];
  try {
    itens = await db.entities.EscalaItem.list();
  } catch {
    itens = [];
  }
  for (const item of itens) {
    if (
      !item.deleted_at &&
      String(item.escala_id) === String(escalaId)
    ) {
      try {
        await db.entities.EscalaItem.delete(item.id);
      } catch (error) {
        console.warn("Erro ao remover item da escala:", error);
      }
    }
  }
  await db.entities.Escala.delete(escalaId);
}
