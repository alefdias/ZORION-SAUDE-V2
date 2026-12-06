import { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ShieldCheck, Megaphone } from "lucide-react";
import { Toaster, toast } from "sonner";
import { useWelcome } from "@/lib/AppInitializer";
import { encerrarSessao } from "@/api/dbConfig";
import { carregarAvisoGlobal } from "@/api/tiService";
import { useEdition } from "@/lib/EditionContext";
import { TransferenciaAcceptModal } from "@/components/TransferenciaAcceptModal";
import { ZorionChatWidget } from "@/components/chat/ZorionChatWidget";
import { SidebarV2 } from "@/components/layout/SidebarV2";
import { TopbarV2 } from "@/components/layout/TopbarV2";
import { MobileDrawerV2 } from "@/components/layout/MobileDrawerV2";
import { CommandPaletteV2 } from "@/components/layout/CommandPaletteV2";
import {
  ALL_THEME_CLASSES,
  THEMES_LIST,
  moduleSections,
  getCurrentSection,
  updateFaviconForTheme,
} from "@/components/layout/navigationConfig";

const CENTRAL_PAGES = [
  "Dashboard",
  "Medicamentos",
  "Movimentacoes",
  "Estoque",
  "CentralVencimentos",
];

const RT_PAGES = [
  "ResponsavelTecnico",
  "Vencimentos",
  "Compras",
  "Cadastros",
  "Emprestimos",
  "Configuracoes",
];

export default function Layout({ children, currentPageName }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { edition, pages: editionPages } = useEdition();
  const { showWelcome } = useWelcome();

  const editionSections = useMemo(
    () => new Set(edition.sections || []),
    [edition.sections]
  );

  const isManagementEdition =
    edition.id === "diretoria" || edition.id === "rh";
  const bypassCentralGuard =
    isManagementEdition || edition.id === "rt" || edition.id === "central";

  const searchParams = new URLSearchParams(location.search);
  const currentTab = searchParams.get("tab");
  const currentAction = searchParams.get("action");

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [avisoGlobal, setAvisoGlobal] = useState(null);

  useEffect(() => {
    let ativo = true;
    const syncAviso = () => {
      carregarAvisoGlobal()
        .then((res) => {
          if (ativo) setAvisoGlobal(res);
        })
        .catch(() => {});
    };
    syncAviso();
    const timer = setInterval(syncAviso, 60000);
    return () => {
      ativo = false;
      clearInterval(timer);
    };
  }, []);
  const [tvFullscreen, setTvFullscreen] = useState(
    () =>
      typeof document !== "undefined" &&
      document.body?.dataset?.sentinelaTv === "true"
  );

  useEffect(() => {
    const syncTv = () => {
      setTvFullscreen(document.body?.dataset?.sentinelaTv === "true");
    };
    window.addEventListener("zorion_tv_mode_change", syncTv);
    document.addEventListener("fullscreenchange", syncTv);
    return () => {
      window.removeEventListener("zorion_tv_mode_change", syncTv);
      document.removeEventListener("fullscreenchange", syncTv);
    };
  }, []);

  // Por padrão (false), o menu fica recolhido só em ícones e abre ao passar o mouse
  const [sidebarPinned, setSidebarPinned] = useState(() => {
    try {
      return localStorage.getItem("zorion_sidebar_pinned") === "true";
    } catch {
      return false;
    }
  });

  const toggleSidebarPinned = useCallback(() => {
    setSidebarPinned((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("zorion_sidebar_pinned", String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Atalho Ctrl+B para fixar/soltar a sidebar
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.key === "b" || e.key === "B") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        toggleSidebarPinned();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [toggleSidebarPinned]);

  // Carrega usuário ativo
  useEffect(() => {
    try {
      const stored =
        sessionStorage.getItem("zorion_active_user") ||
        localStorage.getItem("pharma_user");
      if (stored) {
        const u = JSON.parse(stored);
        let uMods = u.modules || u.modulos || [];
        if (typeof uMods === "string") {
          try {
            uMods = JSON.parse(uMods);
          } catch {
            uMods = uMods.split(",");
          }
        }
        setUser({
          ...u,
          id: u.id || u.login || u.username || "admin",
          login: u.login || u.username || "admin",
          full_name: u.nome || u.username || u.login || "Administrador",
          cargo: u.cargo || u.perfil || "Administrador",
          modules: Array.isArray(uMods) ? uMods : [],
        });
        return;
      }
    } catch (e) {
      console.warn("Erro ao ler usuário no Layout:", e);
    }
    setUser({ full_name: "Administrador", cargo: "Administrador", modules: [] });
  }, []);

  // Tema visual (somente modo claro)
  const validThemeIds = useMemo(() => new Set(THEMES_LIST.map((t) => t.id)), []);

  const [themeColor, setThemeColorState] = useState(() => {
    const saved = localStorage.getItem("zorion_theme") || "theme-ocean";
    return THEMES_LIST.some((t) => t.id === saved) ? saved : "theme-ocean";
  });

  const applyThemeClass = useCallback(
    (nextTheme) => {
      const safeTheme = validThemeIds.has(nextTheme) ? nextTheme : "theme-ocean";
      document.documentElement.classList.remove(...ALL_THEME_CLASSES);
      document.documentElement.classList.add(safeTheme);
      localStorage.setItem("zorion_theme", safeTheme);
      updateFaviconForTheme(safeTheme);
      setThemeColorState(safeTheme);
    },
    [validThemeIds]
  );

  const setThemeColor = useCallback(
    (newTheme) => {
      applyThemeClass(newTheme);
      window.dispatchEvent(new CustomEvent("zorion-theme-change", { detail: newTheme }));
    },
    [applyThemeClass]
  );

  useEffect(() => {
    applyThemeClass(themeColor);
  }, [themeColor, applyThemeClass]);

  useEffect(() => {
    const onThemeEvent = (e) => {
      if (e?.detail) applyThemeClass(e.detail);
    };
    const onStorage = (e) => {
      if (!e.key || e.key === "zorion_theme") {
        const saved = localStorage.getItem("zorion_theme") || "theme-ocean";
        applyThemeClass(saved);
      }
    };
    window.addEventListener("zorion-theme-change", onThemeEvent);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("zorion-theme-change", onThemeEvent);
      window.removeEventListener("storage", onStorage);
    };
  }, [applyThemeClass]);

  const handleLogout = useCallback(() => {
    try {
      sessionStorage.removeItem("zorion_selected_module");
      sessionStorage.removeItem("zorion_active_section");
    } catch {
      // ignore
    }
    // Invalida o token de sessão no processo Rust.
    encerrarSessao();
    showWelcome();
  }, [showWelcome]);

  const isMedico =
    (user?.cargo || user?.perfil || "").toLowerCase() === "medico";

  const activeSection = getCurrentSection(currentPageName);

  const userModules = useMemo(() => {
    let mods = user?.modules || user?.modulos || [];
    if (typeof mods === "string") {
      try {
        mods = JSON.parse(mods);
      } catch {
        mods = mods.split(",");
      }
    }
    return Array.isArray(mods) ? mods : [];
  }, [user]);

  const selectedModule =
    sessionStorage.getItem("zorion_selected_module") ||
    user?.selected_module ||
    user?.modulo_ativo ||
    "";
  const isMasterAdmin =
    (user?.cargo || user?.perfil || "").toLowerCase() === "administrador" ||
    (user?.cargo || user?.perfil || "").toLowerCase() === "admin";

  const isSateliteSession =
    selectedModule === "farmacia_satelite" ||
    (userModules.includes("farmacia_satelite") &&
      !userModules.includes("estoque_farmacia") &&
      !isMasterAdmin);

  const hasCentral =
    !isSateliteSession &&
    (isMasterAdmin || userModules.includes("estoque_farmacia"));
  const hasSatelite =
    isMasterAdmin ||
    userModules.includes("farmacia_satelite") ||
    isSateliteSession;
  const hasRT =
    !isSateliteSession &&
    (isMasterAdmin || userModules.includes("responsavel_tecnico"));
  const hasCarrinho =
    !isSateliteSession &&
    (isMasterAdmin ||
      userModules.includes("carrinho_parada") ||
      userModules.includes("carrinho_farmacia") ||
      userModules.includes("carrinho_enfermagem"));

  const visibleSections = useMemo(() => {
    return moduleSections
      .filter((sec) => editionSections.has(sec.id))
      .map((sec) => ({
        ...sec,
        menu: sec.menu.filter((item) => editionPages.has(item.page)),
      }))
      .filter((sec) => sec.menu.length > 0)
      .filter((sec) => {
        if (sec.id === "estoque")
          return edition.id === "central" || isManagementEdition || hasCentral;
        if (sec.id === "satelite")
          return edition.id === "satelite" || isManagementEdition || hasSatelite;
        if (sec.id === "rt") return edition.id === "rt" || hasRT;
        if (sec.id === "carrinho")
          return edition.id === "carrinho" || hasCarrinho;
        return true;
      });
  }, [
    editionSections,
    editionPages,
    isManagementEdition,
    edition.id,
    hasCentral,
    hasSatelite,
    hasRT,
    hasCarrinho,
  ]);

  // Garante que a seção ativa exibida na sidebar respeita o filtro da edição atual
  const safeActiveSection = useMemo(() => {
    return (
      visibleSections.find((s) => s.id === activeSection?.id) ||
      visibleSections[0] ||
      activeSection
    );
  }, [visibleSections, activeSection]);

  // Guarda de páginas por edição
  useEffect(() => {
    if (!user || !currentPageName) return;
    if (editionPages.size > 0 && !editionPages.has(currentPageName)) {
      toast.error(`Acesso restrito à edição ${edition.shortName}.`);
      navigate(`/${edition.defaultPage || "Dashboard"}`, { replace: true });
    }
  }, [
    user,
    currentPageName,
    editionPages,
    edition.defaultPage,
    edition.shortName,
    navigate,
  ]);

  // Bloqueio rigoroso de rotas entre módulos
  useEffect(() => {
    if (!user) return;

    if (
      !bypassCentralGuard &&
      (isSateliteSession || !hasCentral) &&
      CENTRAL_PAGES.includes(currentPageName)
    ) {
      toast.error(
        "Acesso restrito: A Farmácia Satélite não possui permissão para acessar a Farmácia Central."
      );
      navigate("/Satelite", { replace: true });
      return;
    }

    if (!hasRT && RT_PAGES.includes(currentPageName)) {
      toast.error(
        "Acesso restrito: Você não possui permissão para o módulo Responsável Técnico."
      );
      navigate(hasSatelite ? "/Satelite" : "/Dashboard", { replace: true });
    }
  }, [
    user,
    bypassCentralGuard,
    isSateliteSession,
    hasCentral,
    hasRT,
    hasSatelite,
    currentPageName,
    navigate,
  ]);

  useEffect(() => {
    if (edition.id !== "medico" && isMedico && user) {
      toast.error(
        "Médicos possuem acesso restrito exclusivamente à edição Médico."
      );
      handleLogout();
    }
  }, [edition.id, isMedico, user, handleLogout]);

  return (
    <div className="min-h-screen bg-[#f6f8fb] dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors flex">
      <Toaster position="top-right" richColors />
      <TransferenciaAcceptModal activeSection={safeActiveSection} />

      <CommandPaletteV2
        open={commandOpen}
        onOpenChange={setCommandOpen}
        visibleSections={visibleSections}
      />

      {/* DESKTOP SIDEBAR v2 (só ícones por padrão, expande ao passar o mouse) */}
      {!tvFullscreen && (
        <SidebarV2
          edition={edition}
          activeSection={safeActiveSection}
          visibleSections={visibleSections}
          currentPageName={currentPageName}
          currentTab={currentTab}
          currentAction={currentAction}
          pinned={sidebarPinned}
          onTogglePin={toggleSidebarPinned}
        />
      )}

      {/* MOBILE DRAWER v2 */}
      {!tvFullscreen && (
        <MobileDrawerV2
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          edition={edition}
          activeSection={safeActiveSection}
          visibleSections={visibleSections}
          currentPageName={currentPageName}
          currentTab={currentTab}
          currentAction={currentAction}
        />
      )}

      {/* RIGHT SHELL COLUMN: TOPBAR + MAIN */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {!tvFullscreen && (
          <TopbarV2
            edition={edition}
            activeSection={safeActiveSection}
            currentPageName={currentPageName}
            currentTab={currentTab}
            currentAction={currentAction}
            user={user}
            themeColor={themeColor}
            onSetThemeColor={setThemeColor}
            onLogout={handleLogout}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onOpenCommandSearch={() => setCommandOpen(true)}
          />
        )}

        <main className="flex-1 w-full p-4 md:p-6 print:p-0">
          {avisoGlobal?.ativo && (
            <div
              className={`mb-4 flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-xs font-semibold print:hidden ${
                avisoGlobal.nivel === "critical"
                  ? "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200"
                  : avisoGlobal.nivel === "info"
                  ? "border-blue-300 bg-blue-50 text-blue-900 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-200"
                  : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
              }`}
            >
              <Megaphone className="w-4 h-4 shrink-0" />
              <span>
                <strong>{avisoGlobal.titulo || "Aviso da TI"}:</strong>{" "}
                {avisoGlobal.mensagem || "Manutenção em andamento."}
                {avisoGlobal.somenteLeitura && " (Sistema em modo somente leitura)"}
              </span>
            </div>
          )}

          {edition.readOnly && (
            <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-amber-200/90 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/40 px-4 py-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200 print:hidden">
              <ShieldCheck className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                Modo somente leitura — <strong>{edition.name}</strong>. Consulte e
                exporte dados sem alterações.
              </span>
            </div>
          )}

          <div className="max-w-[1800px] mx-auto w-full">{children}</div>
        </main>
      </div>

      {/* Chat Zorion Flutuante no Canto Inferior Direito (oculto no ZORION Sentinela) */}
      {edition?.id !== "sentinela" && currentPageName !== "Sentinela" && (
        <ZorionChatWidget activeSection={safeActiveSection} currentUser={user} />
      )}
    </div>
  );
}
