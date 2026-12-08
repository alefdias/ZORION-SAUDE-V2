/**
 * WelcomeScreen.jsx — ZORION SAÚDE v2
 * Tela de boas-vindas e autenticação dedicada por edição.
 * Mantém 100% da lógica de permissões, primeiro acesso e isolamento de módulos.
 */

import { useState, useEffect, useMemo } from "react";
import { Toaster, toast } from "sonner";
import {
  Boxes,
  Package,
  Activity,
  ShieldCheck,
  TrendingUp,
  Users,
  Eye,
  EyeOff,
  Lock,
  User,
  ArrowRight,
  KeyRound,
  CheckCircle2,
  Syringe,
  Pill,
  Stethoscope,
  Building2,
  HeartPulse,
  HeartHandshake,
  BedDouble,
  Printer,
} from "lucide-react";
import { ZorionLogo } from "@/components/ZorionLogo";
import { addLog } from "./logger";
import { ServerConnectionBadge } from "@/components/ServerConnectionBadge";
import { cn } from "@/lib/utils";
import { db, ensureBootstrapAdmin, autenticarUsuario } from "@/api/db";
import { useEdition } from "@/lib/EditionContext";
import {
  ALL_THEME_CLASSES,
  THEMES_LIST,
  getEditionBranding,
  updateFaviconForTheme,
} from "@/components/layout/navigationConfig";

const MODULES = [
  {
    key: "estoque_farmacia",
    label: "Farmácia Central",
    sub: "Medicamentos, estoque, movimentações e consulta de validades",
    highlights: [
      "Controle de estoque central e lotes",
      "Atendimento de pedidos das satélites",
      "Consulta rápida de vencimentos em tempo real",
    ],
    Icon: Boxes,
  },
  {
    key: "farmacia_satelite",
    label: "Farmácia Satélite",
    sub: "Dispensação, pacientes e Portaria 344",
    highlights: [
      "Prescrições fixas e aprazamento 24h",
      "Livro de registro especial (Portaria 344/98)",
      "Mapa de dispensação e passagem de plantão",
    ],
    Icon: Package,
  },
  {
    key: "carrinho_parada",
    label: "Carrinho de Parada",
    sub: "Checagem, lacres e emergência PCR",
    highlights: [
      "Conferência de enfermagem e farmácia",
      "Controle de lacres e reposição imediata",
      "Rastreabilidade completa de uso",
    ],
    Icon: Activity,
  },
  {
    key: "responsavel_tecnico",
    label: "Responsável Técnico",
    sub: "Auditoria, Portaria 344, compras e vencimentos",
    highlights: [
      "Trilha completa de auditoria, Portaria 344 e balanços",
      "Controle de Vencimentos & Perdas com descarte oficial",
      "Planejamento de Compras (MMC), cadastros e configurações",
    ],
    Icon: ShieldCheck,
  },
  {
    key: "diretoria",
    label: "Diretoria",
    sub: "Indicadores executivos (somente leitura)",
    highlights: [
      "Visão consolidada de consumo por ala",
      "Indicadores de estoque, perdas e validade",
      "Exportação em CSV e impressão executiva",
    ],
    Icon: TrendingUp,
  },
  {
    key: "rh",
    label: "Recursos Humanos",
    sub: "Funcionários, conselhos e permissões",
    highlights: [
      "Gestão de colaboradores e turnos",
      "Controle de CRF, COREN e CRM",
      "Matriz de acesso por módulo e perfil",
    ],
    Icon: Users,
  },
  {
    key: "medico",
    label: "Médico",
    sub: "Prescrição, prontuário e acompanhamento clínico",
    highlights: [
      "Prescrição médica com horários e doses",
      "Prontuário, evolução e exames",
      "Cobertura e dispensação em tempo real",
    ],
    Icon: Stethoscope,
  },
  {
    key: "recepcao",
    label: "Recepção",
    sub: "Admissão, alta, leitos, pacientes e visitas",
    highlights: [
      "Cadastro e admissão de pacientes",
      "Mapa de leitos por ala",
      "Alta, transferência e controle de visitas",
    ],
    Icon: Building2,
  },
  {
    key: "enfermagem",
    label: "Enfermagem",
    sub: "Checagem, sinais vitais, balanço, cuidados e plantão",
    highlights: [
      "Checagem de medicações à beira-leito",
      "Sinais vitais e balanço hídrico",
      "Cuidados, anotações e passagem de plantão",
    ],
    Icon: Activity,
  },
  {
    key: "terapia_ocupacional",
    label: "Terapia Ocupacional",
    sub: "Funcionalidade, autonomia e reinserção",
    highlights: [
      "Avaliação ocupacional e funcional",
      "Plano terapêutico, metas e atendimentos",
      "Grupos, visitas, adaptações e alta",
    ],
    Icon: HeartPulse,
  },
  {
    key: "servico_social",
    label: "Serviço Social",
    sub: "Direitos, rede de apoio e proteção social",
    highlights: [
      "Estudo social e parecer técnico",
      "Atendimentos, visitas e encaminhamentos",
      "Benefícios, direitos e preparação de alta",
    ],
    Icon: HeartHandshake,
  },
  {
    key: "nir",
    label: "NIR",
    sub: "Núcleo Interno de Regulação — leitos, fila, transferências e altas",
    highlights: [
      "Mapa de leitos com ocupação e bloqueios",
      "Regulação de internações, fila e transferências",
      "Altas com liberação de leito e indicadores",
    ],
    Icon: BedDouble,
  },
  {
    key: "sentinela",
    label: "Sentinela",
    sub: "Painel TV e alertas sonoros de segurança e risco assistencial do paciente",
    highlights: [
      "Carrossel automático com foto e identificação do paciente",
      "Alertas Vermelho e Laranja com aviso sonoro e narração por voz",
      "Filtro por ala e confirmação de leitura pela enfermagem",
    ],
    Icon: ShieldCheck,
  },
  {
    key: "etiquetadora",
    label: "Etiquetadora",
    sub: "Codificação unitizada e envio das etiquetas ao tracker HL7",
    highlights: [
      "Medicamentos com estoque na farmácia e código-base",
      "Códigos unitizados sequenciais (base + 001, 002…)",
      "Envio HL7 ao tracker na porta TCP 21000",
    ],
    Icon: Printer,
  },
  {
    key: "ti",
    label: "TI & Suporte",
    sub: "Central de chamados, manutenção, auditoria e infraestrutura",
    highlights: [
      "Fila de chamados de todos os módulos com SLA",
      "Diagnóstico do sistema, banco de dados e impressoras",
      "Auditoria, logs, usuários e configurações globais",
    ],
    Icon: ShieldCheck,
  },
  {
    key: "separacao",
    label: "Separação",
    sub: "Separação individual de medicamentos por paciente e horários com bipagem",
    highlights: [
      "Grade por horários (08h, 14h, 22h, 06h) direto da prescrição vigente",
      "Bipagem unitária com validação de código individual (ex.: 3361-0001)",
      "Controle de alterações (inclusões/retiradas) e impressão diária térmica",
    ],
    Icon: ShieldCheck,
  },
];

const ALL_MODULES_FALLBACK = [
  "estoque_farmacia",
  "pacientes_medicao",
  "farmacia_satelite",
  "responsavel_tecnico",
  "carrinho_parada",
  "carrinho_enfermagem",
  "carrinho_farmacia",
  "recepcao",
  "enfermagem",
  "terapia_ocupacional",
  "servico_social",
  "nir",
  "sentinela",
  "etiquetadora",
  "ti",
  "separacao",
];

function mapDbUsers(data) {
  return data.map((u) => {
    let userModules = [];
    if (u.modulos) {
      try {
        userModules =
          typeof u.modulos === "string" && u.modulos.startsWith("[")
            ? JSON.parse(u.modulos)
            : typeof u.modulos === "string"
            ? u.modulos.split(",").map((item) => item.trim()).filter(Boolean)
            : u.modulos;
      } catch {
        userModules = [];
      }
    }

    const modulosBrutos = u.modulos;
    const modulosDefinidos =
      Array.isArray(modulosBrutos) ||
      (modulosBrutos !== null &&
        modulosBrutos !== undefined &&
        String(modulosBrutos).trim() !== "");

    // "[]" significa acesso explicitamente bloqueado (perfis adiados).
    if ((!userModules || userModules.length === 0) && !modulosDefinidos) {
      const role = (u.perfil || u.cargo || "").toLowerCase();
      userModules =
        role === "administrador" || role === "admin"
          ? ALL_MODULES_FALLBACK
          : role === "farmaceutico"
          ? ["estoque_farmacia", "farmacia_satelite", "pacientes_medicao", "etiquetadora"]
          : role === "auxiliar_farmacia" || role.includes("auxiliar")
          ? ["estoque_farmacia", "farmacia_satelite", "pacientes_medicao", "etiquetadora"]
          : role === "medico"
          ? ["medico"]
          : role === "responsavel_tecnico" || role === "rt"
          ? ["responsavel_tecnico"]
          : role === "diretoria"
          ? ["diretoria"]
          : role === "rh"
          ? ["rh"]
          : role === "gestor" || role === "coordenador"
          ? ["rh"]
          : role === "recepcionista"
          ? ["recepcao"]
          : role === "enfermeiro" || role === "tecnico_enfermagem" || role === "tecnico"
          ? ["enfermagem"]
          : role.includes("tecnico_farmacia") || role.includes("técnico_farmácia")
          ? ["estoque_farmacia", "farmacia_satelite", "pacientes_medicao", "etiquetadora"]
          : role.includes("terapeuta") ||
            role.includes("terapia_ocupacional") ||
            role.includes("coordenador_to") ||
            role === "to"
          ? ["terapia_ocupacional"]
          : role.includes("assistente_social") ||
            role.includes("assistente social") ||
            role.includes("servico_social") ||
            role.includes("serviço social") ||
            role.includes("coordenador_ss") ||
            role === "ss"
          ? ["servico_social"]
          : role.includes("etiquetadora") ||
            role.includes("etiquetador") ||
            role === "operador_etiquetadora"
          ? ["etiquetadora"]
          : role.includes("regulador") ||
            role.includes("coordenador_nir") ||
            role.includes("coordenador nir") ||
            role === "nir"
          ? ["nir"]
          : [];
    }

    return {
      id: u.id,
      nome: u.nome,
      username: u.login,
      cargo: u.perfil || u.cargo,
      matricula: u.matricula,
      matriculaEmpresa: u.matricula_empresa,
      coren: u.coren,
      crf: u.crf,
      crefito: u.crefito,
      cress: u.cress,
      crm: u.crm,
      modules: userModules,
      first_login: u.primeiro_acesso !== false,
    };
  });
}

export function WelcomeScreen({ onEnter }) {
  const { edition } = useEdition();
  const branding = getEditionBranding(edition.id);

  const modulosDaEdicao = useMemo(() => {
    const filtrados = MODULES.filter((mod) => mod.key === edition.moduleKey);
    return filtrados.length > 0 ? filtrados : MODULES;
  }, [edition.moduleKey]);

  const [selectedModule, setSelectedModule] = useState(() => modulosDaEdicao[0]);
  const [exiting, setExiting] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Login State
  const [carrinhoSubMode, setCarrinhoSubMode] = useState(null); // null | 'nursing' | 'pharmacy'
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isFirstLogin, setIsFirstLogin] = useState(false);
  const [loggedInUser, setLoggedInUser] = useState(null);
  const [bootstrapPassword, setBootstrapPassword] = useState(() => {
    try {
      return localStorage.getItem("zorion_bootstrap_admin_password") || "";
    } catch {
      return "";
    }
  });

  // Tema visual selecionável já na tela de login (somente modo claro)
  const [activeTheme, setActiveTheme] = useState(() => {
    const saved = localStorage.getItem("zorion_theme") || "theme-ocean";
    return THEMES_LIST.some((t) => t.id === saved) ? saved : "theme-ocean";
  });

  const handleChangeTheme = (themeId) => {
    const safeTheme = THEMES_LIST.some((t) => t.id === themeId) ? themeId : "theme-ocean";
    document.documentElement.classList.remove(...ALL_THEME_CLASSES);
    document.documentElement.classList.add(safeTheme);
    localStorage.setItem("zorion_theme", safeTheme);
    updateFaviconForTheme(safeTheme);
    setActiveTheme(safeTheme);
    window.dispatchEvent(new CustomEvent("zorion-theme-change", { detail: safeTheme }));
  };

  useEffect(() => {
    handleChangeTheme(activeTheme);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mantém o módulo selecionado alinhado à edição
  useEffect(() => {
    if (!selectedModule || !modulosDaEdicao.some((m) => m.key === selectedModule.key)) {
      setSelectedModule(modulosDaEdicao[0]);
    }
  }, [modulosDaEdicao, selectedModule]);

  // Sincroniza usuários do PostgreSQL (sem trazer senhas para o cliente)
  useEffect(() => {
    const syncUsers = async () => {
      try {
        const data = await db.entities.Usuario.list();
        if (data && data.length > 0) {
          const localUsers = mapDbUsers(data);
          localStorage.setItem("zorion_users", JSON.stringify(localUsers));
        }

        // Primeira instalação: cria o admin com senha aleatória por instalação.
        const senhaProvisoria = await ensureBootstrapAdmin();
        if (senhaProvisoria) setBootstrapPassword(senhaProvisoria);
      } catch (e) {
        console.warn("Falha ao sincronizar usuarios do postgres no WelcomeScreen", e);
      }
    };

    syncUsers();
  }, []);

  // Recebe a senha provisória criada logo após configurar o servidor pela primeira vez.
  useEffect(() => {
    const onBootstrapPassword = (event) => {
      if (event?.detail) setBootstrapPassword(event.detail);
    };
    window.addEventListener("zorion-bootstrap-password", onBootstrapPassword);
    return () =>
      window.removeEventListener("zorion-bootstrap-password", onBootstrapPassword);
  }, []);

  const activeMod = selectedModule || modulosDaEdicao[0];
  const ActiveIcon = activeMod.Icon;

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);

    try {
      const termoLogin = String(username || "").trim();

      let user = null;
      try {
        const autenticado = await autenticarUsuario(termoLogin, password);
        if (autenticado) user = mapDbUsers([autenticado])[0];
      } catch (err) {
        console.warn("Erro ao autenticar no Postgres", err);
        const mensagem = String(err?.message || err || "");
        if (mensagem.includes("lockout:")) {
          toast.error(mensagem.replace(/^.*lockout:\s*/, ""));
        } else {
          toast.error(
            "Não foi possível validar o login. Verifique a conexão com o servidor."
          );
        }
        return;
      }

      if (!user) {
        toast.error("Usuário ou senha incorretos.");
        return;
      }

      const userRoleStr = (user.cargo || "").toLowerCase();
      const isAdminSemModulo =
        userRoleStr === "administrador" || userRoleStr === "admin";

      if (
        (!Array.isArray(user.modules) || user.modules.length === 0) &&
        !isAdminSemModulo
      ) {
        toast.error(
          "Seu perfil ainda não possui módulo liberado. Procure o RH."
        );
        return;
      }
      const isMasterAdmin = isAdminSemModulo;

      if (userRoleStr === "medico" && !isMasterAdmin && edition.id !== "medico") {
        toast.error(
          "Acesso não autorizado: médicos possuem acesso restrito à edição Médico."
        );
        return;
      }

      if (
        (userRoleStr === "auxiliar_farmacia" || userRoleStr.includes("auxiliar")) &&
        !isMasterAdmin
      ) {
        if (
          activeMod.key !== "estoque_farmacia" &&
          activeMod.key !== "farmacia_satelite" &&
          activeMod.key !== "etiquetadora"
        ) {
          toast.error(
            "Acesso não autorizado: Auxiliares de farmácia possuem permissão para o Estoque Central, Farmácia Satélite e Etiquetadora."
          );
          return;
        }
      }

      let hasPermission = false;
      const isNursingRole =
        userRoleStr === "enfermeiro" ||
        userRoleStr === "tecnico_enfermagem" ||
        userRoleStr.includes("tec") ||
        userRoleStr.includes("enf");

      if (isMasterAdmin) {
        hasPermission = true;
      } else if (activeMod.key === "carrinho_parada") {
        if (
          carrinhoSubMode === "nursing" &&
          (isNursingRole ||
            (user.modules &&
              (user.modules.includes("carrinho_enfermagem") ||
                user.modules.includes("enfermagem"))))
        ) {
          hasPermission = true;
        } else if (
          carrinhoSubMode === "pharmacy" &&
          (userRoleStr === "farmaceutico" ||
            (user.modules && user.modules.includes("carrinho_farmacia")))
        ) {
          hasPermission = true;
        } else if (
          !carrinhoSubMode &&
          user.modules &&
          user.modules.includes("carrinho_parada")
        ) {
          hasPermission = true;
        }
      } else if (activeMod.key === "etiquetadora") {
        // A Etiquetadora é uma função da farmácia. Quem já tem acesso ao
        // estoque central (farmacêutico, auxiliar, técnico) também pode
        // etiquetar, mesmo que o cadastro antigo não liste "etiquetadora".
        if (
          user.modules &&
          (user.modules.includes("etiquetadora") ||
            user.modules.includes("estoque_farmacia"))
        ) {
          hasPermission = true;
        }
      } else if (user.modules && user.modules.includes(activeMod.key)) {
        hasPermission = true;
      }

      if (!hasPermission) {
        toast.error(
          `Você não tem permissão para acessar o módulo ${activeMod.label}.`
        );
        return;
      }

      if (user.first_login) {
        setIsFirstLogin(true);
        setLoggedInUser(user);
        return;
      }

      const userWithSelectedMod = {
        ...user,
        selected_module: activeMod.key,
        modulo_ativo: activeMod.key,
      };
      sessionStorage.setItem(
        "zorion_active_user",
        JSON.stringify(userWithSelectedMod)
      );
      sessionStorage.setItem("zorion_selected_module", activeMod.key);
      localStorage.setItem("pharma_user", JSON.stringify(userWithSelectedMod));
      if (carrinhoSubMode) {
        sessionStorage.setItem("zorion_carrinho_mode", carrinhoSubMode);
      }

      const modeName =
        carrinhoSubMode === "nursing"
          ? "Enfermagem"
          : carrinhoSubMode === "pharmacy"
          ? "Farmácia"
          : "";
      addLog(
        user.nome,
        "Login",
        `Acessou o módulo: ${activeMod.label} ${modeName ? `(${modeName})` : ""}`
      );

      setExiting(true);
      setTimeout(() => onEnter(activeMod.key), 350);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error("As senhas não coincidem.");
      return;
    }
    if (newPassword.length < 3) {
      toast.error("A senha deve ter pelo menos 3 caracteres.");
      return;
    }

    try {
      await db.entities.Usuario.update(loggedInUser.id, {
        senha: newPassword,
        primeiro_acesso: false,
      });
    } catch (e) {
      console.warn(
        "Falha ao atualizar no Postgres, prosseguindo com localstorage",
        e
      );
    }

    const users = JSON.parse(localStorage.getItem("zorion_users") || "[]");
    const updatedUser = {
      ...loggedInUser,
      first_login: false,
      selected_module: activeMod.key,
      modulo_ativo: activeMod.key,
    };
    const updatedUsers = users.map((u) =>
      u.id === loggedInUser.id ? updatedUser : u
    );
    localStorage.setItem("zorion_users", JSON.stringify(updatedUsers));

    // A senha provisória do admin só existe até a troca no primeiro acesso.
    if (String(loggedInUser?.username || "").toLowerCase() === "admin") {
      try {
        localStorage.removeItem("zorion_bootstrap_admin_password");
      } catch {
        /* localStorage indisponível */
      }
      setBootstrapPassword("");
    }

    sessionStorage.setItem("zorion_active_user", JSON.stringify(updatedUser));
    sessionStorage.setItem("zorion_selected_module", activeMod.key);
    localStorage.setItem("pharma_user", JSON.stringify(updatedUser));
    if (carrinhoSubMode) {
      sessionStorage.setItem("zorion_carrinho_mode", carrinhoSubMode);
    }
    addLog(
      updatedUser.nome,
      "Login",
      `Acessou o módulo: ${activeMod.label} (Senha alterada)`
    );

    toast.success("Senha alterada com sucesso! Entrando...");
    setExiting(true);
    setTimeout(() => onEnter(activeMod.key), 350);
  };

  return (
    <div
      className={cn(
        "fixed inset-0 z-[9998] flex items-center justify-center p-4 sm:p-6 overflow-y-auto",
        "bg-[#f1f5f9] dark:bg-slate-950 text-slate-900 dark:text-slate-100",
        "transition-opacity duration-300",
        exiting ? "opacity-0" : "opacity-100"
      )}
    >
      <Toaster position="top-right" richColors />

      {/* Top Floating Controls: Seletor de Temas + Status do Servidor */}
      <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-20 flex flex-wrap items-center justify-end gap-2">
        <div
          className="flex items-center gap-1 rounded-full bg-white/95 backdrop-blur-md border border-slate-200/90 px-2 py-1 shadow-sm"
          title="Escolher tema do sistema"
        >
          {THEMES_LIST.map((t) => {
            const selected = activeTheme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleChangeTheme(t.id)}
                title={t.name}
                aria-label={`Tema ${t.name}`}
                className={cn(
                  "w-6 h-6 rounded-full flex items-center justify-center transition-all cursor-pointer",
                  selected
                    ? "ring-2 ring-offset-1 ring-slate-900 scale-110"
                    : "opacity-75 hover:opacity-100 hover:scale-105"
                )}
              >
                <span
                  className="w-4 h-4 rounded-full shadow-2xs"
                  style={{ backgroundColor: t.color }}
                />
              </button>
            );
          })}
        </div>
        <ServerConnectionBadge />
      </div>

      {/* Main Split Card */}
      <div className="w-full max-w-[920px] grid grid-cols-1 md:grid-cols-12 rounded-3xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xl shadow-slate-900/10 dark:shadow-black/50">
        {/* LEFT BRAND PANEL */}
        <div
          className={cn(
            "md:col-span-5 relative p-7 sm:p-8 text-white flex flex-col justify-between overflow-hidden bg-gradient-to-br",
            branding.gradient
          )}
        >
          {/* Decorative subtle rings */}
          <div className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 w-64 h-64 rounded-full bg-black/15 blur-2xl" />

          <div className="relative z-10 space-y-6">
            {/* Brand Header */}
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-white/10 p-0.5 ring-1 ring-white/30 shadow-md shrink-0 overflow-hidden">
                <ZorionLogo className="w-full h-full" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-black text-xl tracking-tight leading-none">
                    ZORION
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-white/20 border border-white/30">
                    v2
                  </span>
                </div>
                <span className="text-[11px] font-medium text-white/80">
                  Gestão Farmacêutica Hospitalar
                </span>
              </div>
            </div>

            {/* Edition Identity */}
            <div className="pt-2">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-[11px] font-bold uppercase tracking-wider mb-3">
                <ActiveIcon className="w-3.5 h-3.5" />
                <span>{edition.name}</span>
              </div>
              <h1 className="text-2xl sm:text-[26px] font-black leading-tight tracking-tight">
                {activeMod.label}
              </h1>
              <p className="text-sm text-white/85 mt-1.5 leading-relaxed">
                {edition.description || activeMod.sub}
              </p>
            </div>

            {/* Highlights */}
            <ul className="space-y-2.5 pt-2">
              {(activeMod.highlights || []).map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-xs text-white/90 font-medium"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-white/80 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative z-10 pt-8 mt-6 border-t border-white/15 flex items-center justify-between text-[11px] text-white/75">
            <span>ZORION Saúde © 2026 · Alef de Araujo Dias</span>
            <span className="font-mono font-semibold">
              {edition.readOnly ? "Somente Leitura" : "Edição Dedicada"}
            </span>
          </div>
        </div>

        {/* RIGHT LOGIN PANEL */}
        <div className="md:col-span-7 p-7 sm:p-10 flex flex-col justify-center">
          {/* Selector caso haja mais de 1 módulo disponível */}
          {modulosDaEdicao.length > 1 && (
            <div className="mb-6">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Selecione o módulo
              </p>
              <div className="flex flex-wrap gap-1.5">
                {modulosDaEdicao.map((mod) => (
                  <button
                    key={mod.key}
                    type="button"
                    onClick={() => {
                      setSelectedModule(mod);
                      setCarrinhoSubMode(null);
                      setIsFirstLogin(false);
                    }}
                    className={cn(
                      "px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer",
                      activeMod.key === mod.key
                        ? branding.badge
                        : "bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                    )}
                  >
                    {mod.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Header do formulário */}
          <div className="mb-6">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              {isFirstLogin
                ? "Definir nova senha"
                : activeMod.key === "carrinho_parada" && !carrinhoSubMode
                ? "Escolha o perfil de acesso"
                : "Acessar o sistema"}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {isFirstLogin
                ? "Primeiro acesso detectado. Cadastre sua senha pessoal para continuar."
                : activeMod.key === "carrinho_parada" && !carrinhoSubMode
                ? "Selecione o setor responsável pela conferência do carrinho."
                : `Informe suas credenciais para entrar em ${edition.name}.`}
            </p>
          </div>

          {/* CARRINHO DE PARADA: SELEÇÃO DE PERFIL */}
          {activeMod.key === "carrinho_parada" && !carrinhoSubMode ? (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setCarrinhoSubMode("nursing")}
                className="w-full flex items-center gap-4 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 hover:border-sky-400 bg-slate-50/70 dark:bg-slate-800/60 hover:bg-sky-50/70 dark:hover:bg-sky-950/30 transition-all text-left cursor-pointer group"
              >
                <div className="w-11 h-11 rounded-xl bg-sky-100 dark:bg-sky-950 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Syringe className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-sky-700 dark:group-hover:text-sky-300">
                    Enfermagem
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Checagem de enfermagem e registro de uso
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
              </button>

              <button
                type="button"
                onClick={() => setCarrinhoSubMode("pharmacy")}
                className="w-full flex items-center gap-4 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 hover:border-emerald-400 bg-slate-50/70 dark:bg-slate-800/60 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30 transition-all text-left cursor-pointer group"
              >
                <div className="w-11 h-11 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Pill className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-300">
                    Farmácia
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Controle de estoque, reposição e conferência
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
              </button>
            </div>
          ) : !isFirstLogin ? (
            /* FORMULÁRIO DE LOGIN */
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              {bootstrapPassword && edition?.id === "ti" && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-800 dark:text-amber-200">
                  <KeyRound className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <span>
                    Primeiro acesso criado — usuário <strong>admin</strong>, senha
                    provisória{" "}
                    <code className="font-mono font-bold">{bootstrapPassword}</code>.
                    Troque a senha ao entrar.
                  </span>
                </div>
              )}

              {bootstrapPassword && edition?.id !== "ti" && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
                  <KeyRound className="w-4 h-4 shrink-0 mt-0.5 text-slate-500" />
                  <span>
                    Primeiro acesso pendente. Solicite à equipe de <strong>TI</strong> as credenciais de acesso.
                  </span>
                </div>
              )}

              {activeMod.key === "carrinho_parada" && (
                <button
                  type="button"
                  onClick={() => setCarrinhoSubMode(null)}
                  className="text-xs font-semibold text-sky-600 dark:text-cyan-400 hover:underline cursor-pointer"
                >
                  ← Alterar perfil (
                  {carrinhoSubMode === "nursing" ? "Enfermagem" : "Farmácia"})
                </button>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                  Matrícula, matrícula da empresa ou usuário
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    autoFocus
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Digite sua matrícula, matrícula da empresa ou usuário"
                    className="w-full h-11 pl-10 pr-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                  Senha
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 pl-10 pr-11 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    tabIndex={-1}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={cn(
                  "w-full h-11 mt-2 rounded-xl bg-gradient-to-r text-white font-bold text-sm shadow-lg flex items-center justify-center gap-2 transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60 cursor-pointer",
                  branding.gradient
                )}
              >
                <span>{submitting ? "Verificando..." : `Entrar em ${edition.shortName}`}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            /* FORMULÁRIO DE TROCA DE SENHA (PRIMEIRO ACESSO) */
            <form onSubmit={handlePasswordChange} className="space-y-4">
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-800 dark:text-amber-200">
                <KeyRound className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>
                  Olá, <strong>{loggedInUser?.nome}</strong>. Defina uma nova
                  senha pessoal para concluir seu primeiro acesso.
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                  Nova Senha
                </label>
                <input
                  type="password"
                  required
                  autoFocus
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Digite sua nova senha"
                  className="w-full h-11 px-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                  Confirmar Nova Senha
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a nova senha"
                  className="w-full h-11 px-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
                />
              </div>

              <button
                type="submit"
                className="w-full h-11 mt-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <span>Salvar Nova Senha e Entrar</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
