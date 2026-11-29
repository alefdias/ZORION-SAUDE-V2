import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  ShieldCheck,
  History,
  AlertTriangle,
  FileCheck,
  Search,
  Download,
  Printer,
  Trash,
  Boxes,
  Package,
  CalendarX2,
  ShoppingCart,
  Book,
  HandHelping,
  ArrowRight,
  LayoutDashboard,
} from "lucide-react";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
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
import { differenceInDays, format, isValid, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { getLogs } from "../lib/logger";
import { db } from "@/api/db";
import StatsCard from "@/components/dashboard/StatsCard";
import { Card } from "@/components/ui/card";

export default function ResponsavelTecnico() {
  const [activeTab, setActiveTab] = useState("dashboard"); // 'dashboard' | 'auditoria'
  const [auditSubTab, setAuditSubTab] = useState("trilha"); // 'trilha' | 'exclusoes' | 'acessos'
  const [auditAcaoFilter, setAuditAcaoFilter] = useState("TODAS");
  const [auditPeriodoFilter, setAuditPeriodoFilter] = useState("todos");
  const [auditSearchQuery, setAuditSearchQuery] = useState("");
  const [logs, setLogs] = useState([]);

  useEffect(() => {
    try {
      setLogs(getLogs() || []);
    } catch {
      setLogs([]);
    }
  }, [activeTab, auditSubTab]);

  // Queries globais para visão consolidada do RT
  const { data: medicamentos = [] } = useQuery({
    queryKey: ["medicamentos"],
    queryFn: () => db.entities.Medicamento.list(),
  });

  const { data: lotes = [] } = useQuery({
    queryKey: ["lotes"],
    queryFn: () => db.entities.Lote.list(),
  });

  const { data: pedidos = [] } = useQuery({
    queryKey: ["pedidos_satelite"],
    queryFn: () => db.entities.PedidoSatelite.list(),
  });

  const { data: emprestimos = [] } = useQuery({
    queryKey: ["emprestimos"],
    queryFn: () => db.entities.Emprestimo.list(),
  });

  const { data: acoesAuditoria = [] } = useQuery({
    queryKey: ["auditoria_trilha"],
    queryFn: () => db.entities.Auditoria.list("-created_at"),
    refetchInterval: 8000,
  });

  const { data: saidalogs = [] } = useQuery({
    queryKey: ["saidas_auditoria"],
    queryFn: () => db.entities.Saida.list(),
  });

  // Indicadores consolidados do Dashboard RT
  const resumo = useMemo(() => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    let estoqueCentralTotal = 0;
    let estoqueSateliteTotal = 0;
    let abaixoMinimo = 0;
    let criticosSatelite = 0;
    let portaria344Count = 0;

    medicamentos.forEach((m) => {
      const central = Number(m.estoque_atual || 0);
      const sat = Number(m.estoque_satelite || 0);
      estoqueCentralTotal += central;
      estoqueSateliteTotal += sat;

      if (m.ativo !== false && central <= Number(m.estoque_minimo || 0)) {
        abaixoMinimo++;
      }
      if (sat > 0 && sat <= 5) {
        criticosSatelite++;
      }
      if (m.portaria_344) {
        portaria344Count++;
      }
    });

    let lotesVencidos = 0;
    let lotesVencendo30 = 0;
    let lotesVencendo90 = 0;

    lotes.forEach((l) => {
      if (Number(l.quantidade_atual || 0) <= 0 || !l.data_validade) return;
      const dt = parseISO(String(l.data_validade));
      if (!isValid(dt)) return;
      const dias = differenceInDays(dt, hoje);
      if (dias < 0) lotesVencidos++;
      else if (dias <= 30) lotesVencendo30++;
      else if (dias <= 90) lotesVencendo90++;
    });

    const pedidosPendentes = pedidos.filter(
      (p) => p.status === "Pendente" || p.status === "Em Separação"
    ).length;

    const emprestimosAbertos = emprestimos.filter(
      (e) => e.status !== "Devolvido" && e.status !== "Concluido" && e.status !== "Concluído"
    ).length;

    const comparativoChart = [...medicamentos]
      .filter((m) => Number(m.estoque_atual || 0) + Number(m.estoque_satelite || 0) > 0)
      .sort(
        (a, b) =>
          Number(b.estoque_atual || 0) +
          Number(b.estoque_satelite || 0) -
          (Number(a.estoque_atual || 0) + Number(a.estoque_satelite || 0))
      )
      .slice(0, 8)
      .map((m) => ({
        nome: m.nome.length > 14 ? `${m.nome.slice(0, 14)}…` : m.nome,
        Central: Number(m.estoque_atual || 0),
        Satélite: Number(m.estoque_satelite || 0),
      }));

    return {
      totalMedicamentos: medicamentos.length,
      estoqueCentralTotal,
      estoqueSateliteTotal,
      abaixoMinimo,
      criticosSatelite,
      portaria344Count,
      lotesVencidos,
      lotesVencendo30,
      lotesVencendo90,
      pedidosPendentes,
      emprestimosAbertos,
      comparativoChart,
    };
  }, [medicamentos, lotes, pedidos, emprestimos]);

  const dbAuditLogs = useMemo(() => {
    return (saidalogs || [])
      .filter(
        (s) =>
          (s.medicamento_nome && s.medicamento_nome.includes("[LOG")) ||
          (s.tipo && s.tipo.includes("Log"))
      )
      .sort((a, b) =>
        (b.created_at || b.data_saida || "").localeCompare(
          a.created_at || a.data_saida || ""
        )
      );
  }, [saidalogs]);

  const filteredAuditAcoes = useMemo(() => {
    let list = acoesAuditoria || [];
    const now = new Date();

    if (auditPeriodoFilter === "hoje") {
      const todayStr = now.toISOString().split("T")[0];
      list = list.filter((a) =>
        (a.data_hora || a.created_at || "").startsWith(todayStr)
      );
    } else if (auditPeriodoFilter === "7dias") {
      const cutoff = now.getTime() - 7 * 24 * 60 * 60 * 1000;
      list = list.filter(
        (a) => new Date(a.data_hora || a.created_at || 0).getTime() >= cutoff
      );
    } else if (auditPeriodoFilter === "30dias") {
      const cutoff = now.getTime() - 30 * 24 * 60 * 60 * 1000;
      list = list.filter(
        (a) => new Date(a.data_hora || a.created_at || 0).getTime() >= cutoff
      );
    }

    if (auditAcaoFilter !== "TODAS") {
      list = list.filter(
        (a) =>
          a.acao === auditAcaoFilter ||
          (a.acao || "").includes(auditAcaoFilter)
      );
    }

    if (auditSearchQuery.trim()) {
      const q = auditSearchQuery.toLowerCase();
      list = list.filter(
        (a) =>
          (a.usuario || "").toLowerCase().includes(q) ||
          (a.acao || "").toLowerCase().includes(q) ||
          (a.entidade || "").toLowerCase().includes(q) ||
          (a.detalhes || "").toLowerCase().includes(q)
      );
    }

    return list;
  }, [acoesAuditoria, auditAcaoFilter, auditPeriodoFilter, auditSearchQuery]);

  const handleExportAuditCSV = () => {
    if (filteredAuditAcoes.length === 0) {
      toast.error("Nenhum registro para exportar.");
      return;
    }
    const headers = ["Data/Hora", "Usuario", "Acao", "Entidade", "Detalhes"];
    const rows = filteredAuditAcoes.map((a) => [
      `"${a.data_hora || a.created_at || ""}"`,
      `"${a.usuario || ""}"`,
      `"${a.acao || ""}"`,
      `"${a.entidade || ""}"`,
      `"${(a.detalhes || "").replace(/"/g, '""')}"`,
    ]);
    const csvContent =
      "\uFEFF" + [headers.join(";"), ...rows.map((r) => r.join(";"))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `trilha_auditoria_rt_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Trilha de auditoria exportada com sucesso em CSV!");
  };

  return (
    <div className="space-y-5">
      {/* Header v2 RT */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-violet-50 border border-violet-200/80 text-violet-700 text-[11px] font-bold mb-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            ZORION RT · Controle Técnico & Auditoria
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
            Painel do Responsável Técnico
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 capitalize">
            {format(new Date(), "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR })} · Visão unificada de Central, Satélite, Portaria 344, Validades e Compras
          </p>
        </div>

        {/* Seletor de Visão + Atalhos */}
        <div className="flex flex-wrap items-center gap-2 no-print">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200/80">
            <button
              type="button"
              onClick={() => setActiveTab("dashboard")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === "dashboard"
                  ? "bg-white text-violet-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              Dashboard RT
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("auditoria")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === "auditoria"
                  ? "bg-white text-violet-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Auditoria & Logs ({acoesAuditoria.length})
            </button>
          </div>
        </div>
      </div>

      {activeTab === "dashboard" ? (
        <div className="space-y-5">
          {/* Atalhos Rápidos de Controle RT */}
          <div className="flex flex-wrap gap-2 no-print">
            <Link
              to="/Compras"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold shadow-xs transition-colors"
            >
              <ShoppingCart className="w-4 h-4" />
              Compras (MMC)
            </Link>
            <Link
              to="/Vencimentos"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition-colors"
            >
              <CalendarX2 className="w-4 h-4" />
              Vencimentos & Perdas
            </Link>
            <Link
              to="/LivroRegistro"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold border border-slate-200 transition-colors"
            >
              <Book className="w-4 h-4 text-violet-600" />
              Portaria 344
            </Link>
            <Link
              to="/Estoque"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold border border-slate-200 transition-colors"
            >
              <Boxes className="w-4 h-4 text-sky-600" />
              Estoque Central
            </Link>
            <Link
              to="/SateliteEstoque"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold border border-slate-200 transition-colors"
            >
              <Package className="w-4 h-4 text-emerald-600" />
              Estoque Satélite
            </Link>
            <Link
              to="/Emprestimos"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold border border-slate-200 transition-colors"
            >
              <HandHelping className="w-4 h-4 text-amber-600" />
              Empréstimos ({resumo.emprestimosAbertos})
            </Link>
          </div>

          {/* KPIs Consolidados RT */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatsCard
              title="Estoque Central"
              value={resumo.estoqueCentralTotal.toLocaleString("pt-BR")}
              subtitle={`${resumo.totalMedicamentos} medicamentos cadastrados`}
              icon={Boxes}
              color="blue"
            />
            <StatsCard
              title="Estoque Satélite"
              value={resumo.estoqueSateliteTotal.toLocaleString("pt-BR")}
              subtitle={`${resumo.criticosSatelite} item(ns) crítico(s) ≤ 5 un`}
              icon={Package}
              color="green"
            />
            <StatsCard
              title="Validades Críticas"
              value={resumo.lotesVencidos + resumo.lotesVencendo30}
              subtitle={`${resumo.lotesVencidos} vencido(s) · ${resumo.lotesVencendo30} em 30 dias`}
              icon={CalendarX2}
              color="red"
              badge={resumo.lotesVencidos > 0 ? "Ação RT" : undefined}
            />
            <StatsCard
              title="Reposição & Controle"
              value={resumo.abaixoMinimo}
              subtitle={`${resumo.portaria344Count} Portaria 344 · ${resumo.pedidosPendentes} pedido(s) pendente(s)`}
              icon={AlertTriangle}
              color="amber"
            />
          </div>

          {/* Faixa de Alertas Diretos */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Link
              to="/Vencimentos"
              className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-rose-50/90 border border-rose-200/80 hover:border-rose-400 transition-colors group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                  <CalendarX2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-rose-900 truncate">
                    {resumo.lotesVencidos} vencido(s) e {resumo.lotesVencendo30} em 30d
                  </p>
                  <p className="text-[11px] text-rose-700/80">
                    Gerenciar perdas e descartes 344
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-rose-600 group-hover:translate-x-0.5 transition-transform shrink-0" />
            </Link>

            <Link
              to="/Compras"
              className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-violet-50/90 border border-violet-200/80 hover:border-violet-400 transition-colors group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
                  <ShoppingCart className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-violet-900 truncate">
                    {resumo.abaixoMinimo} item(ns) no estoque mínimo
                  </p>
                  <p className="text-[11px] text-violet-700/80">
                    Abrir previsão de compras (MMC)
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-violet-600 group-hover:translate-x-0.5 transition-transform shrink-0" />
            </Link>

            <Link
              to="/Emprestimos"
              className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-amber-50/90 border border-amber-200/80 hover:border-amber-400 transition-colors group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <HandHelping className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-amber-900 truncate">
                    {resumo.emprestimosAbertos} empréstimo(s) em aberto
                  </p>
                  <p className="text-[11px] text-amber-700/80">
                    Conferir devoluções inter-hospitalares
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-amber-600 group-hover:translate-x-0.5 transition-transform shrink-0" />
            </Link>
          </div>

          {/* Gráfico Central x Satélite + Últimos Eventos de Auditoria */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <Card className="p-5 lg:col-span-2 rounded-2xl border-slate-200/80 bg-white shadow-2xs flex flex-col h-[380px]">
              <div className="mb-3">
                <h3 className="text-base font-bold text-slate-900">
                  Comparativo de Estoque: Central vs Satélite (Top 8)
                </h3>
                <p className="text-xs text-slate-500">
                  Distribuição física de saldo entre almoxarifado central e farmácia satélite
                </p>
              </div>
              <div className="flex-1 w-full min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={resumo.comparativoChart}
                    margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="nome" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid #e2e8f0",
                        fontSize: "12px",
                      }}
                    />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: "12px" }} />
                    <Bar dataKey="Central" fill="#7c3aed" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Satélite" fill="#10b981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5 rounded-2xl border-slate-200/80 bg-white shadow-2xs flex flex-col h-[380px]">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-slate-900">
                  Auditoria Recente
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab("auditoria")}
                  className="text-xs font-bold text-violet-600 hover:underline cursor-pointer"
                >
                  Ver tudo →
                </button>
              </div>

              <div className="flex-1 overflow-y-auto zorion-scrollbar space-y-2 pr-1">
                {acoesAuditoria.slice(0, 8).map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase text-violet-700 bg-violet-50 border border-violet-200/70 px-1.5 py-0.5 rounded">
                        {(item.acao || "EVENTO").replace(/_/g, " ")}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">
                        {item.data_hora || item.created_at
                          ? new Date(item.data_hora || item.created_at).toLocaleTimeString("pt-BR", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : ""}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-slate-700 line-clamp-2">
                      {item.detalhes || item.entidade || "Ação registrada"}
                    </p>
                    <p className="text-[10px] text-slate-500 font-semibold">
                      Por: {item.usuario || "Sistema"}
                    </p>
                  </div>
                ))}
                {acoesAuditoria.length === 0 && (
                  <p className="text-xs text-slate-500 text-center py-10">
                    Nenhum evento de auditoria registrado ainda.
                  </p>
                )}
              </div>
            </Card>
          </div>
        </div>
      ) : (
        /* ABA AUDITORIA & LOGS */
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 bg-slate-100 p-1 rounded-xl w-fit border border-slate-200/80">
            <button
              type="button"
              onClick={() => setAuditSubTab("trilha")}
              className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                auditSubTab === "trilha"
                  ? "bg-white text-violet-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-violet-600" />
              Trilha de Auditoria Geral ({acoesAuditoria.length})
            </button>
            <button
              type="button"
              onClick={() => setAuditSubTab("exclusoes")}
              className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                auditSubTab === "exclusoes"
                  ? "bg-white text-violet-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Logs de Exclusões & Altas ({dbAuditLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setAuditSubTab("acessos")}
              className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                auditSubTab === "acessos"
                  ? "bg-white text-violet-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <History className="w-4 h-4 text-sky-500" />
              Acessos do Sistema ({logs.length})
            </button>
          </div>

          {auditSubTab === "trilha" ? (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs space-y-3 no-print">
                <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
                  <div className="flex-1 w-full relative">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                    <input
                      type="text"
                      placeholder="Buscar por usuário, ação, medicamento, paciente ou detalhes..."
                      value={auditSearchQuery}
                      onChange={(e) => setAuditSearchQuery(e.target.value)}
                      className="pl-9 w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-900 placeholder:text-slate-500 outline-none focus:border-violet-500 transition-colors"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                    <select
                      value={auditAcaoFilter}
                      onChange={(e) => setAuditAcaoFilter(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
                    >
                      <option value="TODAS">Todas as Ações Críticas</option>
                      <option value="ALTERACAO_LOTE_VALIDADE">Alteração de Lote / Validade</option>
                      <option value="BAIXA_MANUAL_ESTOQUE">Baixa Manual de Estoque</option>
                      <option value="PERDA_REGISTRADA_344">Perda Portaria 344</option>
                      <option value="EXCLUSAO_LOTE">Exclusão de Lote</option>
                      <option value="ALTA_PACIENTE">Alta de Paciente</option>
                      <option value="TRANSFERENCIA_ALA">Transferência de Ala</option>
                      <option value="PRESCRICAO">Prescrições</option>
                      <option value="CRIACAO_PEDIDO_URGENTE">Pedidos Urgentes Satélite</option>
                      <option value="TRANSFERENCIA_ESTOQUE">Transferências Internas</option>
                    </select>

                    <select
                      value={auditPeriodoFilter}
                      onChange={(e) => setAuditPeriodoFilter(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
                    >
                      <option value="todos">Todo o Período</option>
                      <option value="hoje">Apenas Hoje</option>
                      <option value="7dias">Últimos 7 dias</option>
                      <option value="30dias">Últimos 30 dias</option>
                    </select>

                    <button
                      type="button"
                      onClick={handleExportAuditCSV}
                      className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Exportar CSV
                    </button>

                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="flex items-center gap-1.5 px-3 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Imprimir
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                  <span>
                    Exibindo <strong>{filteredAuditAcoes.length}</strong> de{" "}
                    <strong>{acoesAuditoria.length}</strong> eventos registrados.
                  </span>
                  <span className="font-mono text-emerald-700 font-semibold">
                    Trilha Imutável de Auditoria
                  </span>
                </div>
              </div>

              <div className="bg-white rounded-2xl shadow-2xs border border-slate-200/80 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm text-slate-600">
                    <thead className="bg-slate-50 text-slate-700 text-xs uppercase tracking-wider">
                      <tr>
                        <th className="px-4 py-3 font-bold w-40">Data / Hora</th>
                        <th className="px-4 py-3 font-bold w-44">Usuário</th>
                        <th className="px-4 py-3 font-bold w-52">Ação Auditada</th>
                        <th className="px-4 py-3 font-bold w-32">Entidade</th>
                        <th className="px-4 py-3 font-bold">Detalhes do Evento</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {filteredAuditAcoes.map((item) => {
                        const isDanger =
                          item.acao?.includes("EXCLUSAO") ||
                          item.acao?.includes("PERDA") ||
                          item.acao?.includes("URGENTE");
                        const isWarning =
                          item.acao?.includes("ALTERACAO") ||
                          item.acao?.includes("SUSPENSAO") ||
                          item.acao?.includes("BAIXA");

                        return (
                          <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                            <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">
                              {item.data_hora || item.created_at
                                ? new Date(item.data_hora || item.created_at).toLocaleString("pt-BR")
                                : "-"}
                            </td>
                            <td className="px-4 py-3 font-bold text-slate-800">
                              {item.usuario || "Administrador"}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold text-[10px] tracking-wide uppercase ${
                                  isDanger
                                    ? "bg-rose-100 text-rose-700"
                                    : isWarning
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-violet-100 text-violet-700"
                                }`}
                              >
                                {item.acao?.replace(/_/g, " ")}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-semibold text-slate-600">
                              {item.entidade || "-"}
                            </td>
                            <td className="px-4 py-3 text-slate-700 font-medium break-words leading-relaxed">
                              {item.detalhes || "-"}
                            </td>
                          </tr>
                        );
                      })}

                      {filteredAuditAcoes.length === 0 && (
                        <tr>
                          <td colSpan={5} className="text-center py-12 text-slate-500">
                            Nenhum registro de auditoria encontrado com os filtros selecionados.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : auditSubTab === "exclusoes" ? (
            <div className="bg-white rounded-2xl shadow-2xs border border-slate-200/80 overflow-hidden">
              <div className="p-4 border-b border-slate-200 bg-amber-50/50">
                <h3 className="font-bold text-slate-800 flex items-center gap-2 text-sm">
                  <ShieldCheck className="w-4 h-4 text-amber-600" />
                  Registros de Exclusões Declaradas & Altas
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-600">
                  <thead className="bg-slate-50 text-slate-700 text-xs uppercase">
                    <tr>
                      <th className="px-4 py-3 font-bold">Data/Hora</th>
                      <th className="px-4 py-3 font-bold">Registro / Evento</th>
                      <th className="px-4 py-3 font-bold">Motivo Auditado</th>
                      <th className="px-4 py-3 font-bold">Observações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {dbAuditLogs.map((log) => {
                      const isAlta = log.medicamento_nome?.includes("[LOG ALTA]");
                      return (
                        <tr key={log.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 text-xs whitespace-nowrap font-mono text-slate-500">
                            {log.created_at
                              ? new Date(log.created_at).toLocaleString("pt-BR")
                              : log.data_saida || "-"}
                          </td>
                          <td className="px-4 py-3 font-semibold text-xs">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs ${
                                isAlta
                                  ? "bg-sky-100 text-sky-700"
                                  : "bg-rose-100 text-rose-700"
                              }`}
                            >
                              {isAlta ? (
                                <FileCheck className="w-3.5 h-3.5" />
                              ) : (
                                <Trash className="w-3.5 h-3.5" />
                              )}
                              {log.medicamento_nome}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-slate-700">
                            {log.motivo || "-"}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500">
                            {log.observacao || "-"}
                          </td>
                        </tr>
                      );
                    })}
                    {dbAuditLogs.length === 0 && (
                      <tr>
                        <td colSpan={4} className="text-center py-8 text-xs text-slate-500">
                          Nenhum registro de exclusão auditada ou alta hospitalar gravado.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl shadow-2xs border border-slate-200/80 overflow-hidden">
              <div className="p-4 border-b border-slate-200">
                <h3 className="font-bold text-slate-800 flex items-center gap-2 text-sm">
                  <History className="w-4 h-4 text-sky-600" />
                  Histórico de Acessos e Ações de Usuários
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-600">
                  <thead className="bg-slate-50 text-slate-700 text-xs uppercase">
                    <tr>
                      <th className="px-4 py-3 font-bold">Data/Hora</th>
                      <th className="px-4 py-3 font-bold">Usuário</th>
                      <th className="px-4 py-3 font-bold">Ação</th>
                      <th className="px-4 py-3 font-bold">Detalhes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {logs.map((l, idx) => (
                      <tr key={l.id || idx} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">
                          {l.timestamp ? new Date(l.timestamp).toLocaleString("pt-BR") : "-"}
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-800">
                          {l.user || "-"}
                        </td>
                        <td className="px-4 py-3 font-semibold text-violet-700">
                          {l.action || "-"}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{l.details || "-"}</td>
                      </tr>
                    ))}
                    {logs.length === 0 && (
                      <tr>
                        <td colSpan={4} className="text-center py-8 text-slate-500">
                          Nenhum acesso local registrado.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
