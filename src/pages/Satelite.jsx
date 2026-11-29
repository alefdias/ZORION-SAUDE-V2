import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import {
  Package,
  ArrowUpFromLine,
  Stethoscope,
  AlertTriangle,
  Users,
  Book,
  ArrowLeftRight,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/db";
import { Card } from "@/components/ui/card";
import StatsCard from "@/components/dashboard/StatsCard";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { isToday, parseISO, format } from "date-fns";
import { ptBR } from "date-fns/locale";

function PainelDashboard() {
  const { data: medicamentos = [] } = useQuery({
    queryKey: ["medicamentos"],
    queryFn: () => db.entities.Medicamento.list(),
  });

  const { data: saidas = [] } = useQuery({
    queryKey: ["saidas"],
    queryFn: () => db.entities.Saida.list(),
  });

  const stats = useMemo(() => {
    let totalSatelite = 0;
    let uniqueMeds = 0;
    let criticoSatelite = 0;

    medicamentos.forEach((m) => {
      const sateliteStock = m.estoque_satelite || 0;
      if (sateliteStock > 0) {
        totalSatelite += sateliteStock;
        uniqueMeds++;
      }
      if (sateliteStock > 0 && sateliteStock <= 5) {
        criticoSatelite++;
      }
    });

    const todaySaidas = saidas.filter((s) => {
      if (!s.data_saida) return false;
      try {
        if (s.motivo === "Transferência de Estoque") return false;
        return isToday(parseISO(s.data_saida));
      } catch {
        return false;
      }
    });

    const dispensesToday = todaySaidas.length;

    const chartData = medicamentos
      .filter((m) => (m.estoque_satelite || 0) > 0)
      .sort((a, b) => (b.estoque_satelite || 0) - (a.estoque_satelite || 0))
      .slice(0, 8)
      .map((m) => ({
        name: m.nome.substring(0, 15) + (m.nome.length > 15 ? "..." : ""),
        "Volume em Estoque": m.estoque_satelite || 0,
      }));

    const recentSaidas = saidas
      .filter((s) => {
        if (!s) return false;
        if (s.motivo === "Transferência de Estoque") return false;
        const text = `${s.motivo || ""} ${s.observacoes || ""} ${s.observacao || ""} ${s.tipo || ""} ${s.destino || ""} ${s.ala_nome || ""}`.toLowerCase();
        if (
          text.includes("exclus") ||
          text.includes("cancel") ||
          text.includes("estorno") ||
          text.includes("excluid") ||
          text.includes("excluíd")
        ) {
          return false;
        }
        if (s.status === "Cancelada" || s.status === "Cancelado" || s.deleted_at) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.created_at || b.data_saida) -
          new Date(a.created_at || a.data_saida)
      )
      .slice(0, 8);

    return {
      totalSatelite,
      uniqueMeds,
      criticoSatelite,
      dispensesToday,
      chartData,
      recentSaidas,
    };
  }, [medicamentos, saidas]);

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      {/* Header v2 Satélite */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Farmácia Satélite · Dispensação Ativa
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100">
            Painel da Farmácia Satélite
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-0.5 capitalize">
            {format(new Date(), "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/PacientesMedicao"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors"
          >
            <Users className="w-4 h-4" />
            Pacientes & Prescrições
          </Link>
          <Link
            to="/SateliteMovimentacoes?tab=saidas"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-200/80 dark:border-slate-700 transition-colors"
          >
            <ArrowLeftRight className="w-4 h-4" />
            Dispensar / Saídas
          </Link>
          <Link
            to="/LivroRegistro"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-200/80 dark:border-slate-700 transition-colors"
          >
            <Book className="w-4 h-4" />
            Portaria 344
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="Unidades Disponíveis"
          value={stats.totalSatelite.toLocaleString("pt-BR")}
          subtitle="Total de comprimidos / frascos"
          icon={Package}
          color="purple"
        />
        <StatsCard
          title="Medicamentos Únicos"
          value={stats.uniqueMeds.toLocaleString("pt-BR")}
          subtitle="Tipos diferentes no satélite"
          icon={Stethoscope}
          color="green"
        />
        <StatsCard
          title="Itens Acabando"
          value={stats.criticoSatelite.toLocaleString("pt-BR")}
          subtitle="Estoque com até 5 unidades"
          icon={AlertTriangle}
          color="amber"
          badge={stats.criticoSatelite > 0 ? "Atenção" : undefined}
        />
        <StatsCard
          title="Dispensações (Hoje)"
          value={stats.dispensesToday.toLocaleString("pt-BR")}
          subtitle="Saídas registradas hoje"
          icon={ArrowUpFromLine}
          color="blue"
          badge="Hoje"
        />
      </div>

      {/* Gráfico + Saídas Recentes */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 lg:h-[420px]">
        <Card className="p-5 lg:col-span-2 rounded-2xl shadow-2xs border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 h-[360px] lg:h-full flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                Top 8 Maior Volume (Satélite)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Itens com maior saldo físico disponível na farmácia satélite
              </p>
            </div>
          </div>
          <div className="flex-1 w-full min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stats.chartData}
                margin={{ top: 5, right: 20, left: 0, bottom: 5 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#e2e8f0"
                />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(16, 185, 129, 0.08)" }}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid #e2e8f0",
                    boxShadow: "0 10px 25px -5px rgb(0 0 0 / 0.1)",
                    fontSize: "12px",
                  }}
                />
                <Legend
                  iconType="circle"
                  wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
                />
                <Bar
                  dataKey="Volume em Estoque"
                  fill="#10b981"
                  radius={[6, 6, 0, 0]}
                  name="Unidades no Satélite"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 rounded-2xl shadow-2xs border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col h-[360px] lg:h-full">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
              Saídas Recentes
            </h3>
            <span className="text-[11px] font-semibold text-slate-400">
              Últimas {stats.recentSaidas.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto pr-1 space-y-2 zorion-scrollbar">
            {stats.recentSaidas.length === 0 ? (
              <p className="text-xs text-slate-500 text-center mt-10">
                Nenhuma saída recente registrada.
              </p>
            ) : (
              stats.recentSaidas.map((saida) => (
                <div
                  key={saida.id}
                  className="p-3 bg-slate-50/90 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-700/70 flex justify-between items-center gap-2 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors"
                >
                  <div className="overflow-hidden min-w-0">
                    <p
                      className="font-semibold text-xs text-slate-800 dark:text-slate-200 truncate"
                      title={saida.medicamento_nome}
                    >
                      {saida.medicamento_nome}
                    </p>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                      {saida.ala_nome || "Sem Ala"}
                    </span>
                  </div>
                  <Badge
                    variant="outline"
                    className="shrink-0 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900/50 font-bold"
                  >
                    -{saida.quantidade}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

export default function Satelite() {
  return <PainelDashboard />;
}
