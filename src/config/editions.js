/**
 * Edições do ZORION.
 *
 * Cada edição gera um executável próprio, mas todas compartilham o mesmo
 * código e o mesmo banco. A edição define:
 *  - quais páginas aparecem no menu;
 *  - qual é a página inicial;
 *  - se o perfil é somente leitura;
 *  - qual usuário do PostgreSQL deve ser usado (implementação futura).
 */
export const EDITIONS = {
  farmacia: {
    id: "farmacia",
    name: "ZORION Farmácia",
    shortName: "Farmácia",
    description: "Farmácia Central e Farmácia Satélite",
    defaultPage: "Dashboard",
    readOnly: false,
    enabled: true,
    dbUser: "zorion_farmacia",
    sections: ["estoque", "satelite"],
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
      "Saidas",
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

  return "farmacia";
}

export function getEdition() {
  return EDITIONS[getEditionId()] || EDITIONS.farmacia;
}
