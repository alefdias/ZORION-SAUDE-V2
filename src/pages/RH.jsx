import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/db";
import { useEdition } from "@/lib/EditionContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Search,
  UserPlus,
  Users,
  Check,
  RefreshCw,
  Pencil,
  UserX,
  ShieldCheck,
  Building2,
  Info,
  Lock,
  CalendarDays,
} from "lucide-react";
import { normalizeSearch } from "@/utils/searchUtils";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { hojeISO } from "@/utils/medicoUtils";
import {
  CARGAS_HORARIAS,
  STATUS_FUNCIONARIO,
  TIPOS_VINCULO,
  equipeDoPerfil,
  rotuloEquipe,
} from "@/utils/escalaUtils";
import { EscalasTab } from "@/components/rh/EscalasTab";

const PERFIS = [
  {
    value: "administrador",
    label: "Administrador",
    grupo: "ativo",
    descricao: "Acesso total ao sistema, incluindo RH e todas as edições.",
    modulos: [
      "estoque_farmacia",
      "farmacia_satelite",
      "pacientes_medicao",
      "responsavel_tecnico",
      "medico",
      "rh",
      "diretoria",
      "recepcao",
      "enfermagem",
      "terapia_ocupacional",
      "servico_social",
      "nir",
      "etiquetadora",
    ],
    niveis: "gerenciar",
  },
  {
    value: "gestor",
    label: "Gestor",
    grupo: "ativo",
    descricao:
      "Gestão da unidade, das equipes e das escalas. Pode administrar o RH.",
    modulos: ["rh"],
    niveis: { rh: "gerenciar" },
  },
  {
    value: "coordenador",
    label: "Coordenador",
    grupo: "ativo",
    descricao:
      "Coordena a equipe e monta escalas. Não administra usuários nem permissões.",
    modulos: ["rh"],
    niveis: { rh: "operar" },
  },
  {
    value: "terapeuta_ocupacional",
    label: "Terapeuta Ocupacional",
    grupo: "ativo",
    descricao:
      "Avaliação ocupacional, plano terapêutico, atendimentos, grupos, visitas e alta.",
    modulos: ["terapia_ocupacional"],
    niveis: { terapia_ocupacional: "gerenciar" },
  },
  {
    value: "coordenador_to",
    label: "Coordenador de TO",
    grupo: "ativo",
    descricao:
      "Coordena a equipe de Terapia Ocupacional, metas, agenda e indicadores.",
    modulos: ["terapia_ocupacional"],
    niveis: { terapia_ocupacional: "gerenciar" },
  },
  {
    value: "assistente_social",
    label: "Assistente Social",
    grupo: "ativo",
    descricao:
      "Estudo social, atendimentos, visitas, encaminhamentos, benefícios e alta.",
    modulos: ["servico_social"],
    niveis: { servico_social: "gerenciar" },
  },
  {
    value: "coordenador_ss",
    label: "Coordenador de Serviço Social",
    grupo: "ativo",
    descricao:
      "Coordena a equipe de Serviço Social, indicadores, rede e relatórios.",
    modulos: ["servico_social"],
    niveis: { servico_social: "gerenciar" },
  },
  {
    value: "regulador",
    label: "Regulador (NIR)",
    grupo: "ativo",
    descricao:
      "Opera o Núcleo Interno de Regulação: leitos, fila, transferências, altas e regulação externa.",
    modulos: ["nir"],
    niveis: { nir: "gerenciar" },
  },
  {
    value: "coordenador_nir",
    label: "Coordenador do NIR",
    grupo: "ativo",
    descricao:
      "Coordena o NIR, acompanha indicadores, ocupação, fila e bloqueios de leito.",
    modulos: ["nir"],
    niveis: { nir: "gerenciar" },
  },
  {
    value: "farmaceutico",
    label: "Farmacêutico",
    grupo: "ativo",
    descricao:
      "Dispensa, define ciclos 8/15/personalizado, gerencia estoque e relatórios. Não prescreve.",
    modulos: ["estoque_farmacia", "farmacia_satelite", "pacientes_medicao", "etiquetadora"],
    niveis: {
      estoque_farmacia: "gerenciar",
      farmacia_satelite: "gerenciar",
      pacientes_medicao: "gerenciar",
      etiquetadora: "gerenciar",
    },
  },
  {
    value: "auxiliar_farmacia",
    label: "Auxiliar de Farmácia",
    grupo: "ativo",
    descricao:
      "Separa, confere e dispensa sob supervisão. Não prescreve e não gerencia o módulo.",
    modulos: ["estoque_farmacia", "farmacia_satelite", "pacientes_medicao", "etiquetadora"],
    niveis: {
      estoque_farmacia: "operar",
      farmacia_satelite: "operar",
      pacientes_medicao: "operar",
      etiquetadora: "operar",
    },
  },
  {
    value: "medico",
    label: "Médico",
    grupo: "ativo",
    descricao:
      "Prescreve, altera, suspende e mantém o prontuário. Não acessa estoque.",
    modulos: ["medico"],
    niveis: { medico: "operar" },
  },
  {
    value: "responsavel_tecnico",
    label: "Responsável Técnico (RT)",
    grupo: "ativo",
    descricao:
      "Auditoria, Portaria 344, compras, estoque, cadastros e empréstimos.",
    modulos: ["responsavel_tecnico"],
    niveis: { responsavel_tecnico: "gerenciar" },
  },
  {
    value: "rh",
    label: "RH",
    grupo: "ativo",
    descricao:
      "Cadastra funcionários, perfis, módulos, conselhos e senhas. Não atua na clínica.",
    modulos: ["rh"],
    niveis: { rh: "gerenciar" },
  },
  {
    value: "diretoria",
    label: "Diretoria",
    grupo: "ativo",
    descricao: "Consulta indicadores e relatórios. Acesso somente leitura.",
    modulos: ["diretoria"],
    niveis: { diretoria: "ver" },
  },
  {
    value: "enfermeiro",
    label: "Enfermeiro",
    grupo: "ativo",
    descricao:
      "Checagem, sinais vitais, balanço, cuidados, anotações, plantão e supervisão da equipe.",
    modulos: ["enfermagem"],
    niveis: { enfermagem: "gerenciar" },
  },
  {
    value: "tecnico_enfermagem",
    label: "Técnico de Enfermagem",
    grupo: "ativo",
    descricao:
      "Checagem beira-leito, sinais vitais, balanço, cuidados e anotações.",
    modulos: ["enfermagem"],
    niveis: { enfermagem: "operar" },
  },
  {
    value: "recepcionista",
    label: "Recepcionista",
    grupo: "ativo",
    descricao:
      "Admissão, alta, leitos, cadastro de pacientes e controle de visitas.",
    modulos: ["recepcao"],
    niveis: { recepcao: "operar" },
  },
  {
    value: "operador_etiquetadora",
    label: "Operador de Etiquetadora",
    grupo: "ativo",
    descricao:
      "Gera os códigos unitizados e envia as etiquetas ao tracker HL7.",
    modulos: ["etiquetadora"],
    niveis: { etiquetadora: "operar" },
  },
];

const MODULOS = [
  { id: "estoque_farmacia", label: "Farmácia Central", disponivel: true },
  { id: "farmacia_satelite", label: "Farmácia Satélite", disponivel: true },
  {
    id: "pacientes_medicao",
    label: "Pacientes / Medicação (Satélite)",
    disponivel: true,
  },
  { id: "responsavel_tecnico", label: "Responsável Técnico (RT)", disponivel: true },
  { id: "medico", label: "Médico", disponivel: true },
  { id: "rh", label: "RH", disponivel: true },
  { id: "diretoria", label: "Diretoria", disponivel: true },
  { id: "enfermagem", label: "Enfermagem", disponivel: true },
  { id: "recepcao", label: "Recepção", disponivel: true },
  {
    id: "terapia_ocupacional",
    label: "Terapia Ocupacional",
    disponivel: true,
  },
  {
    id: "servico_social",
    label: "Serviço Social",
    disponivel: true,
  },
  {
    id: "nir",
    label: "NIR — Núcleo Interno de Regulação",
    disponivel: true,
  },
  { id: "etiquetadora", label: "Etiquetadora", disponivel: true },
  { id: "carrinho_parada", label: "Carrinho de Parada", disponivel: false },
];

const MODULOS_ATIVOS = MODULOS.filter((modulo) => modulo.disponivel);
const MODULOS_EM_BREVE = MODULOS.filter((modulo) => !modulo.disponivel);

const TURNOS = ["Diurno", "Manhã", "Tarde", "Noite", "Integral"];

const NIVEIS = [
  { value: "ver", label: "Somente ver" },
  { value: "operar", label: "Operar" },
  { value: "gerenciar", label: "Gerenciar" },
];

const PERFIL_PADRAO = "farmaceutico";

function perfilInfo(valor) {
  return PERFIS.find((perfil) => perfil.value === valor) || PERFIS[0];
}

function normalizarPerfil(valor) {
  const raw = String(valor || "").trim().toLowerCase();
  if (raw === "admin") return "administrador";
  if (PERFIS.some((perfil) => perfil.value === raw)) return raw;
  if (raw.includes("auxiliar")) return "auxiliar_farmacia";
  if (raw.includes("farmac") && raw.includes("tec")) return "auxiliar_farmacia";
  if (raw.includes("farmac")) return "farmaceutico";
  if (raw.includes("enfermeir")) return "enfermeiro";
  if (raw.includes("terapeuta") || raw.includes("terapia") || raw === "to") {
    return "terapeuta_ocupacional";
  }
  if (
    raw.includes("assistente social") ||
    raw.includes("assistente_social") ||
    raw.includes("servico social") ||
    raw.includes("serviço social") ||
    raw.includes("servico_social") ||
    raw === "ss"
  ) {
    return "assistente_social";
  }
  if (raw.includes("coordenador_ss") || raw.includes("coordenador ss")) {
    return "coordenador_ss";
  }
  if (
    raw.includes("coordenador_nir") ||
    raw.includes("coordenador nir") ||
    raw.includes("coordenador do nir")
  ) {
    return "coordenador_nir";
  }
  if (raw.includes("regulador") || raw === "nir") return "regulador";
  if (raw.includes("tec")) return "tecnico_enfermagem";
  if (raw.includes("etiquet")) return "operador_etiquetadora";
  if (raw.includes("medic")) return "medico";
  if (raw.includes("recepc")) return "recepcionista";
  if (raw.includes("diret")) return "diretoria";
  if (raw.includes("rh")) return "rh";
  return "farmaceutico";
}

function nivelPadrao(perfil, moduloId) {
  const info = perfilInfo(perfil);
  const nivel =
    typeof info.niveis === "object" ? info.niveis?.[moduloId] : info.niveis;
  return nivel || "operar";
}

function niveisPermitidos(perfil) {
  if (perfil === "diretoria") return ["ver"];
  if (perfil === "auxiliar_farmacia") return ["ver", "operar"];
  if (perfil === "medico") return ["operar"];
  return ["ver", "operar", "gerenciar"];
}

function normalizarNivel(perfil, nivel) {
  const permitidos = niveisPermitidos(perfil);
  if (permitidos.includes(nivel)) return nivel;
  if (nivel === "gerenciar" && permitidos.includes("operar")) return "operar";
  return permitidos[0];
}

function modulosPadrao(perfil) {
  return [...(perfilInfo(perfil).modulos || [])];
}

function permissoesPadrao(perfil, modulos = modulosPadrao(perfil)) {
  const mapa = {};
  modulos.forEach((moduloId) => {
    mapa[moduloId] = normalizarNivel(perfil, nivelPadrao(perfil, moduloId));
  });
  return mapa;
}

const FORM_INICIAL = {
  nome: "",
  login: "",
  senha: "",
  perfil: PERFIL_PADRAO,
  crf: "",
  coren: "",
  crefito: "",
  cress: "",
  crm: "",
  conselhoUf: "",
  setor: "",
  turno: "Diurno",
  matricula: "",
  matriculaEmpresa: "",
  tipoVinculo: "CLT",
  dataAdmissao: hojeISO(),
  statusFuncionario: "Ativo",
  cargaHoraria: "44h",
  gestorId: "",
  coordenadorId: "",
  observacoesRh: "",
  modulos: modulosPadrao(PERFIL_PADRAO),
  permissoes: permissoesPadrao(PERFIL_PADRAO),
};

function parsePermissoes(valor) {
  if (!valor) return {};
  if (typeof valor === "object") return valor;
  try {
    const parsed = JSON.parse(valor);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function parseModulos(valor) {
  if (!valor) return [];
  if (Array.isArray(valor)) return valor;
  try {
    const parsed = JSON.parse(valor);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // formato antigo separado por vírgula
  }
  return String(valor)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function rotuloPerfil(perfil) {
  return PERFIS.find((p) => p.value === perfil)?.label || perfil || "Não informado";
}

function conselhoDoUsuario(usuario) {
  if (usuario.crf) return `CRF ${usuario.crf}`;
  if (usuario.coren) return `COREN ${usuario.coren}`;
  if (usuario.crefito) return `CREFITO ${usuario.crefito}`;
  if (usuario.cress) return `CRESS ${usuario.cress}`;
  if (usuario.crm) return `CRM ${usuario.crm}`;
  return "—";
}

const CONSELHOS = {
  medico: { label: "CRM", campo: "crm" },
  farmaceutico: { label: "CRF", campo: "crf" },
  responsavel_tecnico: { label: "CRF", campo: "crf" },
  enfermeiro: { label: "COREN", campo: "coren" },
  tecnico_enfermagem: { label: "COREN", campo: "coren" },
  terapeuta_ocupacional: { label: "CREFITO", campo: "crefito" },
  coordenador_to: { label: "CREFITO", campo: "crefito" },
  assistente_social: { label: "CRESS", campo: "cress" },
  coordenador_ss: { label: "CRESS", campo: "cress" },
};

function conselhoDoPerfil(perfil) {
  return CONSELHOS[perfil] || null;
}

function precisaConselho(perfil) {
  return Boolean(CONSELHOS[perfil]);
}

export default function RH() {
  const queryClient = useQueryClient();
  const { edition } = useEdition();

  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [usuarioParaDesativar, setUsuarioParaDesativar] = useState(null);
  const [form, setForm] = useState(FORM_INICIAL);
  const [activeTab, setActiveTab] = useState("funcionarios");

  const currentUser = useMemo(() => {
    try {
      const raw =
        sessionStorage.getItem("zorion_active_user") ||
        localStorage.getItem("pharma_user");
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }, []);

  const perfilLogado = normalizarPerfil(currentUser.perfil || currentUser.cargo);
  const podeGerenciarFuncionarios = ["administrador", "rh", "gestor"].includes(
    perfilLogado
  );
  const podeGerenciarEscalas = [
    "administrador",
    "rh",
    "gestor",
    "coordenador",
  ].includes(perfilLogado);

  const { data: usuarios = [], isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["usuarios"],
    queryFn: () => db.entities.Usuario.list(),
  });

  const { data: alas = [] } = useQuery({
    queryKey: ["alas"],
    queryFn: () => db.entities.Ala.list(),
  });

  const setores = useMemo(() => {
    const nomes = alas
      .filter((ala) => !ala.deleted_at && ala.nome)
      .map((ala) => String(ala.nome).trim())
      .filter(Boolean);
    return Array.from(new Set(nomes)).sort((a, b) => a.localeCompare(b));
  }, [alas]);

  const gestoresDisponiveis = useMemo(
    () =>
      usuarios.filter((usuario) => {
        const perfil = normalizarPerfil(usuario.perfil);
        return (
          ["gestor", "administrador"].includes(perfil) &&
          String(usuario.status_funcionario || "Ativo") !== "Desligado"
        );
      }),
    [usuarios]
  );

  const coordenadoresDisponiveis = useMemo(
    () =>
      usuarios.filter((usuario) => {
        const perfil = normalizarPerfil(usuario.perfil);
        return (
          ["coordenador", "gestor"].includes(perfil) &&
          String(usuario.status_funcionario || "Ativo") !== "Desligado"
        );
      }),
    [usuarios]
  );

  const stats = useMemo(() => {
    const total = usuarios.length;
    const farmaceuticos = usuarios.filter(
      (u) => String(u.perfil || "").toLowerCase() === "farmaceutico"
    ).length;
    const enfermagem = usuarios.filter((u) => {
      const perfil = String(u.perfil || "").toLowerCase();
      return perfil.includes("enfermeir") || perfil.includes("tecnico");
    }).length;
    const comConselho = usuarios.filter((u) => u.crf || u.coren || u.crm).length;

    return { total, farmaceuticos, enfermagem, comConselho };
  }, [usuarios]);

  const filtrados = useMemo(() => {
    const termo = normalizeSearch(search);
    if (!termo) return usuarios;
    const termos = termo.split(/\s+/).filter(Boolean);

    return usuarios.filter((usuario) => {
      const texto = normalizeSearch(
        `${usuario.nome || ""} ${usuario.login || ""} ${usuario.perfil || ""} ${usuario.setor || ""} ${usuario.turno || ""} ${usuario.matricula || ""} ${usuario.matricula_empresa || ""} ${usuario.equipe || ""} ${usuario.crf || ""} ${usuario.coren || ""} ${usuario.crefito || ""} ${usuario.cress || ""} ${usuario.crm || ""}`
      );
      return termos.every((t) => texto.includes(t));
    });
  }, [usuarios, search]);

  const abrirNovo = () => {
    setEditingId(null);
    setForm({ ...FORM_INICIAL, dataAdmissao: hojeISO() });
    setDialogOpen(true);
  };

  const abrirEdicao = (usuario) => {
    const perfil = normalizarPerfil(usuario.perfil);
    const info = perfilInfo(perfil);
    const permitidos = info.modulos || [];
    const modulosUsuario = parseModulos(usuario.modulos);
    const modulosDefinidos =
      Array.isArray(usuario.modulos) ||
      (usuario.modulos !== null &&
        usuario.modulos !== undefined &&
        String(usuario.modulos).trim() !== "");
    const modulos =
      info.grupo === "adiado"
        ? []
        : modulosDefinidos
        ? modulosUsuario.filter((modulo) => permitidos.includes(modulo))
        : [...permitidos];

    const permissoesUsuario = parsePermissoes(usuario.permissoes);
    const permissoes = {};
    modulos.forEach((modulo) => {
      permissoes[modulo] = normalizarNivel(
        perfil,
        permissoesUsuario[modulo] || nivelPadrao(perfil, modulo)
      );
    });

    setEditingId(usuario.id);
    setForm({
      nome: usuario.nome || "",
      login: usuario.login || "",
      senha: "",
      perfil,
      crf: usuario.crf || "",
      coren: usuario.coren || "",
      crefito: usuario.crefito || "",
      cress: usuario.cress || "",
      crm: usuario.crm || "",
      conselhoUf: usuario.conselho_uf || "",
      setor: usuario.setor || "",
      turno: usuario.turno || "Diurno",
      matricula: usuario.matricula || "",
      matriculaEmpresa: usuario.matricula_empresa || "",
      tipoVinculo: usuario.tipo_vinculo || "CLT",
      dataAdmissao: usuario.data_admissao || hojeISO(),
      statusFuncionario: usuario.status_funcionario || "Ativo",
      cargaHoraria: usuario.carga_horaria || "44h",
      gestorId: usuario.gestor_id || "",
      coordenadorId: usuario.coordenador_id || "",
      observacoesRh: usuario.observacoes_rh || "",
      modulos,
      permissoes,
    });
    setDialogOpen(true);
  };

  const selecionarPerfil = (valor) => {
    const info = perfilInfo(valor);
    const modulos = info.grupo === "adiado" ? [] : [...(info.modulos || [])];
    setForm((prev) => ({
      ...prev,
      perfil: valor,
      modulos,
      permissoes: permissoesPadrao(valor, modulos),
      crf: "",
      coren: "",
      crm: "",
    }));
  };

  const toggleModulo = (id) => {
    const info = perfilInfo(form.perfil);
    if (info.grupo === "adiado") {
      toast.error("Este perfil ainda não possui módulo liberado.");
      return;
    }
    if (!info.modulos.includes(id)) {
      toast.error(
        `O perfil ${info.label} não pode receber o módulo ${
          MODULOS.find((modulo) => modulo.id === id)?.label || id
        }.`
      );
      return;
    }

    setForm((prev) => {
      const atual = prev.modulos || [];
      const ativo = atual.includes(id);
      const permissoes = { ...(prev.permissoes || {}) };

      if (ativo) {
        delete permissoes[id];
      } else if (!permissoes[id]) {
        permissoes[id] = normalizarNivel(prev.perfil, "operar");
      }

      return {
        ...prev,
        modulos: ativo ? atual.filter((item) => item !== id) : [...atual, id],
        permissoes,
      };
    });
  };

  const salvar = async (event) => {
    event.preventDefault();

    const nome = form.nome.trim();
    const login = form.login.trim();

    if (!nome) {
      toast.error("Informe o nome do funcionário.");
      return;
    }
    if (!login) {
      toast.error("Informe o login de acesso.");
      return;
    }
    if (!editingId && !form.senha.trim()) {
      toast.error("Informe a senha provisória.");
      return;
    }

    const infoPerfil = perfilInfo(form.perfil);
    const conselho = conselhoDoPerfil(form.perfil);
    const modulosPermitidos =
      infoPerfil.grupo === "adiado" ? [] : [...(infoPerfil.modulos || [])];
    const modulosFinais =
      infoPerfil.grupo === "adiado"
        ? []
        : form.modulos.filter((modulo) => modulosPermitidos.includes(modulo));

    if (infoPerfil.grupo !== "adiado" && modulosFinais.length === 0) {
      toast.error("Selecione pelo menos um módulo de acesso.");
      return;
    }

    if (modulosFinais.length !== form.modulos.length && infoPerfil.grupo !== "adiado") {
      toast.error(
        `O perfil ${infoPerfil.label} possui módulo incompatível selecionado.`
      );
      return;
    }

    if (conselho && !String(form[conselho.campo] || "").trim()) {
      toast.error(`${conselho.label} é obrigatório para ${infoPerfil.label}.`);
      return;
    }

    const duplicado = usuarios.some(
      (u) =>
        String(u.login || "").trim().toLowerCase() === login.toLowerCase() &&
        String(u.id) !== String(editingId)
    );
    if (duplicado) {
      toast.error("Já existe um funcionário com esse login.");
      return;
    }

    const permissoesFinais = {};
    modulosFinais.forEach((modulo) => {
      permissoesFinais[modulo] = normalizarNivel(
        form.perfil,
        form.permissoes?.[modulo] || nivelPadrao(form.perfil, modulo)
      );
    });

    const payload = {
      nome,
      login,
      perfil: form.perfil,
      cargo: form.perfil,
      crf: conselho?.campo === "crf" ? form.crf.trim() : "",
      coren: conselho?.campo === "coren" ? form.coren.trim() : "",
      crefito: conselho?.campo === "crefito" ? form.crefito.trim() : "",
      cress: conselho?.campo === "cress" ? form.cress.trim() : "",
      crm: conselho?.campo === "crm" ? form.crm.trim() : "",
      conselho_uf: form.conselhoUf.trim(),
      conselho_valido: conselho
        ? Boolean(String(form[conselho.campo] || "").trim())
        : false,
      setor: form.setor.trim(),
      turno: form.turno,
      matricula: form.matricula.trim(),
      matricula_empresa: form.matriculaEmpresa.trim(),
      equipe: equipeDoPerfil(form.perfil),
      tipo_vinculo: form.tipoVinculo,
      data_admissao: form.dataAdmissao,
      status_funcionario: form.statusFuncionario,
      carga_horaria: form.cargaHoraria,
      gestor_id: form.gestorId || null,
      coordenador_id: form.coordenadorId || null,
      observacoes_rh: form.observacoesRh.trim(),
      modulos: JSON.stringify(modulosFinais),
      permissoes: JSON.stringify(permissoesFinais),
    };

    const mensagemSucesso =
      infoPerfil.grupo === "adiado"
        ? "Funcionário cadastrado sem acesso. O módulo deste perfil será liberado depois."
        : editingId
        ? "Funcionário atualizado com sucesso."
        : "Funcionário cadastrado. No primeiro acesso ele criará a senha pessoal.";

    setSaving(true);
    try {
      if (editingId) {
        if (form.senha.trim()) {
          payload.senha = form.senha.trim();
          payload.primeiro_acesso = true;
        }
        await db.entities.Usuario.update(editingId, payload);
        toast.success(mensagemSucesso);
      } else {
        await db.entities.Usuario.create({
          ...payload,
          senha: form.senha.trim(),
          primeiro_acesso: true,
        });
        toast.success(mensagemSucesso);
      }

      await queryClient.invalidateQueries({ queryKey: ["usuarios"] });
      setDialogOpen(false);
    } catch (error) {
      toast.error("Erro ao salvar funcionário: " + (error.message || error));
    } finally {
      setSaving(false);
    }
  };

  const desativar = async () => {
    if (!usuarioParaDesativar) return;
    try {
      await db.entities.Usuario.delete(usuarioParaDesativar.id);
      await queryClient.invalidateQueries({ queryKey: ["usuarios"] });
      toast.success("Funcionário desativado.");
      setUsuarioParaDesativar(null);
    } catch (error) {
      toast.error("Erro ao desativar funcionário: " + (error.message || error));
    }
  };

  const perfilAtual = perfilInfo(form.perfil);
  const conselhoAtual = conselhoDoPerfil(form.perfil);
  const tabAtual = podeGerenciarFuncionarios ? activeTab : "escalas";

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-300">
              <Users className="w-3 h-3" />
              {edition.name}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <span className="p-2 rounded-2xl bg-blue-600 text-white shadow-md shadow-sm">
              <Users className="w-6 h-6" />
            </span>
            {tabAtual === "escalas"
              ? "Escalas e Equipes"
              : "Gestão de Funcionários"}
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-1 max-w-2xl">
            {tabAtual === "escalas"
              ? "Escalas por equipe, plantões, turnos e conflitos. Enfermagem junto com técnicos; farmácia junto com auxiliares."
              : "Cadastro central de funcionários, perfis, conselhos, equipes, gestores, coordenadores e módulos de acesso."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => refetch()}
            disabled={isRefetching}
            className="h-10 text-xs font-bold gap-2"
          >
            <RefreshCw className={cn("w-4 h-4", isRefetching && "animate-spin")} />
            Atualizar
          </Button>
          {podeGerenciarFuncionarios && (
            <Button
              onClick={abrirNovo}
              className="h-10 text-xs font-bold gap-2 bg-blue-600 hover:bg-blue-700 text-white"
            >
              <UserPlus className="w-4 h-4" />
              Novo Funcionário
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {podeGerenciarFuncionarios && (
          <button
            type="button"
            onClick={() => setActiveTab("funcionarios")}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold transition-colors",
              tabAtual === "funcionarios"
                ? "border-blue-600 bg-blue-600 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
            )}
          >
            <Users className="h-4 w-4" />
            Funcionários
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveTab("escalas")}
          className={cn(
            "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold transition-colors",
            tabAtual === "escalas"
              ? "border-blue-600 bg-blue-600 text-white"
              : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
          )}
        >
          <CalendarDays className="h-4 w-4" />
          Escalas
        </button>
      </div>

      <div className={cn("grid grid-cols-2 lg:grid-cols-4 gap-3", tabAtual !== "funcionarios" && "hidden")}>
        <Card className="p-4 rounded-2xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total de Funcionários</p>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{stats.total}</p>
          <p className="text-[10px] text-slate-500 mt-1">Cadastros ativos no sistema</p>
        </Card>
        <Card className="p-4 rounded-2xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Farmacêuticos</p>
          <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1">{stats.farmaceuticos}</p>
          <p className="text-[10px] text-slate-500 mt-1">Perfil farmacêutico</p>
        </Card>
        <Card className="p-4 rounded-2xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Enfermagem</p>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{stats.enfermagem}</p>
          <p className="text-[10px] text-slate-500 mt-1">Enfermeiros e técnicos</p>
        </Card>
        <Card className="p-4 rounded-2xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Com Conselho</p>
          <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{stats.comConselho}</p>
          <p className="text-[10px] text-slate-500 mt-1">CRF, COREN ou CRM informado</p>
        </Card>
      </div>

      <Card
        className={cn(
          "p-4 rounded-2xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs",
          tabAtual !== "funcionarios" && "hidden"
        )}
      >
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, login, perfil, setor, turno ou conselho..."
            className="h-10 pl-9 text-xs"
          />
        </div>
      </Card>

      <Card
        className={cn(
          "rounded-2xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden",
          tabAtual !== "funcionarios" && "hidden"
        )}
      >
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-slate-50 dark:bg-slate-800/60">
              <TableRow>
                <TableHead className="text-[11px] font-bold uppercase tracking-wider">Funcionário</TableHead>
                <TableHead className="text-[11px] font-bold uppercase tracking-wider">Login</TableHead>
                <TableHead className="text-[11px] font-bold uppercase tracking-wider">Perfil</TableHead>
                <TableHead className="text-[11px] font-bold uppercase tracking-wider">Conselho</TableHead>
                <TableHead className="text-[11px] font-bold uppercase tracking-wider">Setor / Turno</TableHead>
                <TableHead className="text-[11px] font-bold uppercase tracking-wider">Módulos</TableHead>
                <TableHead className="text-[11px] font-bold uppercase tracking-wider text-center">Status</TableHead>
                <TableHead className="text-[11px] font-bold uppercase tracking-wider text-center">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-xs text-slate-500">
                    Carregando funcionários...
                  </TableCell>
                </TableRow>
              ) : filtrados.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-12 text-center">
                    <Users className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Nenhum funcionário encontrado</p>
                    <p className="text-xs text-slate-500 mt-1">Cadastre o primeiro funcionário no botão acima.</p>
                  </TableCell>
                </TableRow>
              ) : (
                filtrados.map((usuario) => {
                  const modulos = parseModulos(usuario.modulos);
                  return (
                    <TableRow key={usuario.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-400 flex items-center justify-center text-xs font-black shrink-0">
                            {String(usuario.nome || "?").slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                              {usuario.nome || "Sem nome"}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {usuario.matricula
                                ? `Mat. ${usuario.matricula}${
                                    usuario.matricula_empresa
                                      ? ` · Empresa ${usuario.matricula_empresa}`
                                      : ""
                                  }`
                                : usuario.especialidade || "—"}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-slate-600 dark:text-slate-300">
                        {usuario.login || "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px] bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700">
                          {rotuloPerfil(usuario.perfil)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="text-xs text-slate-600 dark:text-slate-300">
                          {conselhoDoUsuario(usuario)}
                        </div>
                        {precisaConselho(usuario.perfil) && (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 text-[9px] font-bold mt-0.5",
                              usuario.conselho_valido ? "text-emerald-600" : "text-amber-600"
                            )}
                          >
                            <ShieldCheck className="w-3 h-3" />
                            {usuario.conselho_valido ? "Validado" : "Pendente"}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                          <Building2 className="w-3.5 h-3.5 text-slate-400" />
                          <span className="truncate max-w-[150px]">{usuario.setor || "Geral"}</span>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {usuario.turno || "Turno não informado"} ·{" "}
                          {rotuloEquipe(
                            usuario.equipe || equipeDoPerfil(usuario.perfil)
                          )}
                        </p>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1 max-w-[260px]">
                          {modulos.length === 0 ? (
                            <span className="text-[10px] text-slate-400">Nenhum</span>
                          ) : (
                            modulos.slice(0, 3).map((modulo) => (
                              <span
                                key={modulo}
                                className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-900"
                              >
                                {MODULOS.find((m) => m.id === modulo)?.label || modulo}
                              </span>
                            ))
                          )}
                          {modulos.length > 3 && (
                            <span className="text-[9px] font-bold text-slate-500">+{modulos.length - 3}</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          className={cn(
                            "text-[10px]",
                            String(usuario.status_funcionario || "Ativo") ===
                              "Ativo"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                              : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                          )}
                        >
                          {usuario.status_funcionario || "Ativo"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => abrirEdicao(usuario)}
                            className="h-7 w-7 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                            title="Editar funcionário"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setUsuarioParaDesativar(usuario)}
                            className="h-7 w-7 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                            title="Desativar funcionário"
                          >
                            <UserX className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {tabAtual === "escalas" && (
        <EscalasTab
          usuarios={usuarios}
          setores={setores}
          currentUser={currentUser}
          podeGerenciar={podeGerenciarEscalas}
        />
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {editingId ? <Pencil className="w-5 h-5 text-blue-600" /> : <UserPlus className="w-5 h-5 text-blue-600" />}
              {editingId ? "Editar Funcionário" : "Novo Funcionário"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {editingId
                ? "Atualize os dados, o setor, o conselho ou os módulos de acesso."
                : "O funcionário entrará com a senha provisória e será obrigado a criar a senha pessoal no primeiro acesso."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={salvar} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs font-semibold">Nome completo</Label>
                <Input
                  value={form.nome}
                  onChange={(e) => setForm((prev) => ({ ...prev, nome: e.target.value }))}
                  placeholder="Ex: Maria Silva"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Login de acesso</Label>
                <Input
                  value={form.login}
                  onChange={(e) => setForm((prev) => ({ ...prev, login: e.target.value }))}
                  placeholder="Ex: maria.silva"
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">
                  {editingId ? "Senha (exclusivo TI)" : "Senha provisória"}
                </Label>
                {editingId ? (
                  <Input
                    type="text"
                    disabled
                    value="Troca de senha exclusiva da TI"
                    className="h-9 text-xs bg-slate-100 text-slate-500"
                  />
                ) : (
                  <Input
                    type="password"
                    value={form.senha}
                    onChange={(e) => setForm((prev) => ({ ...prev, senha: e.target.value }))}
                    placeholder="Senha inicial"
                    className="h-9 text-xs"
                  />
                )}
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Perfil</Label>
                <Select value={form.perfil} onValueChange={selecionarPerfil}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectLabel>Perfis ativos</SelectLabel>
                      {PERFIS.filter(
                        (perfil) =>
                          perfil.grupo === "ativo" &&
                          perfil.value !== "administrador"
                      ).map((perfil) => (
                        <SelectItem key={perfil.value} value={perfil.value}>
                          {perfil.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                    {PERFIS.some((perfil) => perfil.grupo === "adiado") && (
                      <>
                        <SelectSeparator />
                        <SelectGroup>
                          <SelectLabel>Em breve — cadastro sem acesso</SelectLabel>
                          {PERFIS.filter((perfil) => perfil.grupo === "adiado").map(
                            (perfil) => (
                              <SelectItem key={perfil.value} value={perfil.value}>
                                {perfil.label}
                              </SelectItem>
                            )
                          )}
                        </SelectGroup>
                      </>
                    )}
                  </SelectContent>
                </Select>
              </div>

              {conselhoAtual ? (
                <>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      {conselhoAtual.label}
                    </Label>
                    <Input
                      value={form[conselhoAtual.campo] || ""}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          [conselhoAtual.campo]: e.target.value,
                        }))
                      }
                      placeholder="Número do conselho"
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">UF do conselho</Label>
                    <Input
                      value={form.conselhoUf}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          conselhoUf: e.target.value.toUpperCase(),
                        }))
                      }
                      placeholder="Ex: SP"
                      maxLength={2}
                      className="h-9 text-xs font-mono uppercase"
                    />
                  </div>
                </>
              ) : (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Conselho</Label>
                  <div className="flex h-9 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
                    Não se aplica a este perfil
                  </div>
                </div>
              )}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Setor / Ala</Label>
                <Select
                  value={form.setor || "geral"}
                  onValueChange={(value) => setForm((prev) => ({ ...prev, setor: value === "geral" ? "" : value }))}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Selecione o setor" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="geral">Geral</SelectItem>
                    {setores.map((setor) => (
                      <SelectItem key={setor} value={setor}>
                        {setor}
                      </SelectItem>
                    ))}
                    {form.setor && !setores.includes(form.setor) && (
                      <SelectItem value={form.setor}>{form.setor}</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Turno</Label>
                <Select
                  value={form.turno}
                  onValueChange={(value) => setForm((prev) => ({ ...prev, turno: value }))}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TURNOS.map((turno) => (
                      <SelectItem key={turno} value={turno}>
                        {turno}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Dados do funcionário
                </p>
                <Badge variant="outline" className="text-[10px]">
                  Equipe: {rotuloEquipe(equipeDoPerfil(form.perfil))}
                </Badge>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Matrícula</Label>
                  <Input
                    value={form.matricula}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, matricula: e.target.value }))
                    }
                    placeholder="Ex: 2026-001"
                    className="h-9 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Matrícula da empresa</Label>
                  <Input
                    value={form.matriculaEmpresa}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        matriculaEmpresa: e.target.value,
                      }))
                    }
                    placeholder="Ex: EMP-001"
                    className="h-9 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Vínculo</Label>
                  <Select
                    value={form.tipoVinculo}
                    onValueChange={(value) =>
                      setForm((prev) => ({ ...prev, tipoVinculo: value }))
                    }
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TIPOS_VINCULO.map((vinculo) => (
                        <SelectItem key={vinculo} value={vinculo}>
                          {vinculo}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Admissão</Label>
                  <Input
                    type="date"
                    value={form.dataAdmissao}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, dataAdmissao: e.target.value }))
                    }
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Carga horária</Label>
                  <Select
                    value={form.cargaHoraria}
                    onValueChange={(value) =>
                      setForm((prev) => ({ ...prev, cargaHoraria: value }))
                    }
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CARGAS_HORARIAS.map((carga) => (
                        <SelectItem key={carga} value={carga}>
                          {carga}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Situação</Label>
                  <Select
                    value={form.statusFuncionario}
                    onValueChange={(value) =>
                      setForm((prev) => ({ ...prev, statusFuncionario: value }))
                    }
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUS_FUNCIONARIO.map((status) => (
                        <SelectItem key={status} value={status}>
                          {status}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Gestor</Label>
                  <Select
                    value={form.gestorId || "nenhum"}
                    onValueChange={(value) =>
                      setForm((prev) => ({
                        ...prev,
                        gestorId: value === "nenhum" ? "" : value,
                      }))
                    }
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="nenhum">Sem gestor</SelectItem>
                      {gestoresDisponiveis.map((gestor) => (
                        <SelectItem key={gestor.id} value={gestor.id}>
                          {gestor.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Coordenador</Label>
                  <Select
                    value={form.coordenadorId || "nenhum"}
                    onValueChange={(value) =>
                      setForm((prev) => ({
                        ...prev,
                        coordenadorId: value === "nenhum" ? "" : value,
                      }))
                    }
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="nenhum">Sem coordenador</SelectItem>
                      {coordenadoresDisponiveis.map((coordenador) => (
                        <SelectItem key={coordenador.id} value={coordenador.id}>
                          {coordenador.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                  <Label className="text-xs font-semibold">Observações do RH</Label>
                  <Textarea
                    value={form.observacoesRh}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        observacoesRh: e.target.value,
                      }))
                    }
                    placeholder="Férias, restrições, observações de contratação, etc."
                    rows={2}
                    className="text-xs"
                  />
                </div>
              </div>
            </div>

            <div
              className={cn(
                "rounded-xl border p-3.5",
                perfilAtual.grupo === "adiado"
                  ? "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30"
                  : "border-blue-200 bg-blue-50 dark:border-blue-900 dark:bg-blue-950"
              )}
            >
              <div className="flex items-start gap-2.5">
                {perfilAtual.grupo === "adiado" ? (
                  <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {perfilAtual.label}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    {perfilAtual.descricao}
                  </p>
                  {perfilAtual.grupo === "adiado" ? (
                    <p className="mt-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      Sem módulo liberado por enquanto. O cadastro fica pronto, mas o
                      funcionário não acessa o sistema até o módulo ser criado.
                    </p>
                  ) : (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {perfilAtual.modulos.map((moduloId) => (
                        <Badge
                          key={moduloId}
                          variant="outline"
                          className="border-blue-200 bg-white text-[10px] font-semibold text-blue-700 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-300"
                        >
                          {MODULOS.find((modulo) => modulo.id === moduloId)?.label ||
                            moduloId}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-semibold">Módulos de acesso</Label>
              {perfilAtual.grupo === "adiado" ? (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
                  <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Nenhum módulo disponível. Este perfil será liberado quando o
                    módulo correspondente existir.
                  </span>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {MODULOS_ATIVOS.map((modulo) => {
                      const ativo = form.modulos.includes(modulo.id);
                      const permitido = perfilAtual.modulos.includes(modulo.id);
                      return (
                        <button
                          type="button"
                          key={modulo.id}
                          disabled={!permitido}
                          onClick={() => toggleModulo(modulo.id)}
                          title={
                            permitido
                              ? undefined
                              : `Não permitido para ${perfilAtual.label}`
                          }
                          className={cn(
                            "flex items-center gap-2 px-3 py-2 rounded-lg border text-left text-xs font-semibold transition-colors",
                            ativo
                              ? "bg-blue-50 dark:bg-blue-950 border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-200"
                              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300",
                            !permitido &&
                              "cursor-not-allowed border-dashed opacity-45 bg-slate-50 dark:bg-slate-900"
                          )}
                        >
                          <span
                            className={cn(
                              "w-4 h-4 rounded border flex items-center justify-center shrink-0",
                              ativo
                                ? "bg-blue-600 border-blue-600 text-white"
                                : "border-slate-300 dark:border-slate-600"
                            )}
                          >
                            {ativo ? (
                              <Check className="w-3 h-3" />
                            ) : !permitido ? (
                              <Lock className="w-2.5 h-2.5 text-slate-400" />
                            ) : null}
                          </span>
                          {modulo.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Módulos em breve — sem acesso
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {MODULOS_EM_BREVE.map((modulo) => (
                        <span
                          key={modulo.id}
                          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
                        >
                          <Lock className="w-2.5 h-2.5" />
                          {modulo.label}
                        </span>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {form.modulos.length > 0 && (
              <div className="space-y-2">
                <Label className="text-xs font-semibold">Permissões por módulo</Label>
                <p className="text-[10px] text-slate-500 -mt-1">
                  Ver = somente leitura • Operar = rotina do setor • Gerenciar = inclui
                  exclusões e configurações. O nível fica registrado no cadastro.
                </p>
                <div className="space-y-1.5">
                  {form.modulos.map((moduloId) => {
                    const modulo = MODULOS.find((item) => item.id === moduloId);
                    const nivelAtual = normalizarNivel(
                      form.perfil,
                      form.permissoes?.[moduloId] ||
                        nivelPadrao(form.perfil, moduloId)
                    );
                    return (
                      <div
                        key={moduloId}
                        className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 px-3 py-2"
                      >
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {modulo?.label || moduloId}
                        </span>
                        <Select
                          value={nivelAtual}
                          onValueChange={(value) =>
                            setForm((prev) => ({
                              ...prev,
                              permissoes: {
                                ...(prev.permissoes || {}),
                                [moduloId]: normalizarNivel(prev.perfil, value),
                              },
                            }))
                          }
                        >
                          <SelectTrigger className="h-8 w-[160px] text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {NIVEIS.filter((nivel) =>
                              niveisPermitidos(form.perfil).includes(nivel.value)
                            ).map((nivel) => (
                              <SelectItem key={nivel.value} value={nivel.value}>
                                {nivel.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving} className="bg-blue-600 hover:bg-blue-700 text-white font-bold">
                {saving ? "Salvando..." : editingId ? "Salvar Alterações" : "Cadastrar Funcionário"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!usuarioParaDesativar} onOpenChange={() => setUsuarioParaDesativar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-rose-700">
              <UserX className="w-5 h-5" />
              Desativar Funcionário
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-slate-600">
              Tem certeza que deseja desativar <strong>{usuarioParaDesativar?.nome}</strong>?
              Ele deixará de aparecer na lista e não conseguirá acessar o sistema.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={desativar}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold"
            >
              Sim, desativar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
