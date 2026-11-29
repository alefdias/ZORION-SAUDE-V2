import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandShortcut,
} from "@/components/ui/command";
import { createPageUrl } from "@/utils";
import { buildMenuItemUrl, buildSubItemUrl } from "./navigationConfig";

export function CommandPaletteV2({ open, onOpenChange, visibleSections }) {
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onOpenChange((prev) => !prev);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onOpenChange]);

  const handleGo = (sectionId, url) => {
    try {
      sessionStorage.setItem("zorion_active_section", sectionId);
    } catch {
      // ignore
    }
    onOpenChange(false);
    navigate(url);
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput
        placeholder="Buscar telas e ações desta edição (Ctrl+K)..."
        className="text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-600 dark:placeholder:text-slate-300"
      />
      <CommandList className="max-h-[400px] p-1.5">
        <CommandEmpty className="py-8 text-center text-sm font-medium text-slate-700 dark:text-slate-300">
          Nenhuma tela ou ação encontrada.
        </CommandEmpty>

        {visibleSections.map((sec) => (
          <CommandGroup
            key={sec.id}
            heading={sec.name}
            className="[&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-slate-700 dark:[&_[cmdk-group-heading]]:text-slate-200"
          >
            {sec.menu.map((item) => {
              const Icon = item.icon;
              const itemKey = `${item.page}-${item.tab || item.name}`;
              return (
                <div key={itemKey}>
                  <CommandItem
                    value={`${sec.name} ${item.name} ${item.page}`}
                    onSelect={() => handleGo(sec.id, buildMenuItemUrl(createPageUrl, item))}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl cursor-pointer text-slate-900 data-[selected=true]:bg-blue-50 data-[selected=true]:text-blue-900"
                  >
                    <Icon className="w-4 h-4 text-slate-700 dark:text-slate-200 shrink-0" />
                    <span className="text-sm font-semibold">{item.name}</span>
                    <CommandShortcut className="text-[11px] font-semibold tracking-normal text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 px-2 py-0.5 rounded-md">
                      {sec.name.split(" ")[0]}
                    </CommandShortcut>
                  </CommandItem>

                  {item.subItems?.map((sub) => {
                    const SubIcon = sub.icon;
                    return (
                      <CommandItem
                        key={`${item.page}-${sub.tab || sub.action || sub.name}`}
                        value={`${item.name} ${sub.name} ${sub.desc || ""}`}
                        onSelect={() =>
                          handleGo(
                            sec.id,
                            buildSubItemUrl(createPageUrl, item.page, sub)
                          )
                        }
                        className="flex items-center gap-2.5 pl-7 pr-3 py-2 rounded-xl cursor-pointer text-slate-900 dark:text-white data-[selected=true]:bg-sky-50 dark:data-[selected=true]:bg-slate-800"
                      >
                        <SubIcon className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {item.name} → {sub.name}
                          </span>
                          {sub.desc && (
                            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                              {sub.desc}
                            </span>
                          )}
                        </div>
                      </CommandItem>
                    );
                  })}
                </div>
              );
            })}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  );
}
