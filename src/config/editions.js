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
    description: "Farmácia Central, estoque, compras e inventário",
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
      "Inventario",
      "Vencimentos",
      "Compras",
      "Relatorios",
    ],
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
      "SateliteAdiantamento",
      "SateliteMovimentacoes",
      "SateliteEstoque",
      "SateliteInventario",
      "PacientesMedicao",
      "PassagemPlantao",
      "LivroRegistro",
      "SatelitePortaria",
      "MapaDispensacao",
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
      "Relatorios",
      "Estoque",
      "Movimentacoes",
      "Vencimentos",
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
    defaultPage: "Dashboard",
    readOnly: true,
    enabled: true,
    dbUser: "zorion_diretoria",
    moduleKey: "diretoria",
    sections: ["estoque", "satelite"],
    pages: [
      "Dashboard",
      "Relatorios",
      "Estoque",
      "Movimentacoes",
      "SateliteEstoque",
      "SateliteInventario",
      "LivroRegistro",
      "SatelitePortaria",
      "MapaDispensacao",
    ],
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

  carrinho: {
    id: "carrinho",
    name: "ZORION Carrinho",
    shortName: "Carrinho",
    description: "Carrinho de parada — módulo em implantação",
    defaultPage: "CarrinhoParada",
    readOnly: false,
    enabled: false,
    dbUser: "zorion_carrinho",
    moduleKey: "carrinho_parada",
    sections: ["carrinho"],
    pages: ["CarrinhoParada", "PacientesMedicao"],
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
