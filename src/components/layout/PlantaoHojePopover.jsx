import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/db";
import { listarEscalas, listarItensEscala } from "@/api/rhService";
import {
  EQUIPES,
  equipeDoFuncionario,
  rotuloEquipe,
  turnoInfo,
} from "@/utils/escalaUtils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Clock, Moon, Sun, Users, CalendarDays } from "lucide-react";

function hojeISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getTurnoAtual() {
  const h = new Date().getHours();
  return h >= 7 && h < 19 ? "diurno" : "noturno";
}

function turnoPertenceAoTurnoAtual(turnoId, turnoAtual) {
  const t = String(turnoId || "").toLowerCase();
  if (turnoAtual === "diurno") {
    return ["manha", "tarde", "diurno"].includes(t);
  }
  return ["noite", "noturno"].includes(t);
}

export function PlantaoHojePopover({ edition }) {
  const [open, setOpen] = useState(false);
  const [somenteTurnoAtual, setSomenteTurnoAtual] = useState(true);

  const isSentinela = edition?.id === "sentinela";
  const hoje = hojeISO();
  const turnoAtual = getTurnoAtual();

  const { data: escalas = [] } = useQuery({
    queryKey: ["rh_escalas_plantao_hoje"],
    queryFn: listarEscalas,
    enabled: !isSentinela,
    staleTime: 60000,
  });

  const { data: itensEscala = [] } = useQuery({
    queryKey: ["rh_itens_escala_plantao_hoje"],
    queryFn: listarItensEscala,
    enabled: !isSentinela,
    staleTime: 60000,
  });

  const { data: usuarios = [] } = useQuery({
    queryKey: ["usuarios_plantao_hoje"],
    queryFn: () => (db.entities.Usuario ? db.entities.Usuario.list() : []),
    enabled: !isSentinela && open,
    staleTime: 120000,
  });

  const escalasPorId = useMemo(() => {
    const map = new Map();
    escalas
      .filter((e) => !e.deleted_at && e.status !== "Cancelada")
      .forEach((e) => map.set(String(e.id), e));
    return map;
  }, [escalas]);

  const itensHoje = useMemo(() => {
    return itensEscala.filter((item) => {
      if (item.deleted_at) return false;
      if (String(item.data || "").slice(0, 10) !== hoje) return false;
      if (!item.turno || item.turno === "folga") return false;
      if (item.status && item.status !== "Ativo") return false;
      if (item.escala_id && escalasPorId.size > 0 && !escalasPorId.has(String(item.escala_id))) {
        return false;
      }
      return true;
    });
  }, [itensEscala, hoje, escalasPorId]);

  const itensExibidos = useMemo(() => {
    if (!somenteTurnoAtual) return itensHoje;
    return itensHoje.filter((item) =>
      turnoPertenceAoTurnoAtual(item.turno, turnoAtual)
    );
  }, [itensHoje, somenteTurnoAtual, turnoAtual]);

  const gruposEscala = useMemo(() => {
    const map = new Map();
    itensExibidos.forEach((item) => {
      const esc = escalasPorId.get(String(item.escala_id));
      const equipeKey = esc?.equipe || "administrativo";
      const label = rotuloEquipe(equipeKey);
      if (!map.has(label)) map.set(label, []);
      map.get(label).push({
        id: item.id,
        nome: item.funcionario_nome || "Profissional",
        funcao: item.funcao || esc?.setor || "",
        turno: turnoInfo(item.turno),
      });
    });
    return Array.from(map.entries());
  }, [itensExibidos, escalasPorId]);

  const gruposFallback = useMemo(() => {
    if (itensHoje.length > 0 || !open) return [];
    const ativos = usuarios.filter(
      (u) => !u.deleted_at && (!u.status || u.status === "Ativo")
    );
    const map = new Map();
    ativos.forEach((u) => {
      const eq = equipeDoFuncionario(u);
      const label = rotuloEquipe(eq);
      if (!map.has(label)) map.set(label, []);
      map.get(label).push({
        id: u.id,
        nome: u.nome || u.email || "Profissional",
        funcao: u.cargo || u.perfil || "",
      });
    });
    return EQUIPES.map((e) => [e.label, map.get(e.label) || []]).filter(
      ([, list]) => list.length > 0
    );
  }, [itensHoje.length, open, usuarios]);

  if (isSentinela) return null;

  const totalNoTurno = itensHoje.filter((item) =>
    turnoPertenceAoTurnoAtual(item.turno, turnoAtual)
  ).length;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title="Ver quem está de plantão hoje (Escala RH)"
          className="hidden sm:flex items-center gap-1.5 h-8 px-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-semibold text-emerald-800 transition-colors cursor-pointer"
        >
          <Users className="w-3.5 h-3.5 text-emerald-600" />
          <span className="hidden xl:inline">Plantão Hoje</span>
          {totalNoTurno > 0 && (
            <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-600 text-[10px] font-bold text-white">
              {totalNoTurno}
            </span>
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        className="w-80 sm:w-96 rounded-2xl border-slate-200 bg-white p-0 shadow-xl text-slate-800"
      >
        <div className="border-b border-slate-100 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <CalendarDays className="h-4 w-4 text-emerald-600" />
                Quem Está de Plantão Hoje
              </h3>
              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                {turnoAtual === "diurno" ? (
                  <Sun className="h-3 w-3 text-amber-500" />
                ) : (
                  <Moon className="h-3 w-3 text-indigo-500" />
                )}
                Turno {turnoAtual === "diurno" ? "Diurno (07h–19h)" : "Noturno (19h–07h)"} ·{" "}
                {new Date().toLocaleDateString("pt-BR")}
              </p>
            </div>
            {itensHoje.length > 0 && (
              <div className="flex gap-1">
                <Button
                  size="sm"
                  variant={somenteTurnoAtual ? "default" : "outline"}
                  onClick={() => setSomenteTurnoAtual(true)}
                  className={
                    somenteTurnoAtual
                      ? "h-6 px-2 text-[10px] bg-blue-600 text-white hover:bg-blue-700"
                      : "h-6 px-2 text-[10px]"
                  }
                >
                  Agora
                </Button>
                <Button
                  size="sm"
                  variant={!somenteTurnoAtual ? "default" : "outline"}
                  onClick={() => setSomenteTurnoAtual(false)}
                  className={
                    !somenteTurnoAtual
                      ? "h-6 px-2 text-[10px] bg-blue-600 text-white hover:bg-blue-700"
                      : "h-6 px-2 text-[10px]"
                  }
                >
                  Dia ({itensHoje.length})
                </Button>
              </div>
            )}
          </div>
        </div>

        <div className="max-h-80 overflow-y-auto px-4 py-3 space-y-3">
          {gruposEscala.length > 0 ? (
            gruposEscala.map(([equipeLabel, lista]) => (
              <div key={equipeLabel}>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {equipeLabel}
                  </span>
                  <Badge
                    variant="outline"
                    className="h-4 border-emerald-200 bg-emerald-50 px-1.5 text-[10px] text-emerald-700"
                  >
                    {lista.length}
                  </Badge>
                </div>
                <div className="space-y-1">
                  {lista.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/80 px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-800">
                          {p.nome}
                        </p>
                        {p.funcao && (
                          <p className="truncate text-[10px] text-slate-500">
                            {p.funcao}
                          </p>
                        )}
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 border border-slate-200">
                        <Clock className="h-2.5 w-2.5 text-slate-400" />
                        {p.turno.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          ) : itensHoje.length > 0 ? (
            <div className="py-4 text-center text-xs text-slate-500">
              Nenhum profissional escalado neste turno. Clique em{" "}
              <strong>Dia ({itensHoje.length})</strong> para ver os demais turnos de hoje.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                Nenhuma escala publicada no módulo <strong>RH</strong> para hoje (
                {new Date().toLocaleDateString("pt-BR")}). Exibindo equipe ativa cadastrada:
              </div>
              {gruposFallback.length > 0 ? (
                gruposFallback.map(([equipeLabel, lista]) => (
                  <div key={equipeLabel}>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {equipeLabel} ({lista.length})
                    </span>
                    <div className="mt-1 space-y-1">
                      {lista.slice(0, 6).map((u) => (
                        <div
                          key={u.id}
                          className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1 text-xs"
                        >
                          <span className="truncate font-medium text-slate-700">
                            {u.nome}
                          </span>
                          {u.funcao && (
                            <span className="ml-2 truncate text-[10px] text-slate-400">
                              {u.funcao}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <p className="py-4 text-center text-xs text-slate-500">
                  Cadastre a escala do dia no módulo RH para exibir o plantão aqui.
                </p>
              )}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

