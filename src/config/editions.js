/**
 * Edições do ZORION.
 *
 * Cada edição gera um executável próprio, mas todas compartilham o mesmo
 * código e o mesmo banco. A edição define:
 *  - quais páginas aparecem no menu;
 *  - qual é a página inicial;
 *  - se o perfil é somente leitura;
 *  - qual módulo aparece na tela de boas-vindas;
 *  - qual usuário do PostgreSQL deve ser usado (implementação futura).
 */
export const EDITIONS = {
  central: {
    id: "central",
    name: "ZORION Central",
    shortName: "Central",
    description: "Farmácia Central, medicamentos, estoque e consulta de validades",
    defaultPage: "Dashboard",
    readOnly: false,
    enabled: true,
    dbUser: "zorion_central",
    moduleKey: "estoque_farmacia",
    sections: ["estoque"],
    pages: [
      "Dashboard",
      "Medicamentos",
      "Movimentacoes",
      "Entradas",
      "Estoque",
      "CentralVencimentos",
    ],
  },

  etiquetadora: {
    id: "etiquetadora",
    name: "ZORION Etiquetadora",
    shortName: "Etiquetadora",
    description:
      "Codificação unitizada dos medicamentos e envio das etiquetas ao tracker HL7",
    defaultPage: "Etiquetadora",
    readOnly: false,
    enabled: true,
    dbUser: "zorion_etiquetadora",
    moduleKey: "etiquetadora",
    sections: ["etiquetadora"],
    pages: ["Etiquetadora"],
  },

  satelite: {
    id: "satelite",
    name: "ZORION Satélite",
    shortName: "Satélite",
    description: "Dispensação, pacientes, balanço e Portaria 344",
    defaultPage: "Satelite",
    readOnly: false,
    enabled: true,
    dbUser: "zorion_satelite",
    moduleKey: "farmacia_satelite",
    sections: ["satelite"],
    pages: [
      "Satelite",
      "SateliteEvolucao",
      "SateliteMovimentacoes",
      "SateliteEstoque",
      "SateliteInventario",
      "PacientesMedicao",
      "PassagemPlantao",
      "LivroRegistro",
      "SatelitePortaria",
      "MapaDispensacao",
      "SateliteCarrinho",
    ],
  },

  rt: {
    id: "rt",
    name: "ZORION RT",
    shortName: "RT",
    description: "Responsabilidade Técnica, Portaria 344 e auditoria",
    defaultPage: "ResponsavelTecnico",
    readOnly: false,
    enabled: true,
    dbUser: "zorion_rt",
    moduleKey: "responsavel_tecnico",
    sections: ["rt"],
    pages: [
      "ResponsavelTecnico",
      "LivroRegistro",
      "SatelitePortaria",
      "Estoque",
      "Movimentacoes",
      "Vencimentos",
      "Compras",
      "SateliteEstoque",
      "SateliteInventario",
      "MapaDispensacao",
      "Cadastros",
      "Emprestimos",
      "Configuracoes",
    ],
  },

  diretoria: {
    id: "diretoria",
    name: "ZORION Diretoria",
    shortName: "Diretoria",
    description: "Indicadores, relatórios e auditoria somente leitura",
    defaultPage: "Diretoria",
    readOnly: true,
    enabled: true,
    dbUser: "zorion_diretoria",
    moduleKey: "diretoria",
    sections: ["diretoria"],
    pages: ["Diretoria"],
  },

  rh: {
    id: "rh",
    name: "ZORION RH",
    shortName: "RH",
    description: "Funcionários, usuários, perfis e permissões",
    defaultPage: "RH",
    readOnly: false,
    enabled: true,
    dbUser: "zorion_rh",
    moduleKey: "rh",
    sections: ["rh"],
    pages: ["RH"],
  },

  medico: {
    id: "medico",
    name: "ZORION Médico",
    shortName: "Médico",
    description: "Prescrição, prontuário e acompanhamento clínico",
    defaultPage: "Medico",
    readOnly: false,
    enabled: true,
    dbUser: "zorion_medico",
    moduleKey: "medico",
    sections: ["medico"],
    pages: ["Medico"],
  },

  recepcao: {
    id: "recepcao",
    name: "ZORION Recepção",
    shortName: "Recepção",
    description: "Admissão, alta, leitos, pacientes e visitas",
    defaultPage: "Recepcao",
    readOnly: false,
    enabled: true,
    dbUser: "zorion_recepcao",
    moduleKey: "recepcao",
    sections: ["recepcao"],
    pages: ["Recepcao"],
  },

  enfermagem: {
    id: "enfermagem",
    name: "ZORION Enfermagem",
    shortName: "Enfermagem",
    description: "Checagem, sinais vitais, balanço, cuidados e plantão",
    defaultPage: "Enfermagem",
    readOnly: false,
    enabled: true,
    dbUser: "zorion_enfermagem",
    moduleKey: "enfermagem",
    sections: ["enfermagem"],
    pages: ["Enfermagem", "EnfermagemCarrinho"],
  },

  terapia_ocupacional: {
    id: "terapia_ocupacional",
    name: "ZORION Terapia Ocupacional",
    shortName: "TO",
    description:
      "Avaliação ocupacional, plano terapêutico, atendimentos, grupos e alta",
    defaultPage: "TerapiaOcupacional",
    readOnly: false,
    enabled: true,
    dbUser: "zorion_to",
    moduleKey: "terapia_ocupacional",
    sections: ["terapia_ocupacional"],
    pages: ["TerapiaOcupacional"],
  },

  servico_social: {
    id: "servico_social",
    name: "ZORION Serviço Social",
    shortName: "Serviço Social",
    description:
      "Estudo social, atendimentos, visitas, encaminhamentos, benefícios e alta",
    defaultPage: "ServicoSocial",
    readOnly: false,
    enabled: true,
    dbUser: "zorion_ss",
    moduleKey: "servico_social",
    sections: ["servico_social"],
    pages: ["ServicoSocial"],
  },

  nir: {
    id: "nir",
    name: "ZORION NIR",
    shortName: "NIR",
    description:
      "Núcleo Interno de Regulação — leitos, fila, transferências e altas",
    defaultPage: "NIR",
    readOnly: false,
    enabled: true,
    dbUser: "zorion_nir",
    moduleKey: "nir",
    sections: ["nir"],
    pages: ["NIR"],
  },

  sentinela: {
    id: "sentinela",
    name: "ZORION Sentinela",
    shortName: "Sentinela",
    description:
      "Painel TV e alertas sonoros de segurança e risco assistencial do paciente",
    defaultPage: "Sentinela",
    readOnly: false,
    enabled: true,
    dbUser: "zorion_sentinela",
    moduleKey: "sentinela",
    sections: ["sentinela"],
    pages: ["Sentinela"],
  },

  ti: {
    id: "ti",
    name: "ZORION TI",
    shortName: "TI",
    description:
      "Central de chamados, suporte técnico, manutenção, auditoria e infraestrutura",
    defaultPage: "TI",
    readOnly: false,
    enabled: true,
    dbUser: "zorion_ti",
    moduleKey: "ti",
    sections: ["ti"],
    pages: ["TI"],
  },

  separacao: {
    id: "separacao",
    name: "ZORION Separação",
    shortName: "Separação",
    description:
      "Separação individual de medicamentos por paciente, horários, bipagem unitizada e impressão diária",
    defaultPage: "Separacao",
    readOnly: false,
    enabled: true,
    dbUser: "zorion_separacao",
    moduleKey: "separacao",
    sections: ["separacao"],
    pages: ["Separacao"],
  },
};

export const EDITION_IDS = Object.keys(EDITIONS);

export function getEditionId() {
  try {
    const fromEnv = import.meta.env?.VITE_ZORION_EDITION;
    if (fromEnv && EDITIONS[fromEnv]) return fromEnv;
  } catch (_) {
    // ambiente sem Vite (testes/SSR)
  }

  try {
    const fromStorage = localStorage.getItem("zorion_edition");
    if (fromStorage && EDITIONS[fromStorage]) return fromStorage;
  } catch (_) {
    // localStorage indisponível
  }

  return "central";
}

export function getEdition() {
  return EDITIONS[getEditionId()] || EDITIONS.central;
}
