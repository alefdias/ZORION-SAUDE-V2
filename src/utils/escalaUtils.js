export const EQUIPES = [
  {
    id: "enfermagem",
    label: "Enfermagem",
    descricao: "Enfermeiro e Técnico de Enfermagem",
    perfis: ["enfermeiro", "tecnico_enfermagem"],
  },
  {
    id: "farmacia",
    label: "Farmácia",
    descricao: "Farmacêutico, Auxiliar de Farmácia e RT",
    perfis: ["farmaceutico", "auxiliar_farmacia", "responsavel_tecnico"],
  },
  {
    id: "medica",
    label: "Médica",
    descricao: "Médicos",
    perfis: ["medico"],
  },
  {
    id: "servico_social",
    label: "Serviço Social",
    descricao: "Assistente Social e Coordenador de Serviço Social",
    perfis: ["assistente_social", "coordenador_ss"],
  },
  {
    id: "regulacao",
    label: "Regulação (NIR)",
    descricao: "Regulador e Coordenador do NIR",
    perfis: ["regulador", "coordenador_nir"],
  },
  {
    id: "etiquetadora",
    label: "Etiquetadora",
    descricao: "Operador de Etiquetadora",
    perfis: ["operador_etiquetadora"],
  },
  {
    id: "administrativo",
    label: "Administrativo",
    descricao: "Gestor, Coordenador, RH, Diretoria e Recepção",
    perfis: ["gestor", "coordenador", "rh", "diretoria", "recepcionista"],
  },
];

export const TURNOS_ESCALA = [
  { id: "manha", label: "Manhã", inicio: "07:00", fim: "13:00" },
  { id: "tarde", label: "Tarde", inicio: "13:00", fim: "19:00" },
  { id: "noite", label: "Noite", inicio: "19:00", fim: "07:00" },
  { id: "diurno", label: "Diurno", inicio: "07:00", fim: "19:00" },
  { id: "folga", label: "Folga", inicio: null, fim: null },
];

export const STATUS_ESCALA = ["Rascunho", "Publicada", "Encerrada", "Cancelada"];

export const STATUS_FUNCIONARIO = [
  "Ativo",
  "Férias",
  "Afastado",
  "Desligado",
];

export const TIPOS_VINCULO = ["CLT", "PJ", "Estágio", "Temporário", "Autônomo"];

export const CARGAS_HORARIAS = ["20h", "30h", "36h", "40h", "44h", "12x36"];

const EQUIPE_POR_PERFIL = EQUIPES.reduce((mapa, equipe) => {
  equipe.perfis.forEach((perfil) => {
    mapa[perfil] = equipe.id;
  });
  return mapa;
}, {});

export function equipeDoPerfil(perfil) {
  const valor = String(perfil || "").trim().toLowerCase();
  if (EQUIPE_POR_PERFIL[valor]) return EQUIPE_POR_PERFIL[valor];
  if (valor.includes("enfermeir") || valor.includes("tec")) return "enfermagem";
  if (valor.includes("farmac") || valor.includes("auxiliar")) return "farmacia";
  if (valor.includes("medic")) return "medica";
  return "administrativo";
}

export function equipeDoFuncionario(funcionario) {
  const equipe = String(funcionario?.equipe || "").trim().toLowerCase();
  if (EQUIPES.some((item) => item.id === equipe)) return equipe;
  return equipeDoPerfil(funcionario?.perfil || funcionario?.cargo);
}

export function rotuloEquipe(equipeId) {
  return EQUIPES.find((equipe) => equipe.id === equipeId)?.label || equipeId;
}

export function funcionariosDaEquipe(funcionarios = [], equipeId) {
  if (!equipeId) return funcionarios;
  return funcionarios.filter(
    (funcionario) => equipeDoFuncionario(funcionario) === equipeId
  );
}

export function turnoInfo(turnoId) {
  return (
    TURNOS_ESCALA.find((turno) => turno.id === turnoId) || TURNOS_ESCALA[0]
  );
}

export function diaDaSemanaCurto(iso) {
  const data = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(data.getTime())) return "";
  return ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"][data.getUTCDay()];
}

export function formatarDataCurta(iso) {
  const valor = String(iso || "").slice(0, 10);
  const [ano, mes, dia] = valor.split("-");
  if (!ano || !mes || !dia) return "";
  return `${dia}/${mes}`;
}

export function formatarPeriodo(inicio, fim) {
  const a = formatarDataCurta(inicio);
  const b = formatarDataCurta(fim);
  return a && b ? `${a} a ${b}` : a || b || "—";
}

export function datasDoPeriodo(inicio, fim, limite = 31) {
  if (!inicio || !fim) return [];
  const start = new Date(`${String(inicio).slice(0, 10)}T00:00:00Z`);
  const end = new Date(`${String(fim).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [];
  if (end < start) return [];

  const datas = [];
  const cursor = new Date(start);
  while (cursor <= end && datas.length < limite) {
    datas.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return datas;
}

export function chaveEscala(funcionarioId, data) {
  return `${String(funcionarioId)}|${String(data).slice(0, 10)}`;
}

export function montarMapaItens(itens = []) {
  const mapa = new Map();
  itens
    .filter((item) => !item.deleted_at)
    .forEach((item) => {
      mapa.set(chaveEscala(item.funcionario_id, item.data), item);
    });
  return mapa;
}

export function detectarConflitos({
  itensNovos = [],
  itensExistentes = [],
  escalaId = null,
} = {}) {
  const conflitos = [];
  const vistos = new Set();

  itensNovos
    .filter((item) => item.turno && item.turno !== "folga")
    .forEach((novo) => {
      const existente = itensExistentes.find(
        (item) =>
          !item.deleted_at &&
          String(item.funcionario_id) === String(novo.funcionario_id) &&
          String(item.data).slice(0, 10) === String(novo.data).slice(0, 10) &&
          String(item.escala_id) !== String(escalaId || "") &&
          String(item.status || "Ativo") !== "Cancelado"
      );
      if (!existente) return;
      const chave = `${novo.funcionario_id}|${novo.data}|${existente.escala_id}`;
      if (vistos.has(chave)) return;
      vistos.add(chave);
      conflitos.push({
        funcionario_id: novo.funcionario_id,
        funcionario_nome: novo.funcionario_nome,
        data: String(novo.data).slice(0, 10),
        escala_id: existente.escala_id,
        turno_existente: existente.turno,
      });
    });

  return conflitos;
}

export function resumoEscala(itens = []) {
  const ativos = itens.filter(
    (item) => !item.deleted_at && String(item.status || "Ativo") !== "Cancelado"
  );
  const porTurno = {};
  ativos.forEach((item) => {
    porTurno[item.turno] = (porTurno[item.turno] || 0) + 1;
  });
  return {
    total: ativos.length,
    funcionarios: new Set(ativos.map((item) => item.funcionario_id)).size,
    porTurno,
  };
}
