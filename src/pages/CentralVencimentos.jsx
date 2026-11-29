import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/db";
import {
  CalendarX2,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Search,
  Printer,
  Eye,
  Package,
} from "lucide-react";
import { differenceInDays, format, isValid, parseISO } from "date-fns";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { matchesSearchLoose } from "@/utils/searchUtils";

const FAIXAS = [
  {
    key: "vencidos",
    label: "Vencidos",
    desc: "Com saldo expirado",
    icon: AlertTriangle,
    accent: "text-rose-600 dark:text-rose-400",
    activeClass: "bg-rose-600 text-white border-rose-600 shadow-md",
    idleBorder: "border-rose-200/80 dark:border-rose-900/60 hover:border-rose-400",
  },
  {
    key: "30dias",
    label: "Até 30 dias",
    desc: "Prioridade máxima",
    icon: CalendarX2,
    accent: "text-orange-600 dark:text-orange-400",
    activeClass: "bg-orange-600 text-white border-orange-600 shadow-md",
    idleBorder: "border-orange-200/80 dark:border-orange-900/60 hover:border-orange-400",
  },
  {
    key: "60dias",
    label: "31 a 60 dias",
    desc: "Atenção próxima",
    icon: Clock,
    accent: "text-amber-600 dark:text-amber-400",
    activeClass: "bg-amber-600 text-white border-amber-600 shadow-md",
    idleBorder: "border-amber-200/80 dark:border-amber-900/60 hover:border-amber-400",
  },
  {
    key: "120dias",
    label: "61 a 120 dias",
    desc: "Monitoramento",
    icon: Clock,
    accent: "text-sky-600 dark:text-sky-400",
    activeClass: "bg-sky-600 text-white border-sky-600 shadow-md",
    idleBorder: "border-sky-200/80 dark:border-sky-900/60 hover:border-sky-400",
  },
  {
    key: "todos",
    label: "Todos ativos",
    desc: "Com saldo em lote",
    icon: CheckCircle2,
    accent: "text-emerald-600 dark:text-emerald-400",
    activeClass: "bg-emerald-600 text-white border-emerald-600 shadow-md",
    idleBorder: "border-emerald-200/80 dark:border-emerald-900/60 hover:border-emerald-400",
  },
];

function safeParseDate(val) {
  if (!val) return null;
  const parsed = parseISO(String(val));
  return isValid(parsed) ? parsed : null;
}

export default function CentralVencimentos() {
  const [faixaAtiva, setFaixaAtiva] = useState("30dias");
  const [search, setSearch] = useState("");

  const { data: lotes = [], isLoading: loadingLotes } = useQuery({
    queryKey: ["lotes"],
    queryFn: () => db.entities.Lote.list(),
  });

  const { data: medicamentos = [], isLoading: loadingMeds } = useQuery({
    queryKey: ["medicamentos"],
    queryFn: () => db.entities.Medicamento.list(),
  });

  const isLoading = loadingLotes || loadingMeds;

  const medMap = useMemo(() => {
    const map = new Map();
    medicamentos.forEach((m) => map.set(String(m.id), m));
    return map;
  }, [medicamentos]);

  const hoje = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const lotesEnriquecidos = useMemo(() => {
    return (lotes || [])
      .filter((l) => Number(l.quantidade_atual || 0) > 0 && l.data_validade)
      .map((l) => {
        const dt = safeParseDate(l.data_validade);
        if (!dt) return null;
        const dias = differenceInDays(dt, hoje);
        const med = medMap.get(String(l.medicamento_id));
        return {
          id: l.id,
          medicamento_nome: l.medicamento_nome || med?.nome || "Sem nome",
          principio_ativo: med?.principio_ativo || "",
          concentracao: med?.concentracao || "",
          numero_lote: l.numero_lote || "—",
          data_validade: dt,
          quantidade_atual: Number(l.quantidade_atual || 0),
          dias,
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.dias - b.dias);
  }, [lotes, medMap, hoje]);

  const contadores = useMemo(() => {
    return {
      vencidos: lotesEnriquecidos.filter((l) => l.dias < 0).length,
      "30dias": lotesEnriquecidos.filter((l) => l.dias >= 0 && l.dias <= 30).length,
      "60dias": lotesEnriquecidos.filter((l) => l.dias > 30 && l.dias <= 60).length,
      "120dias": lotesEnriquecidos.filter((l) => l.dias > 60 && l.dias <= 120).length,
      todos: lotesEnriquecidos.length,
    };
  }, [lotesEnriquecidos]);

  const lotesFiltrados = useMemo(() => {
    return lotesEnriquecidos.filter((l) => {
      if (faixaAtiva === "vencidos" && !(l.dias < 0)) return false;
      if (faixaAtiva === "30dias" && !(l.dias >= 0 && l.dias <= 30)) return false;
      if (faixaAtiva === "60dias" && !(l.dias > 30 && l.dias <= 60)) return false;
      if (faixaAtiva === "120dias" && !(l.dias > 60 && l.dias <= 120)) return false;

      if (search.trim()) {
        const fullText = `${l.medicamento_nome} ${l.principio_ativo} ${l.numero_lote} ${l.concentracao}`;
        return matchesSearchLoose(fullText, search);
      }
      return true;
    });
  }, [lotesEnriquecidos, faixaAtiva, search]);

  const renderStatusBadge = (dias) => {
    if (dias < 0) {
      return (
        <Badge className="bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800 text-[11px] font-bold">
          Vencido há {Math.abs(dias)} dia(s)
        </Badge>
      );
    }
    if (dias === 0) {
      return (
        <Badge className="bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 text-[11px] font-bold">
          Vence hoje
        </Badge>
      );
    }
    if (dias <= 30) {
      return (
        <Badge className="bg-orange-100 text-orange-800 border border-orange-300 dark:bg-orange-950/60 dark:text-orange-300 text-[11px] font-bold">
          Vence em {dias} dia(s)
        </Badge>
      );
    }
    if (dias <= 60) {
      return (
        <Badge className="bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 text-[11px] font-bold">
          Vence em {dias} dias
        </Badge>
      );
    }
    if (dias <= 120) {
      return (
        <Badge className="bg-sky-100 text-sky-800 border border-sky-300 dark:bg-sky-950/60 dark:text-sky-300 text-[11px] font-bold">
          Vence em {dias} dias
        </Badge>
      );
    }
    return (
      <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 text-[11px] font-bold">
        Regular ({dias} dias)
      </Badge>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header v2 — Somente Visualização */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/60 border border-sky-200/80 dark:border-sky-800 text-sky-700 dark:text-sky-300 text-[11px] font-bold mb-1.5">
            <Eye className="w-3.5 h-3.5" />
            Farmácia Central · Somente Consulta
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            Consulta de Vencimentos
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Visualização de validades dos lotes ativos. Baixas por perda e descartes são realizados exclusivamente pelo RT.
          </p>
        </div>

        <Button
          onClick={() => window.print()}
          variant="outline"
          className="no-print gap-2 rounded-xl bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 h-9 text-xs font-bold self-start sm:self-auto"
        >
          <Printer className="w-4 h-4" />
          Imprimir Lista
        </Button>
      </div>

      {/* Cards de Faixas de Validade */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 no-print">
          {FAIXAS.map((faixa) => {
            const Icon = faixa.icon;
            const isActive = faixaAtiva === faixa.key;
            return (
              <button
                key={faixa.key}
                type="button"
                onClick={() => setFaixaAtiva(faixa.key)}
                className={cn(
                  "rounded-2xl border p-4 text-left transition-all cursor-pointer",
                  isActive
                    ? faixa.activeClass
                    : cn(
                        "bg-white dark:bg-slate-900 hover:shadow-sm",
                        faixa.idleBorder
                      )
                )}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span
                    className={cn(
                      "text-[11px] font-bold uppercase tracking-wider truncate",
                      isActive
                        ? "text-white/90"
                        : "text-slate-600 dark:text-slate-300"
                    )}
                  >
                    {faixa.label}
                  </span>
                  <Icon
                    className={cn(
                      "w-4 h-4 shrink-0",
                      isActive ? "text-white" : faixa.accent
                    )}
                  />
                </div>
                <p
                  className={cn(
                    "text-2xl font-black leading-none tabular-nums",
                    isActive ? "text-white" : faixa.accent
                  )}
                >
                  {contadores[faixa.key] || 0}
                </p>
                <p
                  className={cn(
                    "text-[11px] mt-1.5 font-medium truncate",
                    isActive ? "text-white/80" : "text-slate-500 dark:text-slate-400"
                  )}
                >
                  {faixa.desc}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* Barra de Busca */}
      <Card className="p-3 rounded-2xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs no-print">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por medicamento, princípio ativo ou número do lote..."
            className="pl-10 h-10 rounded-xl bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-500"
          />
        </div>
      </Card>

      {/* Tabela de Consulta */}
      <Card className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-slate-50 dark:bg-slate-800/80">
              <TableRow>
                <TableHead className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Medicamento
                </TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Lote
                </TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Validade
                </TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 text-center">
                  Saldo
                </TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 text-right">
                  Situação
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array(5)
                  .fill(0)
                  .map((_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={5}>
                        <Skeleton className="h-6 w-full" />
                      </TableCell>
                    </TableRow>
                  ))
              ) : lotesFiltrados.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-12 text-center">
                    <Package className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                      Nenhum lote encontrado nesta faixa
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Altere o filtro acima ou limpe a busca para ver outros lotes.
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                lotesFiltrados.map((lote) => (
                  <TableRow
                    key={lote.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <TableCell>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {lote.medicamento_nome}
                      </p>
                      {(lote.principio_ativo || lote.concentracao) && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {[lote.principio_ativo, lote.concentracao]
                            .filter(Boolean)
                            .join(" • ")}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {lote.numero_lote}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {format(lote.data_validade, "dd/MM/yyyy")}
                    </TableCell>
                    <TableCell className="text-center font-bold text-sm text-slate-900 dark:text-white tabular-nums">
                      {lote.quantidade_atual.toLocaleString("pt-BR")}
                    </TableCell>
                    <TableCell className="text-right">
                      {renderStatusBadge(lote.dias)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}

