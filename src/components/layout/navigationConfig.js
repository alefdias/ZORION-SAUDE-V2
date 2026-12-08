import {
  LayoutDashboard,
  Package,
  ArrowLeftRight,
  Boxes,
  Building2,
  HandHelping,
  HeartHandshake,
  Settings,
  CalendarX2,
  Book,
  Activity,
  Users,
  TrendingUp,
  CreditCard,
  ShoppingCart,
  ClipboardList,
  ClipboardCheck,
  Calendar,
  Check,
  PackagePlus,
  RotateCcw,
  PackageMinus,
  UserPlus,
  Printer,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Bell,
  Pill,
  HeartPulse,
  Droplets,
  FileText,
  SendHorizontal,
  BedDouble,
  ListOrdered,
  DoorOpen,
  Send,
  Gauge,
  LifeBuoy,
  Wrench,
  BookOpen,
  Tags,
} from "lucide-react";

export const THEMES_LIST = [
  { id: "theme-ocean", name: "Oceano (Padrão)", color: "#2563eb", icon: "/icons/zorion-ocean.png" },
  { id: "theme-teal", name: "Verde Clínico", color: "#0d9488", icon: "/icons/zorion-teal.png" },
  { id: "theme-emerald", name: "Esmeralda", color: "#059669", icon: "/icons/zorion-emerald.png" },
  { id: "theme-sunset", name: "Pôr do Sol", color: "#ea580c", icon: "/icons/zorion-sunset.png" },
  { id: "theme-amethyst", name: "Ametista", color: "#9333ea", icon: "/icons/zorion-amethyst.png" },
  { id: "theme-rose", name: "Rosa Elegance", color: "#e11d48", icon: "/icons/zorion-rose.png" },
];

export function updateFaviconForTheme(themeId) {
  try {
    const found = THEMES_LIST.find((t) => t.id === themeId) || THEMES_LIST[0];
    let link = document.querySelector("link[rel~='icon']");
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      link.type = "image/png";
      document.head.appendChild(link);
    }
    if (found?.icon && link.getAttribute("href") !== found.icon) {
      link.setAttribute("href", found.icon);
    }
  } catch {
    // ignore
  }
}

export const ALL_THEME_CLASSES = [
  "theme-ocean",
  "theme-teal",
  "theme-emerald",
  "theme-sunset",
  "theme-amethyst",
  "theme-rose",
  "theme-midnight",
  "theme-verde",
  "theme-azul",
  "theme-roxo",
  "theme-ardosia",
  "theme-rosa",
  "dark",
];

// Paleta dinâmica compartilhada: usa a escala blue-* mapeada para var(--theme-*) no tailwind.config.js
const DYNAMIC_THEME_BRANDING = {
  gradient: "from-blue-600 to-blue-700",
  badge: "bg-blue-50 text-blue-700 border-blue-200/80",
  activeNav: "bg-blue-50/90 text-blue-700",
  activeIcon: "text-blue-600",
  activeBar: "bg-blue-600",
  dot: "bg-blue-500",
};

export const EDITION_BRANDING = {
  central: {
    label: "Central",
    tagline: "Farmácia Central",
    ...DYNAMIC_THEME_BRANDING,
  },
  satelite: {
    label: "Satélite",
    tagline: "Farmácia Satélite",
    ...DYNAMIC_THEME_BRANDING,
  },
  rt: {
    label: "RT",
    tagline: "Responsável Técnico",
    ...DYNAMIC_THEME_BRANDING,
  },
  diretoria: {
    label: "Diretoria",
    tagline: "Painel Executivo",
    ...DYNAMIC_THEME_BRANDING,
  },
  rh: {
    label: "RH",
    tagline: "Recursos Humanos",
    ...DYNAMIC_THEME_BRANDING,
  },
  medico: {
    label: "Médico",
    tagline: "Prescrição & Prontuário",
    ...DYNAMIC_THEME_BRANDING,
  },
  recepcao: {
    label: "Recepção",
    tagline: "Admissão, alta e leitos",
    ...DYNAMIC_THEME_BRANDING,
  },
  enfermagem: {
    label: "Enfermagem",
    tagline: "Checagem, aprazamento e cuidados",
    ...DYNAMIC_THEME_BRANDING,
  },
  terapia_ocupacional: {
    label: "Terapia Ocupacional",
    tagline: "Funcionalidade, autonomia e reinserção",
    ...DYNAMIC_THEME_BRANDING,
  },
  servico_social: {
    label: "Serviço Social",
    tagline: "Direitos, rede de apoio e proteção social",
    ...DYNAMIC_THEME_BRANDING,
  },
  nir: {
    label: "NIR",
    tagline: "Núcleo Interno de Regulação",
    ...DYNAMIC_THEME_BRANDING,
  },
  sentinela: {
    label: "Sentinela",
    tagline: "Painel de Segurança do Paciente",
    ...DYNAMIC_THEME_BRANDING,
  },
  ti: {
    label: "TI & Suporte",
    tagline: "Central de Chamados e Manutenção",
    ...DYNAMIC_THEME_BRANDING,
  },
  separacao: {
    label: "Separação",
    tagline: "Separação Unitizada por Paciente",
    ...DYNAMIC_THEME_BRANDING,
  },
  etiquetadora: {
    label: "Etiquetadora",
    tagline: "Codificação unitizada e etiquetas HL7",
    ...DYNAMIC_THEME_BRANDING,
  },
  carrinho: {
    label: "Carrinho",
    tagline: "Carrinho de Parada",
    ...DYNAMIC_THEME_BRANDING,
  },
};

export function getEditionBranding(editionId) {
  return EDITION_BRANDING[editionId] || EDITION_BRANDING.central;
}

export const moduleSections = [
  {
    id: "estoque",
    name: "Farmácia Central",
    icon: Boxes,
    mainPage: "Dashboard",
    menu: [
      { name: "Dashboard", icon: LayoutDashboard, page: "Dashboard" },
      { name: "Medicamentos", icon: Package, page: "Medicamentos" },
      {
        name: "Movimentações",
        icon: ArrowLeftRight,
        page: "Movimentacoes",
        subItems: [
          {
            name: "Entradas",
            desc: "Entrada de notas fiscais e lotes",
            tab: "entradas",
            icon: PackagePlus,
            color: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40",
          },
          {
            name: "Pedidos Satélite",
            desc: "Separação e atendimento aos pedidos",
            tab: "pedidos_satelite",
            icon: ShoppingCart,
            color: "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40",
          },
          {
            name: "Transferência",
            desc: "Transferência física entre estoques",
            tab: "transferencia",
            icon: ArrowLeftRight,
            color: "text-amber-600 bg-amber-50 dark:bg-amber-950/40",
          },
        ],
      },
      { name: "Estoque", icon: Boxes, page: "Estoque" },
      { name: "Vencimentos", icon: CalendarX2, page: "CentralVencimentos" },
    ],
  },
  {
    id: "satelite",
    name: "Farmácia Satélite",
    icon: Package,
    mainPage: "Satelite",
    menu: [
      { name: "Painel", icon: LayoutDashboard, page: "Satelite" },
      { name: "Sazonalidade", icon: TrendingUp, page: "SateliteEvolucao" },
      {
        name: "Pacientes",
        icon: Users,
        page: "PacientesMedicao",
        subItems: [
          {
            name: "Lista de Pacientes",
            desc: "Prescrições ativas e dispensação por leito",
            action: "lista",
            icon: Users,
            color: "text-blue-600 bg-blue-50 dark:bg-blue-950/40",
          },
          {
            name: "Transferir de Ala",
            desc: "Transferência física entre enfermarias/alas",
            action: "transferir_ala",
            icon: ArrowLeftRight,
            color: "text-amber-600 bg-amber-50 dark:bg-amber-950/40",
          },
          {
            name: "Imprimir Prescrições",
            desc: "Checklist de aprazamento e dispensação",
            action: "imprimir_presc",
            icon: Printer,
            badge: "A4",
            color: "text-sky-600 bg-sky-50 dark:bg-sky-950/40",
          },
          {
            name: "Troca por Validade (344)",
            desc: "Substituição e descarte com Portaria 344",
            action: "troca_lote",
            icon: RefreshCw,
            color: "text-purple-600 bg-purple-50 dark:bg-purple-950/40",
          },
          {
            name: "Cancelar / Estornar Baixa",
            desc: "Reverter baixas de medicação recentes",
            action: "estornar_baixa",
            icon: RotateCcw,
            color: "text-rose-600 bg-rose-50 dark:bg-rose-950/40",
          },
        ],
      },
      {
        name: "Movimentações",
        icon: ArrowLeftRight,
        page: "SateliteMovimentacoes",
        subItems: [
          {
            name: "Pedidos à Central",
            desc: "Solicitação avulsa / urgente à Farmácia Central",
            tab: "pedidos_urgencia",
            icon: PackagePlus,
            badge: "Manual",
            color: "text-blue-600 bg-blue-50 dark:bg-blue-950/40",
          },
          {
            name: "Devoluções",
            desc: "Devolução de medicamentos e materiais",
            tab: "devolucoes",
            icon: RotateCcw,
            color: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40",
          },
          {
            name: "Saídas",
            desc: "Dispensação e saídas gerais de estoque",
            tab: "saidas",
            icon: PackageMinus,
            color: "text-rose-600 bg-rose-50 dark:bg-rose-950/40",
          },
          {
            name: "Passagem de Plantão",
            desc: "Registro e conferência de troca de turno",
            tab: "passagem_plantao",
            icon: ClipboardList,
            color: "text-purple-600 bg-purple-50 dark:bg-purple-950/40",
          },
          {
            name: "Mapa Mensal de Dispensação",
            desc: "Relatório impresso A4 por leito/paciente",
            tab: "mapa_mensal",
            icon: Calendar,
            badge: "A4",
            color: "text-sky-600 bg-sky-50 dark:bg-sky-950/40",
          },
        ],
      },
      { name: "Portaria 344", icon: Book, page: "LivroRegistro" },
      { name: "Estoque", icon: Package, page: "SateliteEstoque" },
      { name: "Balanço", icon: ClipboardCheck, page: "SateliteInventario" },
      { name: "Mapa de Dispensação", icon: Calendar, page: "MapaDispensacao" },
      {
        name: "Carrinho de Parada",
        icon: Activity,
        page: "SateliteCarrinho",
      },
    ],
  },
  {
    id: "rt",
    name: "Responsável Técnico (RT)",
    icon: ShieldCheck,
    mainPage: "ResponsavelTecnico",
    menu: [
      { name: "Dashboard RT", icon: ShieldCheck, page: "ResponsavelTecnico" },
      { name: "Portaria 344", icon: Book, page: "LivroRegistro" },
      { name: "Vencimentos & Perdas", icon: CalendarX2, page: "Vencimentos" },
      { name: "Compras (MMC)", icon: ShoppingCart, page: "Compras" },
      { name: "Estoque Central", icon: Boxes, page: "Estoque" },
      { name: "Estoque Satélite", icon: Package, page: "SateliteEstoque" },
      { name: "Balanço Satélite", icon: ClipboardCheck, page: "SateliteInventario" },
      { name: "Mapa de Dispensação", icon: Calendar, page: "MapaDispensacao" },
      { name: "Cadastros", icon: Building2, page: "Cadastros" },
      { name: "Empréstimos", icon: HandHelping, page: "Emprestimos" },
      { name: "Configurações", icon: Settings, page: "Configuracoes" },
    ],
  },
  {
    id: "diretoria",
    name: "Diretoria",
    icon: TrendingUp,
    mainPage: "Diretoria",
    menu: [
      { name: "Indicadores Hospitalares", icon: TrendingUp, page: "Diretoria", tab: "indicadores", defaultTab: true },
      { name: "Consumo & Farmácia", icon: Package, page: "Diretoria", tab: "farmacia" },
    ],
  },
  {
    id: "rh",
    name: "Recursos Humanos",
    icon: Users,
    mainPage: "RH",
    menu: [{ name: "Funcionários", icon: Users, page: "RH" }],
  },
  {
    id: "medico",
    name: "Médico",
    icon: Stethoscope,
    mainPage: "Medico",
    menu: [
      { name: "Visão Geral", icon: Activity, page: "Medico", tab: "painel", defaultTab: true },
      { name: "Pacientes Internados", icon: Users, page: "Medico", tab: "pacientes" },
      { name: "Prescrições", icon: ClipboardList, page: "Medico", tab: "prescricoes" },
      { name: "Altas & Programadas", icon: DoorOpen, page: "Medico", tab: "altas" },
      { name: "Memorandos", icon: FileText, page: "Medico", tab: "memorandos" },
      { name: "Alertas Sentinela", icon: ShieldCheck, page: "Medico", tab: "sentinela" },
      { name: "Contenção / Intercorrência", icon: HeartPulse, page: "Medico", tab: "contencao" },
      { name: "Restrição de Visitas", icon: ShieldCheck, page: "Medico", tab: "restricoes" },
      { name: "Notificações", icon: Bell, page: "Medico", tab: "notificacoes" },
      { name: "Configuração", icon: Settings, page: "Medico", tab: "configuracao" },
    ],
  },
  {
    id: "recepcao",
    name: "Recepção",
    icon: Building2,
    mainPage: "Recepcao",
    menu: [
      { name: "Acolhimento / Chegada", icon: ClipboardList, page: "Recepcao", tab: "acolhimento", defaultTab: true },
      { name: "Calendário de Internações", icon: Calendar, page: "Recepcao", tab: "calendario" },
      { name: "Pertences & Valores", icon: Package, page: "Recepcao", tab: "pertences" },
      { name: "Alta Segura", icon: ClipboardCheck, page: "Recepcao", tab: "alta_segura" },
      { name: "Relatório de Tempos", icon: TrendingUp, page: "Recepcao", tab: "relatorio" },
      { name: "Pacientes", icon: Users, page: "Recepcao", tab: "pacientes" },
      { name: "Mapa de Leitos", icon: Building2, page: "Recepcao", tab: "leitos" },
      { name: "Visitas", icon: UserPlus, page: "Recepcao", tab: "visitas" },
    ],
  },
  {
    id: "enfermagem",
    name: "Enfermagem",
    icon: Activity,
    mainPage: "Enfermagem",
    menu: [
      {
        name: "Painel",
        icon: Activity,
        page: "Enfermagem",
        tab: "painel",
        defaultTab: true,
      },
      { name: "Pacientes", icon: Users, page: "Enfermagem", tab: "pacientes" },
      { name: "Medicações", icon: Pill, page: "Enfermagem", tab: "medicacoes" },
      {
        name: "Folha de Aprazamento",
        icon: ClipboardList,
        page: "Enfermagem",
        tab: "aprazamento",
      },
      {
        name: "Sinais Vitais",
        icon: HeartPulse,
        page: "Enfermagem",
        tab: "sinais",
      },
      {
        name: "Balanço Hídrico",
        icon: Droplets,
        page: "Enfermagem",
        tab: "balanco",
      },
      {
        name: "Cuidados",
        icon: ClipboardCheck,
        page: "Enfermagem",
        tab: "cuidados",
      },
      {
        name: "Anotações",
        icon: FileText,
        page: "Enfermagem",
        tab: "anotacoes",
      },
      {
        name: "Passagem de Plantão",
        icon: SendHorizontal,
        page: "Enfermagem",
        tab: "plantao",
      },
      {
        name: "Memorandos",
        icon: FileText,
        page: "Enfermagem",
        tab: "memorandos",
      },
      {
        name: "Alertas Sentinela",
        icon: ShieldCheck,
        page: "Enfermagem",
        tab: "sentinela",
      },
      {
        name: "Contenção / Intercorrência",
        icon: HeartPulse,
        page: "Enfermagem",
        tab: "contencao",
      },
      {
        name: "Carrinho de Parada",
        icon: Activity,
        page: "EnfermagemCarrinho",
      },
      {
        name: "Configuração",
        icon: Settings,
        page: "Enfermagem",
        tab: "configuracao",
      },
    ],
  },
  {
    id: "terapia_ocupacional",
    name: "Terapia Ocupacional",
    icon: HeartPulse,
    mainPage: "TerapiaOcupacional",
    menu: [
      {
        name: "Painel",
        icon: Activity,
        page: "TerapiaOcupacional",
        tab: "painel",
        defaultTab: true,
      },
      {
        name: "Agenda",
        icon: Calendar,
        page: "TerapiaOcupacional",
        tab: "agenda",
      },
      {
        name: "Pacientes",
        icon: Users,
        page: "TerapiaOcupacional",
        tab: "pacientes",
      },
      {
        name: "Avaliações",
        icon: ClipboardList,
        page: "TerapiaOcupacional",
        tab: "avaliacoes",
      },
      {
        name: "Plano Terapêutico",
        icon: FileText,
        page: "TerapiaOcupacional",
        tab: "plano",
      },
      {
        name: "Atendimentos",
        icon: HeartPulse,
        page: "TerapiaOcupacional",
        tab: "atendimentos",
      },
      {
        name: "Grupos",
        icon: Users,
        page: "TerapiaOcupacional",
        tab: "grupos",
      },
      {
        name: "Visitas",
        icon: Building2,
        page: "TerapiaOcupacional",
        tab: "visitas",
      },
      {
        name: "Adaptações",
        icon: Package,
        page: "TerapiaOcupacional",
        tab: "adaptacoes",
      },
      {
        name: "Anexos",
        icon: FileText,
        page: "TerapiaOcupacional",
        tab: "anexos",
      },
      {
        name: "Alta",
        icon: Activity,
        page: "TerapiaOcupacional",
        tab: "alta",
      },
      {
        name: "Relatórios",
        icon: TrendingUp,
        page: "TerapiaOcupacional",
        tab: "relatorios",
      },
      {
        name: "Configuração",
        icon: Settings,
        page: "TerapiaOcupacional",
        tab: "configuracao",
      },
    ],
  },
  {
    id: "servico_social",
    name: "Serviço Social",
    icon: HeartHandshake,
    mainPage: "ServicoSocial",
    menu: [
      {
        name: "Painel",
        icon: Activity,
        page: "ServicoSocial",
        tab: "painel",
        defaultTab: true,
      },
      {
        name: "Calendário de Internações",
        icon: Calendar,
        page: "ServicoSocial",
        tab: "calendario",
      },
      {
        name: "Pacientes",
        icon: Users,
        page: "ServicoSocial",
        tab: "pacientes",
      },
      {
        name: "Estudo Social",
        icon: ClipboardList,
        page: "ServicoSocial",
        tab: "estudo",
      },
      {
        name: "Atendimentos",
        icon: HeartHandshake,
        page: "ServicoSocial",
        tab: "atendimentos",
      },
      {
        name: "Visitas",
        icon: Building2,
        page: "ServicoSocial",
        tab: "visitas",
      },
      {
        name: "Restrição de Visitas",
        icon: ShieldCheck,
        page: "ServicoSocial",
        tab: "restricoes",
      },
      {
        name: "Encaminhamentos",
        icon: SendHorizontal,
        page: "ServicoSocial",
        tab: "encaminhamentos",
      },
      {
        name: "Benefícios",
        icon: CreditCard,
        page: "ServicoSocial",
        tab: "beneficios",
      },
      {
        name: "Relatórios",
        icon: TrendingUp,
        page: "ServicoSocial",
        tab: "relatorios",
      },
      {
        name: "Alta / Desligamento",
        icon: Check,
        page: "ServicoSocial",
        tab: "alta",
      },
      {
        name: "Configuração",
        icon: Settings,
        page: "ServicoSocial",
        tab: "configuracao",
      },
    ],
  },
  {
    id: "nir",
    name: "Núcleo Interno de Regulação",
    icon: BedDouble,
    mainPage: "NIR",
    menu: [
      {
        name: "Painel",
        icon: Gauge,
        page: "NIR",
        tab: "painel",
        defaultTab: true,
      },
      {
        name: "Acolhimento (Recepção)",
        icon: UserPlus,
        page: "NIR",
        tab: "acolhimento",
      },
      {
        name: "Pertences & Valores",
        icon: Package,
        page: "NIR",
        tab: "pertences",
      },
      {
        name: "Mapa de Leitos",
        icon: BedDouble,
        page: "NIR",
        tab: "leitos",
      },
      {
        name: "Solicitações",
        icon: ClipboardList,
        page: "NIR",
        tab: "solicitacoes",
      },
      {
        name: "Fila de Espera",
        icon: ListOrdered,
        page: "NIR",
        tab: "fila",
      },
      {
        name: "Transferências",
        icon: ArrowLeftRight,
        page: "NIR",
        tab: "transferencias",
      },
      {
        name: "Altas",
        icon: DoorOpen,
        page: "NIR",
        tab: "altas",
      },
      {
        name: "Alta Segura",
        icon: ClipboardCheck,
        page: "NIR",
        tab: "alta_segura",
      },
      {
        name: "Regulação Externa",
        icon: Send,
        page: "NIR",
        tab: "externa",
      },
      {
        name: "Indicadores",
        icon: TrendingUp,
        page: "NIR",
        tab: "indicadores",
      },
      {
        name: "Configuração",
        icon: Settings,
        page: "NIR",
        tab: "configuracao",
      },
    ],
  },
  {
    id: "sentinela",
    name: "Sentinela",
    icon: ShieldCheck,
    mainPage: "Sentinela",
    menu: [
      {
        name: "Painel de Alertas",
        icon: Bell,
        page: "Sentinela",
        tab: "painel",
        defaultTab: true,
      },
    ],
  },
  {
    id: "ti",
    name: "TI & Suporte",
    icon: LifeBuoy,
    mainPage: "TI",
    menu: [
      { name: "Painel TI", icon: LayoutDashboard, page: "TI", tab: "painel", defaultTab: true },
      { name: "Chamados", icon: LifeBuoy, page: "TI", tab: "chamados" },
      { name: "Base de Conhecimento", icon: BookOpen, page: "TI", tab: "kb" },
      { name: "Manutenção", icon: Wrench, page: "TI", tab: "manutencao" },
      { name: "Usuários & Acessos", icon: Users, page: "TI", tab: "usuarios" },
      { name: "Auditoria & Logs", icon: FileText, page: "TI", tab: "auditoria" },
      { name: "Etiquetadora", icon: Tags, page: "TI", tab: "etiquetadora" },
      { name: "Configurações TI", icon: Settings, page: "TI", tab: "config" },
    ],
  },
  {
    id: "separacao",
    name: "Separação",
    icon: ClipboardCheck,
    mainPage: "Separacao",
    menu: [
      { name: "Pendências", icon: LayoutDashboard, page: "Separacao", tab: "pendencias", defaultTab: true },
      { name: "Separar Paciente", icon: ClipboardCheck, page: "Separacao", tab: "separar" },
      { name: "Impressão Diária", icon: Printer, page: "Separacao", tab: "impressao" },
      { name: "Histórico & Auditoria", icon: FileText, page: "Separacao", tab: "historico" },
    ],
  },
  {
    id: "etiquetadora",
    name: "Etiquetadora",
    icon: Printer,
    mainPage: "Etiquetadora",
    menu: [
      { name: "Etiquetadora", icon: Printer, page: "Etiquetadora" },
    ],
  },
  {
    id: "carrinho",
    name: "Carrinho de Parada",
    icon: Activity,
    mainPage: "CarrinhoParada",
    menu: [{ name: "Carrinho de Parada", icon: Activity, page: "CarrinhoParada" }],
  },
];

export function getCurrentSection(pageName) {
  let savedSectionId = null;
  let selectedMod = null;
  try {
    savedSectionId = sessionStorage.getItem("zorion_active_section");
    selectedMod = sessionStorage.getItem("zorion_selected_module");
  } catch {
    // ignore
  }

  if (selectedMod === "farmacia_satelite") {
    const sat = moduleSections.find((sec) => sec.id === "satelite");
    if (pageName === "CarrinhoParada") {
      if (savedSectionId === "satelite") {
        return moduleSections.find((sec) => sec.id === "satelite");
      }
      if (savedSectionId === "enfermagem") {
        return moduleSections.find((sec) => sec.id === "enfermagem");
      }
      return moduleSections.find((sec) => sec.id === "carrinho") || sat;
    }
    return sat || moduleSections[1];
  }

  if (savedSectionId) {
    const matchedSaved = moduleSections.find((sec) => sec.id === savedSectionId);
    if (matchedSaved && matchedSaved.menu.some((m) => m.page === pageName)) {
      return matchedSaved;
    }
  }

  if (pageName === "RH") {
    try {
      sessionStorage.setItem("zorion_active_section", "rh");
    } catch {
      // ignore
    }
    return moduleSections.find((sec) => sec.id === "rh");
  }

  if (pageName === "Medico") {
    try {
      sessionStorage.setItem("zorion_active_section", "medico");
    } catch {
      // ignore
    }
    return moduleSections.find((sec) => sec.id === "medico");
  }

  if (pageName === "TerapiaOcupacional") {
    try {
      sessionStorage.setItem("zorion_active_section", "terapia_ocupacional");
    } catch {
      // ignore
    }
    return moduleSections.find((sec) => sec.id === "terapia_ocupacional");
  }

  if (pageName === "ServicoSocial") {
    try {
      sessionStorage.setItem("zorion_active_section", "servico_social");
    } catch {
      // ignore
    }
    return moduleSections.find((sec) => sec.id === "servico_social");
  }

  if (pageName === "NIR") {
    try {
      sessionStorage.setItem("zorion_active_section", "nir");
    } catch {
      // ignore
    }
    return moduleSections.find((sec) => sec.id === "nir");
  }

  if (pageName === "Sentinela") {
    try {
      sessionStorage.setItem("zorion_active_section", "sentinela");
    } catch {
      // ignore
    }
    return moduleSections.find((sec) => sec.id === "sentinela");
  }

  if (pageName === "TI") {
    try {
      sessionStorage.setItem("zorion_active_section", "ti");
    } catch {
      // ignore
    }
    return moduleSections.find((sec) => sec.id === "ti");
  }

  if (pageName === "Separacao") {
    try {
      sessionStorage.setItem("zorion_active_section", "separacao");
    } catch {
      // ignore
    }
    return moduleSections.find((sec) => sec.id === "separacao");
  }

  if (pageName === "Etiquetadora") {
    try {
      sessionStorage.setItem("zorion_active_section", "etiquetadora");
    } catch {
      // ignore
    }
    return moduleSections.find((sec) => sec.id === "etiquetadora");
  }

  if (pageName === "Enfermagem" || pageName === "EnfermagemCarrinho") {
    try {
      sessionStorage.setItem("zorion_active_section", "enfermagem");
    } catch {
      // ignore
    }
    return moduleSections.find((sec) => sec.id === "enfermagem");
  }

  if (pageName === "Recepcao") {
    try {
      sessionStorage.setItem("zorion_active_section", "recepcao");
    } catch {
      // ignore
    }
    return moduleSections.find((sec) => sec.id === "recepcao");
  }

  if (pageName === "Diretoria") {
    try {
      sessionStorage.setItem("zorion_active_section", "diretoria");
    } catch {
      // ignore
    }
    return moduleSections.find((sec) => sec.id === "diretoria");
  }

  if (
    pageName === "ResponsavelTecnico" ||
    pageName === "Vencimentos" ||
    pageName === "Compras" ||
    pageName === "Cadastros" ||
    pageName === "Emprestimos" ||
    pageName === "Configuracoes"
  ) {
    try {
      sessionStorage.setItem("zorion_active_section", "rt");
    } catch {
      // ignore
    }
    return moduleSections.find((sec) => sec.id === "rt");
  }

  if (
    pageName === "Satelite" ||
    pageName === "SateliteEvolucao" ||
    pageName === "PacientesMedicao" ||
    pageName === "SateliteMovimentacoes" ||
    pageName === "PassagemPlantao" ||
    pageName === "SateliteEstoque" ||
    pageName === "SatelitePortaria" ||
    pageName === "SateliteInventario" ||
    pageName === "MapaDispensacao" ||
    pageName === "SateliteCarrinho"
  ) {
    try {
      sessionStorage.setItem("zorion_active_section", "satelite");
    } catch {
      // ignore
    }
    return moduleSections.find((sec) => sec.id === "satelite");
  }

  if (pageName === "LivroRegistro") {
    if (savedSectionId === "rt") {
      return moduleSections.find((sec) => sec.id === "rt");
    }
    const sat = moduleSections.find((sec) => sec.id === "satelite");
    return sat || moduleSections[0];
  }

  for (const sec of moduleSections) {
    if (sec.menu.some((m) => m.page === pageName)) {
      try {
        sessionStorage.setItem("zorion_active_section", sec.id);
      } catch {
        // ignore
      }
      return sec;
    }
  }

  return moduleSections[0];
}

export function buildMenuItemUrl(createPageUrl, item) {
  if (item.tab) return `${createPageUrl(item.page)}?tab=${item.tab}`;
  return createPageUrl(item.page);
}

export function isMenuItemActive(item, currentPageName, currentTab) {
  if (currentPageName !== item.page) return false;
  if (item.tab) {
    return currentTab ? currentTab === item.tab : Boolean(item.defaultTab);
  }
  return true;
}

export function buildSubItemUrl(createPageUrl, parentPage, sub) {
  if (sub.page) return createPageUrl(sub.page);
  if (sub.tab) return `${createPageUrl(parentPage)}?tab=${sub.tab}`;
  return `${createPageUrl(parentPage)}?action=${sub.action || ""}`;
}

export function getPageBreadcrumb(activeSection, currentPageName, currentTab, currentAction) {
  const menuItem =
    activeSection?.menu?.find((m) => isMenuItemActive(m, currentPageName, currentTab)) ||
    activeSection?.menu?.find((m) => m.page === currentPageName);
  const pageTitle = menuItem?.name || currentPageName || "Início";

  let subTitle = null;
  if (menuItem?.subItems?.length) {
    const matchedSub = menuItem.subItems.find(
      (s) => (s.tab && s.tab === currentTab) || (s.action && s.action === currentAction)
    );
    if (matchedSub) subTitle = matchedSub.name;
  }

  return {
    sectionName: activeSection?.name || "Zorion",
    pageTitle,
    subTitle,
  };
}

