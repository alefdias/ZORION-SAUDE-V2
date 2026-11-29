import { Link, useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { createPageUrl } from "@/utils";
import { cn } from "@/lib/utils";
import {
  buildMenuItemUrl,
  buildSubItemUrl,
  getEditionBranding,
  isMenuItemActive,
} from "./navigationConfig";
import { ZorionLogo } from "@/components/ZorionLogo";

export function MobileDrawerV2({
  open,
  onClose,
  edition,
  activeSection,
  visibleSections,
  currentPageName,
  currentTab,
  currentAction,
}) {
  const navigate = useNavigate();
  const branding = getEditionBranding(edition.id);

  if (!open) return null;

  const handleSaveSection = (sectionId) => {
    try {
      sessionStorage.setItem("zorion_active_section", sectionId);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 lg:hidden print:hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <div className="fixed inset-y-0 left-0 w-[280px] max-w-[85vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col">
        <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <ZorionLogo className="w-8 h-8 rounded-xl shadow-xs shrink-0" />
            <div>
              <div className="font-extrabold text-sm leading-none text-slate-900 dark:text-white">
                ZORION <span className="text-[10px] font-bold text-slate-400">v2</span>
              </div>
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {edition.shortName || activeSection.name}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar menu"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sector Switcher if multiple */}
        {visibleSections.length > 1 && (
          <div className="px-3 pt-3 pb-1 flex flex-wrap gap-1.5 border-b border-slate-100 dark:border-slate-800">
            {visibleSections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  handleSaveSection(sec.id);
                  navigate(createPageUrl(sec.mainPage));
                  onClose();
                }}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors",
                  activeSection.id === sec.id
                    ? branding.activeNav
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                )}
              >
                {sec.name}
              </button>
            ))}
          </div>
        )}

        {/* Menu Items */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {activeSection.menu.map((item) => {
            const isActive = isMenuItemActive(item, currentPageName, currentTab);
            const itemKey = `${item.page}-${item.tab || item.name}`;
            const itemUrl = buildMenuItemUrl(createPageUrl, item);
            const hasSubItems = Boolean(item.subItems && item.subItems.length > 0);
            return (
              <div key={itemKey} className="space-y-1">
                <Link
                  to={itemUrl}
                  onClick={() => {
                    handleSaveSection(activeSection.id);
                    onClose();
                  }}
                  className={cn(
                    "flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors",
                    isActive
                      ? branding.activeNav
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  )}
                >
                  <item.icon
                    className={cn(
                      "w-4 h-4 shrink-0",
                      isActive ? branding.activeIcon : "text-slate-400"
                    )}
                  />
                  <span className="truncate">{item.name}</span>
                </Link>

                {hasSubItems && (
                  <div className="ml-4 pl-2.5 border-l border-slate-200 dark:border-slate-800 space-y-0.5">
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
                            handleSaveSection(activeSection.id);
                            onClose();
                          }}
                          className={cn(
                            "flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors",
                            isSubActive
                              ? cn(branding.activeNav, "font-bold")
                              : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          )}
                        >
                          <SubIcon className="w-3.5 h-3.5 shrink-0 opacity-75" />
                          <span className="truncate">{sub.name}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

