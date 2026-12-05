import { useState } from "react";
import {
  Menu,
  Search,
  Palette,
  ChevronDown,
  ChevronRight,
  LogOut,
  LifeBuoy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ServerConnectionBadge } from "@/components/ServerConnectionBadge";
import { NotificationBell } from "@/components/NotificationBell";
import { AbrirChamadoModal } from "@/components/ti/AbrirChamadoModal";
import { PlantaoHojePopover } from "./PlantaoHojePopover";
import {
  THEMES_LIST,
  getEditionBranding,
  getPageBreadcrumb,
} from "./navigationConfig";

export function TopbarV2({
  edition,
  activeSection,
  currentPageName,
  currentTab,
  currentAction,
  user,
  themeColor,
  onSetThemeColor,
  onLogout,
  onOpenMobileMenu,
  onOpenCommandSearch,
}) {
  const [suporteOpen, setSuporteOpen] = useState(false);
  const branding = getEditionBranding(edition.id);
  const breadcrumb = getPageBreadcrumb(
    activeSection,
    currentPageName,
    currentTab,
    currentAction
  );

  return (
    <header className="sticky top-0 z-20 h-14 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/90 px-3 sm:px-5 flex items-center justify-between gap-3 print:hidden transition-colors shrink-0">
      {/* LEFT: Mobile Trigger + Contextual Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <Button
          variant="ghost"
          size="icon"
          onClick={onOpenMobileMenu}
          aria-label="Abrir menu de navegação"
          className="lg:hidden w-8 h-8 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
        >
          <Menu className="w-4 h-4" />
        </Button>

        <div className="flex items-center gap-2 min-w-0">
          <span
            className={cn(
              "hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border shrink-0",
              branding.badge
            )}
          >
            <span className={cn("w-1.5 h-1.5 rounded-full", branding.dot)} />
            {branding.label}
          </span>

          <ChevronRight className="hidden sm:block w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />

          <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
            {breadcrumb.pageTitle}
          </h2>

          {breadcrumb.subTitle && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0 hidden md:block" />
              <span className="hidden md:inline-block text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                {breadcrumb.subTitle}
              </span>
            </>
          )}
        </div>
      </div>

      {/* RIGHT: Quick Search + Theme + Notifications + DB Status + User */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Command Palette Trigger */}
        <button
          type="button"
          onClick={onOpenCommandSearch}
          title="Busca rápida de telas e atalhos (Ctrl+K)"
          className="hidden md:flex items-center gap-2 h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
        >
          <Search className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
          <span className="pr-2">Ir para...</span>
          <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 rounded-md border border-slate-300 dark:border-slate-600">
            Ctrl K
          </kbd>
        </button>

        {/* Theme Palette Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center justify-center w-8 h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 transition-colors text-slate-600 dark:text-slate-300 cursor-pointer"
              title="Paleta de cores do sistema"
            >
              <Palette className="w-4 h-4 text-blue-600" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-48 bg-white border-slate-200 text-slate-800 shadow-xl rounded-2xl p-1.5 z-50"
          >
            <DropdownMenuLabel className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 py-1">
              Temas do Sistema
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="bg-slate-100" />
            {THEMES_LIST.map((t) => (
              <DropdownMenuItem
                key={t.id}
                onClick={() => onSetThemeColor(t.id)}
                className={cn(
                  "flex items-center justify-between text-xs font-medium rounded-xl px-2.5 py-1.5 cursor-pointer transition-colors",
                  themeColor === t.id
                    ? "bg-blue-50 font-bold text-blue-900"
                    : "text-slate-600 hover:bg-slate-50"
                )}
              >
                <div className="flex items-center gap-2">
                  <img
                    src={t.icon}
                    alt={t.name}
                    className="w-4 h-4 rounded-sm shrink-0 object-contain"
                  />
                  <span>{t.name}</span>
                </div>
                {themeColor === t.id && (
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <PlantaoHojePopover edition={edition} />
        {edition?.id !== "ti" && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setSuporteOpen(true)}
            title="Abrir chamado de Suporte TI"
            className="h-8 px-2.5 gap-1.5 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50/70 dark:hover:bg-blue-950/40"
          >
            <LifeBuoy className="w-4 h-4" />
            <span className="hidden md:inline text-xs font-medium">Suporte TI</span>
          </Button>
        )}
        <NotificationBell activeSection={activeSection} />
        <AbrirChamadoModal
          open={suporteOpen}
          onOpenChange={setSuporteOpen}
          user={user}
          moduloOrigem={edition?.shortName || activeSection?.name || "Geral"}
        />
        <ServerConnectionBadge />

        {/* User Profile Dropdown */}
        {user && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 transition-colors cursor-pointer"
              >
                <div
                  className={cn(
                    "w-7 h-7 rounded-lg bg-gradient-to-tr text-white flex items-center justify-center font-bold text-xs shadow-2xs shrink-0",
                    branding.gradient
                  )}
                >
                  {user.full_name ? user.full_name.charAt(0).toUpperCase() : "U"}
                </div>
                <div className="text-left leading-tight hidden sm:block">
                  <div
                    className="font-bold text-slate-800 dark:text-slate-200 text-xs truncate max-w-[125px]"
                    title={user.full_name}
                  >
                    {user.full_name}
                  </div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500 capitalize truncate max-w-[125px]">
                    {user.cargo || "Farmácia"}
                  </div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-60 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 shadow-xl rounded-2xl p-2"
            >
              <DropdownMenuLabel className="text-xs font-normal text-slate-500 pb-2">
                <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
                  {edition.name}
                </span>
                <strong className="text-slate-900 dark:text-white block font-bold text-sm truncate mt-0.5">
                  {user.full_name}
                </strong>
                <span className="text-[11px] text-slate-400 capitalize">
                  {user.cargo || "Operador"}
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator className="bg-slate-100 dark:bg-slate-800" />
              <DropdownMenuItem
                onClick={onLogout}
                className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600 rounded-xl px-2.5 py-2 transition-colors mt-1"
              >
                <LogOut className="w-4 h-4 text-slate-400" />
                <span>Trocar de Módulo / Sair</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </header>
  );
}

