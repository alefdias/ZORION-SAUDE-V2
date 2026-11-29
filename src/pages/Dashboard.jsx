import { Link } from "react-router-dom";
import { db } from "@/api/db";
import { useQuery } from "@tanstack/react-query";
import {
  Package,
  TrendingUp,
  TrendingDown,
  Boxes,
  AlertTriangle,
  CalendarX2,
  PackagePlus,
  ArrowRight,
} from "lucide-react";
import { format, subMonths, startOfMonth, endOfMonth, differenceInDays, parseISO, isValid } from "date-fns";
import { ptBR } from "date-fns/locale";
import StatsCard from "@/components/dashboard/StatsCard";
import MovimentacaoChart from "@/components/dashboard/MovimentacaoChart";
import GrupoChart from "@/components/dashboard/GrupoChart";
import { Skeleton } from "@/components/ui/skeleton";

export default function Dashboard() {
  const { data: medicamentos = [], isLoading: loadingMeds } = useQuery({
    queryKey: ['medicamentos'],
    queryFn: () => db.entities.Medicamento.list(),
  });

  const { data: lotes = [], isLoading: loadingLotes } = useQuery({
    queryKey: ['lotes'],
    queryFn: () => db.entities.Lote.list(),
  });

  const { data: entradas = [], isLoading: loadingEntradas } = useQuery({
    queryKey: ['entradas'],
    queryFn: () => db.entities.Entrada.list(),
  });

  const { data: saidas = [], isLoading: loadingSaidas } = useQuery({
    queryKey: ['saidas'],
    queryFn: () => db.entities.Saida.list(),
  });

  const isLoading = loadingMeds || loadingLotes || loadingEntradas || loadingSaidas;

  // Calcular estatísticas
  const totalMedicamentos = medicamentos.length;
  const totalEstoque = medicamentos.reduce((sum, m) => sum + (m.estoque_atual || 0), 0);

  // Medicamentos com estoque baixo
  const estoqueBaixo = medicamentos
    .filter(m => m.estoque_atual <= (m.estoque_minimo || 0) && m.ativo !== false)
    .map(m => ({
      nome: m.nome,
      atual: m.estoque_atual || 0,
      minimo: m.estoque_minimo || 0,
    }));

  // Lotes próximos do vencimento (até 4 meses = 120 dias)
  const hoje = new Date();
  const proximosVencer = lotes
    .filter(l => {
      if (l.quantidade_atual <= 0) return false;
      if (!l.data_validade) return false;
      const dataVenc = parseISO(l.data_validade);
      if (!isValid(dataVenc)) return false;
      const diasParaVencer = differenceInDays(dataVenc, hoje);
      // Entre 1 e 120 dias (4 meses)
      return diasParaVencer > 0 && diasParaVencer <= 120;
    })
    .map(l => ({
      nome: l.medicamento_nome,
      lote: l.numero_lote,
      validade: l.data_validade,
      qtd: l.quantidade_atual || 0,
      diasRestantes: differenceInDays(parseISO(l.data_validade), hoje),
    }));

  // Lotes vencidos
  const vencidos = lotes
    .filter(l => {
      if (l.quantidade_atual <= 0) return false;
      if (!l.data_validade) return false;
      const dataVenc = parseISO(l.data_validade);
      if (!isValid(dataVenc)) return false;
      return dataVenc < hoje;
    })
    .map(l => ({
      nome: l.medicamento_nome,
      lote: l.numero_lote,
      validade: l.data_validade,
      qtd: l.quantidade_atual || 0,
    }));

  // Dados para gráfico de movimentação (últimos 6 meses)
  const chartData = [];
  for (let i = 5; i >= 0; i--) {
    const mesData = subMonths(hoje, i);
    const inicio = startOfMonth(mesData);
    const fim = endOfMonth(mesData);

    const entradasMes = entradas.filter(e => {
      if (!e.data_entrada) return false;
      const data = parseISO(e.data_entrada);
      return isValid(data) && data >= inicio && data <= fim;
    }).reduce((sum, e) => sum + (e.quantidade || 0), 0);

    const saidasMes = saidas.filter(s => {
      if (!s.data_saida) return false;
      const data = parseISO(s.data_saida);
      return isValid(data) && data >= inicio && data <= fim;
    }).reduce((sum, s) => sum + (s.quantidade || 0), 0);

    chartData.push({
      mes: format(mesData, "MMM", { locale: ptBR }),
      entradas: entradasMes,
      saidas: saidasMes,
    });
  }

  // Dados para gráfico de categorias (ordenados e com Top 5 + Outros para evitar poluição visual)
  const gruposContados = {};
  const origensContadas = {};
  medicamentos.forEach(m => {
    const qtd = m.estoque_atual || 0;
    if (qtd > 0) {
      const grupo = m.grupo_terapeutico?.trim() || "Outros";
      gruposContados[grupo] = (gruposContados[grupo] || 0) + qtd;

      const origem = m.origem?.trim() || "Outros";
      origensContadas[origem] = (origensContadas[origem] || 0) + qtd;
    }
  });

  const sortedGrupos = Object.entries(gruposContados).sort((a, b) => b[1] - a[1]);
  const grupoData = [];
  if (sortedGrupos.length <= 6) {
    sortedGrupos.forEach(([categoria, value]) => grupoData.push({ categoria, value }));
  } else {
    const top5 = sortedGrupos.slice(0, 5);
    const outrosSoma = sortedGrupos.slice(5).reduce((acc, curr) => acc + curr[1], 0);
    top5.forEach(([categoria, value]) => grupoData.push({ categoria, value }));
    if (outrosSoma > 0) {
      grupoData.push({ categoria: "Outros", value: outrosSoma });
    }
  }

  const origemData = Object.entries(origensContadas)
    .map(([categoria, value]) => ({ categoria, value }))
    .sort((a, b) => b.value - a.value);

  // Total entradas do mês
  const inicioMes = startOfMonth(hoje);
  const fimMes = endOfMonth(hoje);
  const entradasMesAtual = entradas
    .filter(e => {
      if (!e.data_entrada) return false;
      const data = parseISO(e.data_entrada);
      return isValid(data) && data >= inicioMes && data <= fimMes;
    })
    .reduce((sum, e) => sum + (e.quantidade || 0), 0);

  const saidasMesAtual = saidas
    .filter(s => {
      if (!s.data_saida) return false;
      const data = parseISO(s.data_saida);
      return isValid(data) && data >= inicioMes && data <= fimMes;
    })
    .reduce((sum, s) => sum + (s.quantidade || 0), 0);





  if (isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-24 rounded-2xl" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Skeleton className="h-80 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header v2 */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/60 border border-sky-200/80 dark:border-sky-800 text-sky-700 dark:text-sky-300 text-[11px] font-bold mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Farmácia Central · Tempo Real
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100">
            Painel Geral da Farmácia Central
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-0.5 capitalize">
            {format(hoje, "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/Movimentacoes?tab=entradas"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs transition-colors"
          >
            <PackagePlus className="w-4 h-4" />
            Nova Entrada
          </Link>
          <Link
            to="/Estoque"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-200/80 dark:border-slate-700 transition-colors"
          >
            <Boxes className="w-4 h-4" />
            Ver Estoque
          </Link>
          <Link
            to="/CentralVencimentos"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-200/80 dark:border-slate-700 transition-colors"
          >
            <CalendarX2 className="w-4 h-4" />
            Vencimentos
          </Link>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="Total de Medicamentos"
          value={totalMedicamentos}
          subtitle="Produtos cadastrados"
          icon={Package}
          color="blue"
        />
        <StatsCard
          title="Unidades em Estoque"
          value={totalEstoque.toLocaleString('pt-BR')}
          subtitle="Total de itens disponíveis"
          icon={Boxes}
          color="purple"
        />
        <StatsCard
          title="Entradas do Mês"
          value={entradasMesAtual.toLocaleString('pt-BR')}
          subtitle={format(hoje, "MMMM 'de' yyyy", { locale: ptBR })}
          icon={TrendingUp}
          color="green"
        />
        <StatsCard
          title="Saídas do Mês"
          value={saidasMesAtual.toLocaleString('pt-BR')}
          subtitle={format(hoje, "MMMM 'de' yyyy", { locale: ptBR })}
          icon={TrendingDown}
          color="amber"
        />
      </div>

      {/* Faixa de Alertas Operacionais */}
      {(estoqueBaixo.length > 0 || proximosVencer.length > 0 || vencidos.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Link
            to="/Estoque"
            className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 hover:border-amber-400 transition-colors group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-amber-900 dark:text-amber-200 truncate">
                  {estoqueBaixo.length} item(ns) no estoque mínimo
                </p>
                <p className="text-[11px] text-amber-700/80 dark:text-amber-400/80">
                  Ver lista de reposição
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-amber-600 dark:text-amber-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
          </Link>

          <Link
            to="/CentralVencimentos"
            className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-orange-50/90 dark:bg-orange-950/30 border border-orange-200/80 dark:border-orange-800/60 hover:border-orange-400 transition-colors group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-orange-100 dark:bg-orange-900/50 text-orange-700 dark:text-orange-300 flex items-center justify-center shrink-0">
                <CalendarX2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-orange-900 dark:text-orange-200 truncate">
                  {proximosVencer.length} lote(s) vencendo em 120 dias
                </p>
                <p className="text-[11px] text-orange-700/80 dark:text-orange-400/80">
                  Consultar validades
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-orange-600 dark:text-orange-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
          </Link>

          <Link
            to="/CentralVencimentos"
            className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-rose-50/90 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800/60 hover:border-rose-400 transition-colors group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-rose-900 dark:text-rose-200 truncate">
                  {vencidos.length} lote(s) vencido(s) com saldo
                </p>
                <p className="text-[11px] text-rose-700/80 dark:text-rose-400/80">
                  Consultar lotes vencidos
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-rose-600 dark:text-rose-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
          </Link>
        </div>
      )}

      {/* Gráficos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <MovimentacaoChart data={chartData} />
        <GrupoChart data={grupoData} origemData={origemData} />
      </div>

      {/* Footer */}
      <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 text-center">
        <p className="text-slate-400 text-xs">
          Zorion Saúde v2 · Desenvolvido por{" "}
          <a
            href="https://github.com/SrGumball/"
            target="_blank"
            rel="noreferrer"
            className="text-sky-600 dark:text-cyan-400 font-semibold hover:underline"
          >
            Alef De Araujo Dias
          </a>
        </p>
      </div>
    </div>
  );
}
