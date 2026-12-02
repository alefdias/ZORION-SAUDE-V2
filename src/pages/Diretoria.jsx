import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/db";
import IndicadoresHospitalaresTab from "@/components/diretoria/IndicadoresHospitalaresTab";
import {
  addMonths,
  differenceInDays,
  endOfMonth,
  format,
  isWithinInterval,
  startOfMonth,
  subMonths,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowDownRight,
  Building2,
  CalendarX2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
  Package,
  Printer,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useEdition } from "@/lib/EditionContext";
import { safeParseISO } from "@/utils/dateUtils";
import { nomeCanonicoAla, nomeEhAlaValida } from "@/utils/alaUtils";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

function numero(valor) {
  return Number(valor) || 0;
}

function texto(valor) {
  return String(valor || "").trim();
}

export default function Diretoria() {
  const { edition } = useEdition();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const [tab, setTabState] = useState(
    tabParam === "farmacia" ? "farmacia" : "indicadores"
  );
  const [dataReferencia, setDataReferencia] = useState(() => new Date());

  useEffect(() => {
    if (tabParam === "farmacia" || tabParam === "indicadores") {
      setTabState(tabParam);
    }
  }, [tabParam]);

  const setTab = (next) => {
    setTabState(next);
    setSearchParams({ tab: next }, { replace: true });
  };

  const { data: medicamentos = [], isLoading: loadingMedicamentos } = useQuery({
    queryKey: ["medicamentos"],
    queryFn: () => db.entities.Medicamento.list(),
  });

  const { data: saidas = [], isLoading: loadingSaidas } = useQuery({
    queryKey: ["saidas"],
    queryFn: () => db.entities.Saida.list(),
  });

  const { data: lotes = [] } = useQuery({
    queryKey: ["lotes"],
    queryFn: () => db.entities.Lote.list(),
  });

  const { data: pacientes = [] } = useQuery({
    queryKey: ["pacientes"],
    queryFn: () => db.entities.Paciente.list(),
  });

  const { data: pedidos = [] } = useQuery({
    queryKey: ["pedidos_satelite"],
    queryFn: () => db.entities.PedidoSatelite.list(),
  });

  const inicio = startOfMonth(dataReferencia);
  const fim = endOfMonth(dataReferencia);
  const rotuloMes = format(dataReferencia, "MMMM 'de' yyyy", { locale: ptBR });

  const mapaPacientes = useMemo(() => {
    const map = new Map();
    pacientes.forEach((p) => map.set(String(p.id), p));
    return map;
  }, [pacientes]);

  const dados = useMemo(() => {
    const mapaAlas = new Map();
    const mapaMedicamentos = new Map();
    const pacientesAtendidos = new Set();
    let totalDispensado = 0;
    let totalSaidas = 0;
    let totalPerdas = 0;

    saidas.forEach((saida) => {
      const dataSaida = safeParseISO(saida.data_saida || saida.created_at);
      if (!dataSaida || !isWithinInterval(dataSaida, { start: inicio, end: fim })) return;

      const nomeMedicamento = texto(saida.medicamento_nome) || "Medicamento não informado";
      const nomePaciente = texto(saida.paciente_nome);
      const idPaciente = texto(saida.paciente_id);
      const tipo = texto(saida.tipo).toLowerCase();
      const motivo = texto(saida.motivo).toLowerCase();
      const destino = texto(saida.destino).toLowerCase();

      if (nomeMedicamento.includes("[log") || tipo.includes("log")) return;
      if (
        tipo.includes("transferencia") ||
        tipo.includes("transferência") ||
        tipo.includes("abastecimento") ||
        motivo.includes("transferência") ||
        motivo.includes("transferencia") ||
        destino.includes("farmácia satélite") ||
        destino.includes("farmacia satelite") ||
        destino.includes("estoque central") ||
        destino.includes("almoxarifado")
      ) {
        return;
      }

      const isPerda =
        destino === "perda" ||
        motivo.includes("perda") ||
        motivo.includes("quebra") ||
        motivo.includes("avaria") ||
        motivo.includes("descarte") ||
        tipo.includes("perda");

      const qtd = numero(saida.quantidade);
      if (qtd <= 0) return;

      if (isPerda) {
        totalPerdas += qtd;
        return;
      }

      if (!nomePaciente && !idPaciente && !texto(saida.ala_nome)) return;

      const paciente = idPaciente ? mapaPacientes.get(idPaciente) : null;
      const alaOriginal =
        texto(saida.ala_nome) ||
        texto(paciente?.alaNome || paciente?.ala_nome) ||
        "";

      let ala = nomeCanonicoAla(alaOriginal);
      if (!nomeEhAlaValida(ala)) ala = "Sem Ala Definida";

      totalDispensado += qtd;
      totalSaidas += 1;

      if (!mapaAlas.has(ala)) {
        mapaAlas.set(ala, { ala, quantidade: 0, saidas: 0 });
      }
      const linhaAla = mapaAlas.get(ala);
      linhaAla.quantidade += qtd;
      linhaAla.saidas += 1;

      if (!mapaMedicamentos.has(nomeMedicamento)) {
        mapaMedicamentos.set(nomeMedicamento, {
          medicamento: nomeMedicamento,
          quantidade: 0,
          saidas: 0,
        });
      }
      const linhaMedicamento = mapaMedicamentos.get(nomeMedicamento);
      linhaMedicamento.quantidade += qtd;
      linhaMedicamento.saidas += 1;

      if (nomePaciente) pacientesAtendidos.add(nomePaciente.toUpperCase());
      else if (idPaciente) pacientesAtendidos.add(idPaciente);
    });

    const porAla = Array.from(mapaAlas.values()).sort(
      (a, b) => b.quantidade - a.quantidade || a.ala.localeCompare(b.ala)
    );
    const porMedicamento = Array.from(mapaMedicamentos.values()).sort(
      (a, b) => b.quantidade - a.quantidade || a.medicamento.localeCompare(b.medicamento)
    );

    const medicamentosAtivos = medicamentos.filter((m) => !m.deleted_at && m.ativo !== false);
    const estoqueCentral = medicamentosAtivos.reduce(
      (acc, m) => acc + numero(m.estoque_atual),
      0
    );
    const estoqueSatelite = medicamentosAtivos.reduce(
      (acc, m) => acc + numero(m.estoque_satelite),
      0
    );
    const abaixoMinimo = medicamentosAtivos.filter(
      (m) => numero(m.estoque_minimo) > 0 && numero(m.estoque_satelite) <= numero(m.estoque_minimo)
    ).length;

    const hoje = new Date();
    const vencendo30 = lotes.filter((lote) => {
      if (lote.deleted_at || numero(lote.quantidade_satelite) <= 0) return false;
      const validade = safeParseISO(lote.data_validade);
      if (!validade) return false;
      const dias = differenceInDays(validade, hoje);
      return dias >= 0 && dias <= 30;
    }).length;

    const pedidosPendentes = pedidos.filter((pedido) => {
      const status = texto(pedido.status).toLowerCase();
      return !["concluído", "concluido", "entregue", "recebido", "cancelado", "cancelada"].includes(status);
    }).length;

    return {
      porAla,
      porMedicamento,
      totalDispensado,
      totalSaidas,
      totalPerdas,
      pacientesAtendidos: pacientesAtendidos.size,
      estoqueCentral,
      estoqueSatelite,
      abaixoMinimo,
      vencendo30,
      pedidosPendentes,
    };
  }, [saidas, medicamentos, lotes, pedidos, mapaPacientes, inicio, fim]);

  const chartData = useMemo(
    () =>
      dados.porAla.slice(0, 8).map((item) => ({
        nome:
          item.ala.length > 18 ? `${item.ala.slice(0, 18)}…` : item.ala,
        quantidade: item.quantidade,
      })),
    [dados.porAla]
  );

  const exportarCSV = () => {
    try {
      let csv = "\uFEFF";
      csv += `PAINEL DA DIRETORIA — ${rotuloMes}\n`;
      csv += `Emitido em;${format(new Date(), "dd/MM/yyyy HH:mm")}\n\n`;

      csv += "RESUMO\n";
      csv += "Indicador;Valor\n";
      csv += `Total dispensado;${dados.totalDispensado}\n`;
      csv += `Saídas;${dados.totalSaidas}\n`;
      csv += `Perdas;${dados.totalPerdas}\n`;
      csv += `Estoque central;${dados.estoqueCentral}\n`;
      csv += `Estoque satélite;${dados.estoqueSatelite}\n`;
      csv += `Abaixo do mínimo;${dados.abaixoMinimo}\n`;
      csv += `Lotes vencendo em 30 dias;${dados.vencendo30}\n`;
      csv += `Pacientes atendidos;${dados.pacientesAtendidos}\n`;
      csv += `Pedidos pendentes;${dados.pedidosPendentes}\n\n`;

      csv += "PARA ONDE FOI A MEDICAÇÃO\n";
      csv += "Ala;Quantidade;Saídas;Percentual\n";
      dados.porAla.forEach((item) => {
        const percentual = dados.totalDispensado
          ? ((item.quantidade / dados.totalDispensado) * 100).toFixed(1)
          : "0.0";
        csv += `${item.ala};${item.quantidade};${item.saidas};${percentual}%\n`;
      });

      csv += "\nTOP MEDICAMENTOS\n";
      csv += "Medicamento;Quantidade;Saídas\n";
      dados.porMedicamento.slice(0, 30).forEach((item) => {
        csv += `${item.medicamento};${item.quantidade};${item.saidas}\n`;
      });

      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `diretoria_${format(dataReferencia, "yyyy-MM")}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success("Relatório da diretoria exportado.");
    } catch (error) {
      toast.error("Erro ao exportar: " + (error.message || error));
    }
  };

  const kpis = [
    {
      titulo: "Dispensado no mês",
      valor: dados.totalDispensado.toLocaleString("pt-BR"),
      sufixo: "un",
      descricao: `${dados.totalSaidas} saída(s)`,
      icon: ArrowDownRight,
      cor: "text-blue-700",
      fundo: "bg-blue-50",
    },
    {
      titulo: "Estoque Central",
      valor: dados.estoqueCentral.toLocaleString("pt-BR"),
      sufixo: "un",
      descricao: "Saldo atual da Farmácia Central",
      icon: Building2,
      cor: "text-indigo-700",
      fundo: "bg-indigo-50",
    },
    {
      titulo: "Estoque Satélite",
      valor: dados.estoqueSatelite.toLocaleString("pt-BR"),
      sufixo: "un",
      descricao: "Saldo atual da Farmácia Satélite",
      icon: Package,
      cor: "text-emerald-700",
      fundo: "bg-emerald-50",
    },
    {
      titulo: "Pacientes atendidos",
      valor: dados.pacientesAtendidos.toLocaleString("pt-BR"),
      sufixo: "",
      descricao: "Pacientes com dispensação no mês",
      icon: Users,
      cor: "text-sky-700",
      fundo: "bg-sky-50",
    },
    {
      titulo: "Perdas no mês",
      valor: dados.totalPerdas.toLocaleString("pt-BR"),
      sufixo: "un",
      descricao: "Perdas, quebras e descartes",
      icon: TrendingDown,
      cor: "text-rose-700",
      fundo: "bg-rose-50",
    },
    {
      titulo: "Abaixo do mínimo",
      valor: dados.abaixoMinimo.toLocaleString("pt-BR"),
      sufixo: "itens",
      descricao: "Itens na Satélite no limite",
      icon: AlertTriangle,
      cor: "text-amber-700",
      fundo: "bg-amber-50",
    },
    {
      titulo: "Vencendo em 30 dias",
      valor: dados.vencendo30.toLocaleString("pt-BR"),
      sufixo: "lotes",
      descricao: "Lotes com saldo na Satélite",
      icon: CalendarX2,
      cor: "text-orange-700",
      fundo: "bg-orange-50",
    },
    {
      titulo: "Pedidos pendentes",
      valor: dados.pedidosPendentes.toLocaleString("pt-BR"),
      sufixo: "",
      descricao: "Solicitações em aberto",
      icon: ClipboardList,
      cor: "text-purple-700",
      fundo: "bg-purple-50",
    },
  ];

  const carregando = loadingMedicamentos || loadingSaidas;

  return (
    <div className="space-y-5">
      {/* Navegação de Abas da Diretoria */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="bg-amber-50 text-amber-800 border-amber-200 gap-1.5 text-[10px] font-black uppercase tracking-wider">
            <ShieldCheck className="w-3 h-3" />
            {edition.name} • Somente leitura
          </Badge>
          <span className="text-sm font-black text-slate-900">
            Painel da Diretoria
          </span>
        </div>

        <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab("indicadores")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              tab === "indicadores"
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            Indicadores Hospitalares
          </button>
          <button
            type="button"
            onClick={() => setTab("farmacia")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              tab === "farmacia"
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            Consumo &amp; Farmácia
          </button>
        </div>
      </div>

      {tab === "indicadores" ? (
        <IndicadoresHospitalaresTab />
      ) : (
        <div className="space-y-5">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Badge className="bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800 gap-1.5 text-[10px] font-black uppercase tracking-wider">
              <ShieldCheck className="w-3 h-3" />
              {edition.name} • Somente leitura
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Painel da Diretoria
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-1 max-w-2xl">
            Números consolidados, dispensação por ala e para onde a medicação foi.
            Nenhuma alteração é permitida neste módulo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-800/60 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDataReferencia((atual) => subMonths(atual, 1))}
              className="h-8 w-8"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="px-2 text-xs font-bold capitalize min-w-[140px] text-center">
              {rotuloMes}
            </span>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDataReferencia((atual) => addMonths(atual, 1))}
              className="h-8 w-8"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>

          <Button variant="outline" onClick={exportarCSV} className="h-9 text-xs font-bold gap-1.5">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            Exportar CSV
          </Button>
          <Button variant="outline" onClick={() => window.print()} className="h-9 text-xs font-bold gap-1.5">
            <Printer className="w-4 h-4" />
            Imprimir
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card
              key={kpi.titulo}
              className="p-4 rounded-2xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {kpi.titulo}
                </p>
                <div className={cn("p-1.5 rounded-lg", kpi.fundo)}>
                  <Icon className={cn("w-4 h-4", kpi.cor)} />
                </div>
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {kpi.valor}
                {kpi.sufixo ? (
                  <span className="text-xs font-semibold text-slate-500 ml-1">{kpi.sufixo}</span>
                ) : null}
              </p>
              <p className="text-[10px] text-slate-500 mt-1">{kpi.descricao}</p>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 sm:p-5 rounded-2xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-black text-slate-800 dark:text-slate-100">
                Para onde foi a medicação
              </h2>
              <p className="text-[11px] text-slate-500">Top alas por quantidade dispensada</p>
            </div>
            <Badge variant="outline" className="text-[10px]">
              {dados.porAla.length} ala(s)
            </Badge>
          </div>

          {chartData.length === 0 ? (
            <div className="h-[260px] flex items-center justify-center text-xs text-slate-500">
              Nenhuma dispensação no período.
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 4, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="nome"
                    tick={{ fontSize: 9, fill: "#64748b" }}
                    interval={0}
                    angle={-20}
                    textAnchor="end"
                    height={58}
                  />
                  <YAxis tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(value) => [`${value} un`, "Quantidade"]}
                    contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 11 }}
                  />
                  <Bar dataKey="quantidade" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="p-4 sm:p-5 rounded-2xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <h2 className="text-sm font-black text-slate-800 dark:text-slate-100 mb-1">
            Resumo do mês
          </h2>
          <p className="text-[11px] text-slate-500 mb-4">{rotuloMes}</p>

          <div className="space-y-2.5">
            <ResumoLinha rotulo="Total dispensado" valor={`${dados.totalDispensado.toLocaleString("pt-BR")} un`} />
            <ResumoLinha rotulo="Saídas registradas" valor={dados.totalSaidas.toLocaleString("pt-BR")} />
            <ResumoLinha rotulo="Pacientes atendidos" valor={dados.pacientesAtendidos.toLocaleString("pt-BR")} />
            <ResumoLinha rotulo="Perdas e descartes" valor={`${dados.totalPerdas.toLocaleString("pt-BR")} un`} />
            <ResumoLinha rotulo="Itens abaixo do mínimo" valor={dados.abaixoMinimo.toLocaleString("pt-BR")} />
            <ResumoLinha rotulo="Lotes vencendo em 30 dias" valor={dados.vencendo30.toLocaleString("pt-BR")} />
            <ResumoLinha rotulo="Pedidos pendentes" valor={dados.pedidosPendentes.toLocaleString("pt-BR")} />
          </div>

          <div className="mt-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300">
            <strong>Leitura apenas.</strong> Este painel não permite editar, excluir, estornar ou ajustar estoque.
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card className="rounded-2xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-black text-slate-800 dark:text-slate-100">
              Dispensação por Ala
            </h2>
            <p className="text-[11px] text-slate-500">Quantidade e participação no total do mês</p>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800/60">
                <TableRow>
                  <TableHead className="text-[10px] font-bold uppercase">Ala</TableHead>
                  <TableHead className="text-[10px] font-bold uppercase text-center">Qtd.</TableHead>
                  <TableHead className="text-[10px] font-bold uppercase text-center">Saídas</TableHead>
                  <TableHead className="text-[10px] font-bold uppercase text-right">%</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {carregando ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-10 text-center text-xs text-slate-500">
                      Carregando...
                    </TableCell>
                  </TableRow>
                ) : dados.porAla.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-10 text-center text-xs text-slate-500">
                      Nenhuma dispensação no período.
                    </TableCell>
                  </TableRow>
                ) : (
                  dados.porAla.map((item) => {
                    const percentual = dados.totalDispensado
                      ? (item.quantidade / dados.totalDispensado) * 100
                      : 0;
                    return (
                      <TableRow key={item.ala}>
                        <TableCell className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {item.ala}
                        </TableCell>
                        <TableCell className="text-center text-xs font-black text-blue-700 dark:text-blue-400">
                          {item.quantidade.toLocaleString("pt-BR")} un
                        </TableCell>
                        <TableCell className="text-center text-xs text-slate-500">
                          {item.saidas}
                        </TableCell>
                        <TableCell className="text-right text-xs text-slate-500">
                          {percentual.toFixed(1)}%
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </Card>

        <Card className="rounded-2xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-black text-slate-800 dark:text-slate-100">
              Top Medicamentos
            </h2>
            <p className="text-[11px] text-slate-500">Mais dispensados no mês</p>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800/60">
                <TableRow>
                  <TableHead className="text-[10px] font-bold uppercase">Medicamento</TableHead>
                  <TableHead className="text-[10px] font-bold uppercase text-center">Qtd.</TableHead>
                  <TableHead className="text-[10px] font-bold uppercase text-center">Saídas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {carregando ? (
                  <TableRow>
                    <TableCell colSpan={3} className="py-10 text-center text-xs text-slate-500">
                      Carregando...
                    </TableCell>
                  </TableRow>
                ) : dados.porMedicamento.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="py-10 text-center text-xs text-slate-500">
                      Nenhuma dispensação no período.
                    </TableCell>
                  </TableRow>
                ) : (
                  dados.porMedicamento.slice(0, 15).map((item) => (
                    <TableRow key={item.medicamento}>
                      <TableCell className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {item.medicamento}
                      </TableCell>
                      <TableCell className="text-center text-xs font-black text-indigo-700 dark:text-indigo-400">
                        {item.quantidade.toLocaleString("pt-BR")} un
                      </TableCell>
                      <TableCell className="text-center text-xs text-slate-500">
                        {item.saidas}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      </div>
        </div>
      )}
    </div>
  );
}

function ResumoLinha({ rotulo, valor }) {
  return (
    <div className="flex items-center justify-between gap-3 text-xs">
      <span className="text-slate-500 dark:text-slate-400">{rotulo}</span>
      <span className="font-bold text-slate-800 dark:text-slate-100">{valor}</span>
    </div>
  );
}
