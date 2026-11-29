import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ChevronDown,
  Pin,
  PinOff,
  Clock,
  ShieldCheck,
} from "lucide-react";
import { createPageUrl } from "@/utils";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  buildMenuItemUrl,
  buildSubItemUrl,
  getEditionBranding,
  isMenuItemActive,
} from "./navigationConfig";
import { ZorionLogo } from "@/components/ZorionLogo";

function SidebarClock({ expanded }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const dateStr = now
    .toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })
    .replace(".", "");
  const timeStr = now.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (!expanded) {
    return (
      <div
        title={`${dateStr} · ${timeStr}`}
        className="flex flex-col items-center justify-center py-1 text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 select-none"
      >
        <span>{timeStr}</span>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/60 text-xs select-none whitespace-nowrap overflow-hidden">
      <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
        <Clock className="w-3.5 h-3.5 text-blue-500 shrink-0" />
        <span className="capitalize font-medium text-[11px]">{dateStr}</span>
      </div>
      <span className="font-mono font-bold text-slate-800 dark:text-slate-100 tracking-tight text-xs">
        {timeStr}
      </span>
    </div>
  );
}

export function SidebarV2({
  edition,
  activeSection,
  visibleSections,
  currentPageName,
  currentTab,
  currentAction,
  pinned,
  onTogglePin,
}) {
  const navigate = useNavigate();
  const branding = getEditionBranding(edition.id);

  const [hovered, setHovered] = useState(false);
  const [sectorMenuOpen, setSectorMenuOpen] = useState(false);
  const hoverTimeoutRef = useRef(null);

  const isExpanded = pinned || hovered || sectorMenuOpen;
  const isFloatingOverlay = !pinned && isExpanded;

  // Mantém abertos os submenus da página ativa ou expandidos manualmente
  const [expandedMenus, setExpandedMenus] = useState(() => ({
    [currentPageName]: true,
  }));

  useEffect(() => {
    setExpandedMenus((prev) => ({
      ...prev,
      [currentPageName]: true,
    }));
  }, [currentPageName]);

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    };
  }, []);

  const handleMouseEnter = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    setHovered(true);
  };

  const handleMouseLeave = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setHovered(false);
    }, 120);
  };

  const toggleSubmenu = (page) => {
    setExpandedMenus((prev) => ({ ...prev, [page]: !prev[page] }));
  };

  const handleSaveSection = () => {
    try {
      sessionStorage.setItem("zorion_active_section", activeSection.id);
    } catch {
      // ignore
    }
  };

  return (
    /* Wrapper reserva sempre 68px (só ícones) quando solto, ou 256px quando fixado — conteúdo nunca pula! */
    <div
      className={cn(
        "hidden lg:block shrink-0 print:hidden transition-[width] duration-200 ease-out",
        pinned ? "w-[256px]" : "w-[68px]"
      )}
    >
      <aside
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={cn(
          "fixed top-0 left-0 h-screen z-40 flex flex-col print:hidden",
          "bg-white/95 dark:bg-slate-900/95 backdrop-blur-md",
          "border-r border-slate-200/80 dark:border-slate-800/90",
          "transition-[width,box-shadow] duration-200 ease-out select-none overflow-hidden",
          isExpanded ? "w-[256px]" : "w-[68px]",
          isFloatingOverlay && "shadow-2xl shadow-slate-900/15 dark:shadow-black/50"
        )}
      >
        {/* TOP BRAND & EDITION HEADER */}
        <div
          className={cn(
            "h-14 flex items-center border-b border-slate-200/70 dark:border-slate-800/80 shrink-0",
            isExpanded ? "justify-between px-3.5" : "justify-center px-2"
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <ZorionLogo
              title={`${edition.name} — v2`}
              className="w-8 h-8 rounded-xl shadow-xs shrink-0"
            />

            {isExpanded && (
              <div className="min-w-0 flex flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-[16px] leading-none tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                    ZORION
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-700">
                    v2
                  </span>
                </div>

                {visibleSections.length > 1 ? (
                  <DropdownMenu open={sectorMenuOpen} onOpenChange={setSectorMenuOpen}>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white truncate cursor-pointer"
                      >
                        <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", branding.dot)} />
                        <span className="truncate">{activeSection.name}</span>
                        <ChevronDown className="w-3 h-3 opacity-60 shrink-0" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="start"
                      className="w-56 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-xl rounded-2xl p-1.5 z-50"
                    >
                      <DropdownMenuLabel className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 py-1">
                        Módulos do Hospital
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator className="bg-slate-100 dark:bg-slate-800" />
                      {visibleSections.map((sec) => (
                        <DropdownMenuItem
                          key={sec.id}
                          onClick={() => {
                            try {
                              sessionStorage.setItem("zorion_active_section", sec.id);
                            } catch {
                              // ignore
                            }
                            setSectorMenuOpen(false);
                            navigate(createPageUrl(sec.mainPage));
                          }}
                          className={cn(
                            "flex items-center gap-2 text-xs font-semibold rounded-xl px-2.5 py-2 cursor-pointer transition-colors",
                            activeSection.id === sec.id
                              ? branding.activeNav
                              : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                          )}
                        >
                          <sec.icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{sec.name}</span>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", branding.dot)} />
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                      {edition.shortName || activeSection.name}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {isExpanded && (
            <button
              type="button"
              onClick={onTogglePin}
              title={
                pinned
                  ? "Desafixar menu (recolher automático — Ctrl+B)"
                  : "Fixar menu aberto (Ctrl+B)"
              }
              className={cn(
                "w-7 h-7 rounded-lg flex items-center justify-center transition-colors shrink-0 cursor-pointer",
                pinned
                  ? cn(branding.activeNav, "shadow-2xs")
                  : "text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
              )}
            >
              {pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        {/* NAVIGATION SCROLL AREA */}
        <nav className="flex-1 overflow-y-auto zorion-scrollbar py-3 px-2 space-y-1">
          {isExpanded && (
            <div className="px-2.5 pb-1.5 flex items-center justify-between whitespace-nowrap">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 truncate">
                {activeSection.name}
              </span>
              {edition.readOnly && (
                <span
                  title="Somente leitura"
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800"
                >
                  <ShieldCheck className="w-2.5 h-2.5" />
                  RO
                </span>
              )}
            </div>
          )}

          {activeSection.menu.map((item) => {
            const isActive = isMenuItemActive(item, currentPageName, currentTab);
            const itemKey = `${item.page}-${item.tab || item.name}`;
            const itemUrl = buildMenuItemUrl(createPageUrl, item);
            const hasSubItems = Boolean(item.subItems && item.subItems.length > 0);
            const isExpandedSub = Boolean(expandedMenus[item.page]);

            if (!isExpanded) {
              return (
                <Link
                  key={itemKey}
                  to={itemUrl}
                  onClick={handleSaveSection}
                  title={item.name}
                  className={cn(
                    "relative w-full h-10 rounded-xl flex items-center justify-center transition-all",
                    isActive
                      ? cn(branding.activeNav, "font-semibold shadow-2xs")
                      : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  )}
                >
                  {isActive && (
                    <span
                      className={cn(
                        "absolute left-0 top-2 bottom-2 w-1 rounded-r-full",
                        branding.activeBar
                      )}
                    />
                  )}
                  <item.icon
                    className={cn(
                      "w-[18px] h-[18px] shrink-0",
                      isActive ? branding.activeIcon : ""
                    )}
                  />
                </Link>
              );
            }

            return (
              <div key={itemKey} className="space-y-0.5">
                <div
                  className={cn(
                    "relative group flex items-center rounded-xl transition-all",
                    isActive
                      ? cn(branding.activeNav, "font-semibold")
                      : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
                  )}
                >
                  {isActive && (
                    <span
                      className={cn(
                        "absolute left-0 top-2 bottom-2 w-1 rounded-r-full",
                        branding.activeBar
                      )}
                    />
                  )}
                  <Link
                    to={itemUrl}
                    onClick={() => {
                      handleSaveSection();
                      if (!pinned) setHovered(false);
                    }}
                    className="flex-1 flex items-center gap-2.5 px-3 py-2 text-[13px] min-w-0 whitespace-nowrap"
                  >
                    <item.icon
                      className={cn(
                        "w-4 h-4 shrink-0 transition-colors",
                        isActive
                          ? branding.activeIcon
                          : "text-slate-400 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-slate-200"
                      )}
                    />
                    <span className="truncate">{item.name}</span>
                  </Link>

                  {hasSubItems && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        toggleSubmenu(item.page);
                      }}
                      aria-label={`Alternar subitens de ${item.name}`}
                      className="p-2 mr-0.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                    >
                      <ChevronDown
                        className={cn(
                          "w-3.5 h-3.5 transition-transform duration-200",
                          isExpandedSub ? "rotate-0" : "-rotate-90"
                        )}
                      />
                    </button>
                  )}
                </div>

                {/* INLINE SUBMENU */}
                {hasSubItems && isExpandedSub && (
                  <div className="ml-4 pl-2.5 border-l border-slate-200/80 dark:border-slate-800 space-y-0.5 py-0.5">
                    {item.subItems.map((sub) => {
                      const SubIcon = sub.icon;
                      const isSubActive =
                        isActive &&
                        ((sub.tab && currentTab === sub.tab) ||
                          (sub.action && currentAction === sub.action));
                      return (
                        <Link
                          key={sub.tab || sub.action || sub.name}
                          to={buildSubItemUrl(createPageUrl, item.page, sub)}
                          onClick={() => {
                            handleSaveSection();
                            if (!pinned) setHovered(false);
                          }}
                          title={sub.desc}
                          className={cn(
                            "flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors whitespace-nowrap",
                            isSubActive
                              ? cn(branding.activeNav, "font-semibold")
                              : "text-slate-500 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100"
                          )}
                        >
                          <SubIcon className="w-3.5 h-3.5 shrink-0 opacity-75" />
                          <span className="truncate flex-1">{sub.name}</span>
                          {sub.badge && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-700">
                              {sub.badge}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* FOOTER: CLOCK + PIN STATUS */}
        <div className="p-2 border-t border-slate-200/70 dark:border-slate-800/80 space-y-1.5 shrink-0">
          <SidebarClock expanded={isExpanded} />

          {isExpanded && (
            <button
              type="button"
              onClick={onTogglePin}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{pinned ? "Recolher automático" : "Fixar menu aberto"}</span>
              {pinned ? (
                <PinOff className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Pin className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
