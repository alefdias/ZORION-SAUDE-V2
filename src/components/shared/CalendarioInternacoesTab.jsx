import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/db";
import { getActiveUser } from "@/utils/authUtils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  BedDouble,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  DoorOpen,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { formatarContagemAlta, getTipoAltaMeta } from "@/utils/altaUtils";

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const TURNOS = ["Manhã", "Tarde", "Noite", "A definir"];
const ORIGENS = [
  "CROSS / Regulação",
  "CAPS",
  "Ordem Judicial",
  "Transferência Externa",
  "Demanda Espontânea",
  "Outro",
];

const STATUS_STYLE = {
  Prevista: "bg-amber-100 text-amber-800 border-amber-200",
  Confirmada: "bg-blue-100 text-blue-800 border-blue-200",
  Chegou: "bg-emerald-100 text-emerald-800 border-emerald-200",
  Cancelada: "bg-slate-100 text-slate-500 border-slate-200 line-through",
};

function toISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function fmtBR(iso) {
  if (!iso) return "—";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  if (!y || !m || !d) return String(iso);
  return `${d}/${m}/${y}`;
}

function fmtHora(isoDateTime) {
  if (!isoDateTime) return "";
  try {
    return new Date(isoDateTime).toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function emptyForm(dataISO) {
  return {
    data_internacao: dataISO,
    ala_id: "",
    quantidade: "1",
    turno: "Manhã",
    horario_previsto: "",
    origem: "CROSS / Regulação",
    paciente_nome: "",
    observacoes: "",
    status: "Prevista",
  };
}

/**
 * Calendário compartilhado de Internações Previstas (Serviço Social ↔ Recepção).
 * - mode="editor" (Serviço Social): agenda, edita, cancela e exclui previsões de internação por dia e Ala.
 * - mode="recepcao" (Recepção): visualiza em tempo real onde e quantas internações acontecem no dia/mês,
 *   filtra por Ala, confirma a chegada do paciente e imprime a pauta do dia.
 */
export default function CalendarioInternacoesTab({
  mode = "recepcao",
  pacientes = [],
}) {
  const canEdit = mode === "editor";
  const isRecepcao = mode === "recepcao";
  const queryClient = useQueryClient();
  const user = getActiveUser();

  const hoje = useMemo(() => new Date(), []);
  const hojeISO = useMemo(() => toISODate(hoje), [hoje]);
  const amanhaISO = useMemo(() => {
    const d = new Date(hoje);
    d.setDate(d.getDate() + 1);
    return toISODate(d);
  }, [hoje]);

  const [mesAtual, setMesAtual] = useState(
    () => new Date(hoje.getFullYear(), hoje.getMonth(), 1)
  );
  const [diaSelecionado, setDiaSelecionado] = useState(hojeISO);
  const [filtroAla, setFiltroAla] = useState("todas");
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState(() => emptyForm(hojeISO));
  const [salvando, setSalvando] = useState(false);

  const { data: alas = [] } = useQuery({
    queryKey: ["calendario-internacoes-alas"],
    queryFn: () => db.entities.Ala.list("nome"),
  });

  const {
    data: agendamentosRaw = [],
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["agenda-internacoes"],
    queryFn: () => db.entities.AgendaInternacao.list("-data_internacao"),
    refetchInterval: 30000,
  });

  const { data: altasRaw = [] } = useQuery({
    queryKey: ["nir_altas"],
    queryFn: () =>
      db.entities.NIRAlta ? db.entities.NIRAlta.list("-created_at") : [],
    refetchInterval: 30000,
  });

  // Altas programadas / previstas (não canceladas) agrupadas por data
  const altasPorData = useMemo(() => {
    const map = {};
    for (const a of altasRaw || []) {
      if (a?.deleted_at || a?.status === "Cancelada") continue;
      if (
        filtroAla !== "todas" &&
        String(a.ala_nome || "") !==
          String(
            alas.find((al) => String(al.id) === filtroAla)?.nome || filtroAla
          )
      ) {
        continue;
      }
      const data = String(a.data_prevista || "").slice(0, 10);
      if (!data) continue;
      if (!map[data]) map[data] = [];
      map[data].push(a);
    }
    return map;
  }, [altasRaw, filtroAla, alas]);

  const altasDoDia = useMemo(
    () => altasPorData[diaSelecionado] || [],
    [altasPorData, diaSelecionado]
  );

  // Filtra deletados
  const agendamentos = useMemo(
    () => (agendamentosRaw || []).filter((item) => !item?.deleted_at),
    [agendamentosRaw]
  );

  // Aplica filtro de Ala (para calendário e lista)
  const agendamentosFiltrados = useMemo(() => {
    if (filtroAla === "todas") return agendamentos;
    return agendamentos.filter(
      (item) =>
        String(item.ala_id || "") === filtroAla ||
        String(item.ala_nome || "") === filtroAla
    );
  }, [agendamentos, filtroAla]);

  // Ocupação atual de leitos por Ala (para ajudar o Serviço Social ao escolher a Ala)
  const ocupacaoPorAla = useMemo(() => {
    const map = {};
    for (const p of pacientes || []) {
      if (p?.deleted_at || String(p?.status || "Ativo") === "Alta") continue;
      const key = String(p.alaId || p.ala_id || p.alaNome || "");
      if (key) map[key] = (map[key] || 0) + 1;
    }
    return map;
  }, [pacientes]);

  // Agrupamento por data (YYYY-MM-DD)
  const porData = useMemo(() => {
    const map = {};
    for (const item of agendamentosFiltrados) {
      const data = String(item.data_internacao || "").slice(0, 10);
      if (!data) continue;
      if (!map[data]) map[data] = [];
      map[data].push(item);
    }
    return map;
  }, [agendamentosFiltrados]);

  // KPIs gerais (sempre sobre todas as alas, ignorando canceladas)
  const kpis = useMemo(() => {
    const ativos = agendamentos.filter((a) => a.status !== "Cancelada");
    const mesPrefix = `${mesAtual.getFullYear()}-${String(
      mesAtual.getMonth() + 1
    ).padStart(2, "0")}`;

    let totalHoje = 0;
    let chegaramHoje = 0;
    let totalAmanha = 0;
    let totalMes = 0;
    const alasHoje = {};

    for (const item of ativos) {
      const qtd = Math.max(1, Number(item.quantidade) || 1);
      const data = String(item.data_internacao || "").slice(0, 10);
      if (data === hojeISO) {
        totalHoje += qtd;
        if (item.status === "Chegou") chegaramHoje += qtd;
        const nomeAla = item.ala_nome || "Sem Ala";
        alasHoje[nomeAla] = (alasHoje[nomeAla] || 0) + qtd;
      }
      if (data === amanhaISO) totalAmanha += qtd;
      if (data.startsWith(mesPrefix)) totalMes += qtd;
    }

    return {
      totalHoje,
      chegaramHoje,
      totalAmanha,
      totalMes,
      alasHoje: Object.entries(alasHoje).sort((a, b) => a[0].localeCompare(b[0])),
    };
  }, [agendamentos, hojeISO, amanhaISO, mesAtual]);

  // Grid de dias do mês atual
  const diasDoMes = useMemo(() => {
    const ano = mesAtual.getFullYear();
    const mes = mesAtual.getMonth();
    const primeiroDia = new Date(ano, mes, 1);
    const ultimoDia = new Date(ano, mes + 1, 0);
    const offset = primeiroDia.getDay();
    const totalDias = ultimoDia.getDate();

    const celulas = [];
    for (let i = 0; i < offset; i++) celulas.push(null);
    for (let dia = 1; dia <= totalDias; dia++) {
      const iso = `${ano}-${String(mes + 1).padStart(2, "0")}-${String(
        dia
      ).padStart(2, "0")}`;
      celulas.push({ dia, iso });
    }
    return celulas;
  }, [mesAtual]);

  // Itens do dia selecionado + resumo por Ala
  const itensDoDia = useMemo(() => {
    const lista = porData[diaSelecionado] || [];
    const ordemTurno = { Manhã: 1, Tarde: 2, Noite: 3, "A definir": 4 };
    return [...lista].sort((a, b) => {
      if (a.status === "Cancelada" && b.status !== "Cancelada") return 1;
      if (a.status !== "Cancelada" && b.status === "Cancelada") return -1;
      const tA = ordemTurno[a.turno] || 9;
      const tB = ordemTurno[b.turno] || 9;
      if (tA !== tB) return tA - tB;
      return String(a.ala_nome || "").localeCompare(String(b.ala_nome || ""));
    });
  }, [porData, diaSelecionado]);

  const resumoDiaPorAla = useMemo(() => {
    const map = {};
    let total = 0;
    for (const item of itensDoDia) {
      if (item.status === "Cancelada") continue;
      const qtd = Math.max(1, Number(item.quantidade) || 1);
      total += qtd;
      const nome = item.ala_nome || "Sem Ala";
      map[nome] = (map[nome] || 0) + qtd;
    }
    return {
      total,
      porAla: Object.entries(map).sort((a, b) => a[0].localeCompare(b[0])),
    };
  }, [itensDoDia]);

  const navegarMes = (delta) => {
    setMesAtual((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const irParaHoje = () => {
    setMesAtual(new Date(hoje.getFullYear(), hoje.getMonth(), 1));
    setDiaSelecionado(hojeISO);
  };

  const abrirNovo = (dataISO = diaSelecionado) => {
    setEditando(null);
    setForm(emptyForm(dataISO));
    setModalAberto(true);
  };

  const abrirEdicao = (item) => {
    setEditando(item);
    setForm({
      data_internacao: String(item.data_internacao || diaSelecionado).slice(0, 10),
      ala_id: String(item.ala_id || ""),
      quantidade: String(item.quantidade || 1),
      turno: item.turno || "Manhã",
      horario_previsto: item.horario_previsto || "",
      origem: item.origem || "CROSS / Regulação",
      paciente_nome: item.paciente_nome || "",
      observacoes: item.observacoes || "",
      status: item.status || "Prevista",
    });
    setModalAberto(true);
  };

  const salvarAgendamento = async (e) => {
    e.preventDefault();
    if (!form.data_internacao) {
      toast.error("Informe a data da internação.");
      return;
    }
    const alaObj = alas.find((a) => String(a.id) === String(form.ala_id));
    if (!alaObj) {
      toast.error("Selecione a Ala de destino.");
      return;
    }
    const qtd = Math.max(1, parseInt(form.quantidade, 10) || 1);

    setSalvando(true);
    try {
      const agora = new Date().toISOString();
      const payload = {
        data_internacao: form.data_internacao,
        ala_id: String(alaObj.id),
        ala_nome: alaObj.nome,
        quantidade: qtd,
        turno: form.turno || "Manhã",
        horario_previsto: form.horario_previsto.trim() || null,
        origem: form.origem || null,
        paciente_nome: form.paciente_nome.trim() || null,
        observacoes: form.observacoes.trim() || null,
        status: form.status || "Prevista",
        updated_at: agora,
      };

      if (editando) {
        await db.entities.AgendaInternacao.update(editando.id, payload);
        toast.success("Agendamento atualizado com sucesso.");
      } else {
        await db.entities.AgendaInternacao.create({
          ...payload,
          registrado_por: user?.nome || user?.email || "Serviço Social",
          setor_origem: "Serviço Social",
          created_at: agora,
        });
        toast.success(
          `${qtd} ${qtd === 1 ? "internação agendada" : "internações agendadas"} para ${alaObj.nome} em ${fmtBR(form.data_internacao)}.`
        );
      }

      setDiaSelecionado(form.data_internacao);
      const [y, m] = form.data_internacao.split("-").map(Number);
      if (y && m) setMesAtual(new Date(y, m - 1, 1));
      setModalAberto(false);
      queryClient.invalidateQueries({ queryKey: ["agenda-internacoes"] });
    } catch (err) {
      console.error("Erro ao salvar agendamento:", err);
      toast.error("Não foi possível salvar o agendamento.");
    } finally {
      setSalvando(false);
    }
  };

  const alterarStatus = async (item, novoStatus) => {
    try {
      const agora = new Date().toISOString();
      const patch = {
        status: novoStatus,
        updated_at: agora,
      };
      if (novoStatus === "Chegou") {
        patch.chegada_em = agora;
        patch.chegada_por = user?.nome || user?.email || "Recepção";
      } else if (item.status === "Chegou") {
        patch.chegada_em = null;
        patch.chegada_por = null;
      }
      await db.entities.AgendaInternacao.update(item.id, patch);
      toast.success(
        novoStatus === "Chegou"
          ? `Chegada confirmada para ${item.ala_nome}!`
          : `Status alterado para ${novoStatus}.`
      );
      queryClient.invalidateQueries({ queryKey: ["agenda-internacoes"] });
    } catch (err) {
      console.error("Erro ao atualizar status:", err);
      toast.error("Erro ao atualizar status da internação.");
    }
  };

  const excluirAgendamento = async (item) => {
    try {
      await db.entities.AgendaInternacao.update(item.id, {
        deleted_at: new Date().toISOString(),
      });
      toast.success("Agendamento removido do calendário.");
      queryClient.invalidateQueries({ queryKey: ["agenda-internacoes"] });
    } catch (err) {
      console.error("Erro ao remover agendamento:", err);
      toast.error("Não foi possível remover o agendamento.");
    }
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho + Ações */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-blue-600" />
            Calendário de Internações Previstas
          </h2>
          <p className="text-sm text-slate-500">
            {canEdit
              ? "Marque quantas internações ocorrerão em cada dia e em qual Ala — a Recepção visualiza em tempo real."
              : "Acompanhe em tempo real onde e quantas internações estão previstas pelo Serviço Social."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={filtroAla} onValueChange={setFiltroAla}>
            <SelectTrigger className="w-48 bg-white">
              <SelectValue placeholder="Filtrar por Ala" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas as Alas</SelectItem>
              {alas.map((ala) => (
                <SelectItem key={ala.id} value={String(ala.id)}>
                  {ala.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            title="Atualizar agenda agora"
          >
            <RefreshCw
              className={`w-4 h-4 mr-1.5 ${isFetching ? "animate-spin" : ""}`}
            />
            Atualizar
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            title="Imprimir pauta do dia selecionado"
          >
            <Printer className="w-4 h-4 mr-1.5" />
            Imprimir Dia
          </Button>

          {canEdit && (
            <Button
              size="sm"
              className="bg-blue-600 hover:bg-blue-700 text-white"
              onClick={() => abrirNovo(diaSelecionado)}
            >
              <Plus className="w-4 h-4 mr-1.5" />
              Agendar Internação
            </Button>
          )}
        </div>
      </div>

      {/* KPIs + Faixa de Hoje por Ala */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 print:hidden">
        <Card className="p-4 border-l-4 border-l-blue-600">
          <div className="text-xs font-medium text-slate-500 uppercase">
            Previstas Hoje ({fmtBR(hojeISO)})
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">
              {kpis.totalHoje}
            </span>
            <span className="text-xs text-slate-500">
              {kpis.totalHoje === 1 ? "internação" : "internações"}
            </span>
          </div>
        </Card>

        <Card className="p-4 border-l-4 border-l-emerald-500">
          <div className="text-xs font-medium text-slate-500 uppercase">
            Já Chegaram Hoje
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-700">
              {kpis.chegaramHoje}
            </span>
            <span className="text-xs text-slate-500">
              de {kpis.totalHoje} previstas
            </span>
          </div>
        </Card>

        <Card className="p-4 border-l-4 border-l-amber-500">
          <div className="text-xs font-medium text-slate-500 uppercase">
            Previstas Amanhã
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">
              {kpis.totalAmanha}
            </span>
            <span className="text-xs text-slate-500">
              {kpis.totalAmanha === 1 ? "internação" : "internações"}
            </span>
          </div>
        </Card>

        <Card className="p-4 border-l-4 border-l-slate-400">
          <div className="text-xs font-medium text-slate-500 uppercase">
            Total em {MESES[mesAtual.getMonth()]}
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">
              {kpis.totalMes}
            </span>
            <span className="text-xs text-slate-500">no mês</span>
          </div>
        </Card>
      </div>

      {/* Faixa rápida de distribuição por Ala HOJE */}
      <Card className="p-3.5 bg-blue-50 border-blue-200 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-blue-800 flex items-center gap-1.5 mr-1">
            <Building2 className="w-4 h-4" />
            Onde acontecem as internações de HOJE:
          </span>
          {kpis.alasHoje.length === 0 ? (
            <span className="text-xs text-blue-700">
              Nenhuma internação prevista para hoje até o momento.
            </span>
          ) : (
            kpis.alasHoje.map(([alaNome, qtd]) => (
              <Badge
                key={alaNome}
                className="bg-white text-blue-800 border border-blue-200 hover:bg-blue-100 cursor-pointer"
                onClick={() => setDiaSelecionado(hojeISO)}
              >
                <BedDouble className="w-3 h-3 mr-1" />
                {alaNome}: <strong className="ml-1">{qtd}</strong>
              </Badge>
            ))
          )}
        </div>
      </Card>

      {/* Grid Principal: Calendário Mensal (esquerda) + Detalhes do Dia (direita) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Calendário Mensal */}
        <Card className="xl:col-span-7 p-4 print:hidden">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => navegarMes(-1)}
                title="Mês anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <h3 className="text-base font-bold text-slate-900 min-w-[170px] text-center">
                {MESES[mesAtual.getMonth()]} de {mesAtual.getFullYear()}
              </h3>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => navegarMes(1)}
                title="Próximo mês"
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>

            <Button variant="ghost" size="sm" onClick={irParaHoje}>
              Hoje
            </Button>
          </div>

          {/* Cabeçalho dias da semana */}
          <div className="grid grid-cols-7 gap-1.5 mb-1.5">
            {DIAS_SEMANA.map((dia) => (
              <div
                key={dia}
                className="text-center text-xs font-semibold text-slate-500 py-1"
              >
                {dia}
              </div>
            ))}
          </div>

          {/* Células do mês */}
          <div className="grid grid-cols-7 gap-1.5">
            {diasDoMes.map((celula, idx) => {
              if (!celula) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-[86px] rounded-lg bg-slate-50 border border-transparent"
                  />
                );
              }

              const itens = (porData[celula.iso] || []).filter(
                (i) => i.status !== "Cancelada"
              );
              const totalDia = itens.reduce(
                (acc, i) => acc + Math.max(1, Number(i.quantidade) || 1),
                0
              );
              const altasDiaCell = altasPorData[celula.iso] || [];
              const totalAltasDia = altasDiaCell.length;
              const todosChegaram =
                totalDia > 0 && itens.every((i) => i.status === "Chegou");

              // Agrupa por Ala dentro do quadradinho do dia
              const alasNoDia = {};
              for (const i of itens) {
                const nome = i.ala_nome || "Ala";
                alasNoDia[nome] =
                  (alasNoDia[nome] || 0) + Math.max(1, Number(i.quantidade) || 1);
              }
              const listaAlasDia = Object.entries(alasNoDia);

              const ehHoje = celula.iso === hojeISO;
              const selecionado = celula.iso === diaSelecionado;

              return (
                <button
                  key={celula.iso}
                  type="button"
                  onClick={() => setDiaSelecionado(celula.iso)}
                  className={`min-h-[86px] p-1.5 rounded-lg border text-left transition-all flex flex-col justify-between ${
                    selecionado
                      ? "border-blue-600 ring-2 ring-blue-200 bg-blue-50"
                      : ehHoje
                      ? "border-blue-400 bg-white"
                      : "border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-bold px-1.5 py-0.5 rounded-full ${
                        ehHoje
                          ? "bg-blue-600 text-white"
                          : selecionado
                          ? "text-blue-800"
                          : "text-slate-700"
                      }`}
                    >
                      {celula.dia}
                    </span>

                    <div className="flex items-center gap-1">
                      {totalDia > 0 && (
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                            todosChegaram
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-blue-600 text-white"
                          }`}
                        >
                          +{totalDia}
                        </span>
                      )}
                      {totalAltasDia > 0 && (
                        <span
                          className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300"
                          title={`${totalAltasDia} alta(s) programada(s)/prevista(s)`}
                        >
                          -{totalAltasDia} alta
                        </span>
                      )}
                    </div>
                  </div>

                  {listaAlasDia.length > 0 && (
                    <div className="mt-1 space-y-0.5 w-full overflow-hidden">
                      {listaAlasDia.slice(0, 2).map(([alaNome, qtd]) => (
                        <div
                          key={alaNome}
                          className="text-[10px] leading-tight truncate px-1 py-0.5 rounded bg-slate-100 text-slate-700 font-medium"
                          title={`${alaNome}: ${qtd} internação(ões)`}
                        >
                          {alaNome}: <strong>{qtd}</strong>
                        </div>
                      ))}
                      {listaAlasDia.length > 2 && (
                        <div className="text-[10px] text-blue-700 font-semibold px-1">
                          +{listaAlasDia.length - 2} ala(s)
                        </div>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </Card>

        {/* Detalhes do Dia Selecionado (também usado na impressão nativa @media print) */}
        <Card className="xl:col-span-5 p-4 print:border-0 print:shadow-none">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <div className="text-xs font-semibold uppercase text-blue-700">
                Pauta de Internações
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                {fmtBR(diaSelecionado)}
                {diaSelecionado === hojeISO && (
                  <Badge className="ml-2 bg-blue-600 text-white text-[10px]">
                    HOJE
                  </Badge>
                )}
              </h3>
            </div>

            {canEdit && (
              <Button
                size="sm"
                variant="outline"
                className="border-blue-300 text-blue-700 hover:bg-blue-50 print:hidden"
                onClick={() => abrirNovo(diaSelecionado)}
              >
                <Plus className="w-4 h-4 mr-1" />
                Neste dia
              </Button>
            )}
          </div>

          {/* Resumo por Ala do dia selecionado */}
          {resumoDiaPorAla.total > 0 && (
            <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-xs font-semibold text-slate-600 mb-1.5">
                Total previsto no dia:{" "}
                <span className="text-slate-900 font-bold">
                  {resumoDiaPorAla.total}{" "}
                  {resumoDiaPorAla.total === 1 ? "internação" : "internações"}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {resumoDiaPorAla.porAla.map(([alaNome, qtd]) => (
                  <Badge
                    key={alaNome}
                    variant="outline"
                    className="bg-white text-slate-800 border-slate-300"
                  >
                    <BedDouble className="w-3 h-3 mr-1 text-blue-600" />
                    {alaNome}: <strong className="ml-1">{qtd}</strong>
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {/* Lista de agendamentos do dia */}
          <div className="mt-4 space-y-3">
            {isLoading ? (
              <div className="py-10 text-center text-sm text-slate-400">
                Carregando calendário...
              </div>
            ) : itensDoDia.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-slate-200 rounded-lg">
                <CalendarDays className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-600">
                  Nenhuma internação agendada para {fmtBR(diaSelecionado)}.
                </p>
                {canEdit && (
                  <Button
                    size="sm"
                    className="mt-3 bg-blue-600 hover:bg-blue-700 text-white print:hidden"
                    onClick={() => abrirNovo(diaSelecionado)}
                  >
                    <Plus className="w-4 h-4 mr-1" />
                    Agendar Internação
                  </Button>
                )}
              </div>
            ) : (
              itensDoDia.map((item) => {
                const qtd = Math.max(1, Number(item.quantidade) || 1);
                const statusClass =
                  STATUS_STYLE[item.status] || STATUS_STYLE.Prevista;

                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-lg border transition-colors ${
                      item.status === "Cancelada"
                        ? "bg-slate-50 border-slate-200 opacity-70"
                        : item.status === "Chegou"
                        ? "bg-emerald-50 border-emerald-200"
                        : "bg-white border-slate-200"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-slate-900 flex items-center gap-1">
                            <Building2 className="w-4 h-4 text-blue-600" />
                            {item.ala_nome}
                          </span>
                          <Badge className="bg-blue-600 text-white text-[11px]">
                            {qtd} {qtd === 1 ? "internação" : "internações"}
                          </Badge>
                          <Badge
                            variant="outline"
                            className={`text-[11px] ${statusClass}`}
                          >
                            {item.status}
                          </Badge>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            {item.turno || "A definir"}
                            {item.horario_previsto
                              ? ` · ${item.horario_previsto}`
                              : ""}
                          </span>
                          {item.origem && (
                            <span className="text-slate-500">
                              Origem: <strong>{item.origem}</strong>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {item.paciente_nome && (
                      <div className="mt-2 text-xs text-slate-800 bg-slate-50 px-2.5 py-1.5 rounded border border-slate-100">
                        <strong>Paciente:</strong> {item.paciente_nome}
                      </div>
                    )}

                    {item.observacoes && (
                      <p className="mt-2 text-xs text-slate-600 whitespace-pre-line">
                        {item.observacoes}
                      </p>
                    )}

                    <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <div>
                        Marcado por{" "}
                        <strong>{item.registrado_por || "Serviço Social"}</strong>
                        {item.status === "Chegou" && item.chegada_em && (
                          <span className="ml-2 text-emerald-700 font-medium">
                            · Chegou às {fmtHora(item.chegada_em)} (
                            {item.chegada_por || "Recepção"})
                          </span>
                        )}
                      </div>

                      {/* Ações Recepção */}
                      {isRecepcao && item.status !== "Cancelada" && (
                        <div className="flex items-center gap-1.5 print:hidden">
                          {item.status !== "Chegou" ? (
                            <Button
                              size="sm"
                              className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                              onClick={() => alterarStatus(item, "Chegou")}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                              Confirmar Chegada
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              onClick={() => alterarStatus(item, "Prevista")}
                              title="Desfazer confirmação de chegada"
                            >
                              <RotateCcw className="w-3 h-3 mr-1" />
                              Desfazer
                            </Button>
                          )}
                        </div>
                      )}

                      {/* Ações Serviço Social */}
                      {canEdit && (
                        <div className="flex items-center gap-1 print:hidden">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-slate-600 hover:text-blue-700"
                            onClick={() => abrirEdicao(item)}
                            title="Editar agendamento"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          {item.status !== "Cancelada" &&
                            item.status !== "Chegou" && (
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-amber-600 hover:text-amber-700"
                                onClick={() => alterarStatus(item, "Cancelada")}
                                title="Cancelar internação"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                              </Button>
                            )}
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-red-500 hover:text-red-700"
                            onClick={() => excluirAgendamento(item)}
                            title="Excluir do calendário"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
          {/* Altas Programadas / Previstas no dia selecionado */}
          {altasDoDia.length > 0 && (
            <div className="mt-5 pt-4 border-t border-slate-200 space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wide text-amber-800 flex items-center gap-1.5">
                <DoorOpen className="w-4 h-4" />
                Altas Programadas / Previstas neste dia ({altasDoDia.length})
              </div>
              {altasDoDia.map((alta) => {
                const tipoMeta = getTipoAltaMeta(alta.tipo);
                const contagem = formatarContagemAlta(
                  alta.data_prevista,
                  alta.status
                );
                return (
                  <div
                    key={alta.id}
                    className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-bold text-slate-900">
                        {alta.paciente_nome || "Paciente"}
                      </span>
                      <div className="flex items-center gap-1">
                        <Badge
                          variant="outline"
                          className={`text-[10px] ${tipoMeta.badgeClass}`}
                        >
                          {alta.tipo || tipoMeta.label}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={`text-[10px] ${contagem.badgeClass}`}
                        >
                          {contagem.texto}
                        </Badge>
                      </div>
                    </div>
                    <div className="text-slate-600">
                      {alta.ala_nome || "Ala não informada"}
                      {alta.leito ? ` · Leito ${alta.leito}` : ""} · Médico:{" "}
                      <strong>{alta.profissional || "—"}</strong>
                    </div>
                    {alta.numero_processo && (
                      <div className="text-red-700 font-semibold">
                        Processo / Ofício: {alta.numero_processo}
                      </div>
                    )}
                    {alta.orientacoes_saida && (
                      <div className="text-slate-700">
                        <strong>Orientações:</strong> {alta.orientacoes_saida}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Modal Agendar / Editar Internação (Serviço Social) */}
      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-blue-600" />
              {editando
                ? "Editar Internação Agendada"
                : "Agendar Internação no Calendário"}
            </DialogTitle>
            <DialogDescription>
              Informe a data, a Ala de destino e quantas internações estão
              previstas. A Recepção verá imediatamente no calendário.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={salvarAgendamento} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>Data da Internação *</Label>
                <Input
                  type="date"
                  value={form.data_internacao}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, data_internacao: e.target.value }))
                  }
                  required
                />
              </div>

              <div>
                <Label>Quantidade de Internações *</Label>
                <Input
                  type="number"
                  min="1"
                  max="50"
                  value={form.quantidade}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, quantidade: e.target.value }))
                  }
                  required
                />
              </div>
            </div>

            <div>
              <Label>Ala de Destino *</Label>
              <Select
                value={form.ala_id}
                onValueChange={(v) => setForm((f) => ({ ...f, ala_id: v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a Ala cadastrada" />
                </SelectTrigger>
                <SelectContent>
                  {alas.map((ala) => {
                    const ocupados =
                      ocupacaoPorAla[String(ala.id)] ||
                      ocupacaoPorAla[String(ala.nome)] ||
                      0;
                    const totalLeitos = Number(ala.leitos) || 0;
                    return (
                      <SelectItem key={ala.id} value={String(ala.id)}>
                        {ala.nome}
                        {totalLeitos > 0
                          ? ` (${ocupados}/${totalLeitos} leitos ocupados)`
                          : ""}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label>Turno</Label>
                <Select
                  value={form.turno}
                  onValueChange={(v) => setForm((f) => ({ ...f, turno: v }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TURNOS.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Horário Previsto</Label>
                <Input
                  type="time"
                  value={form.horario_previsto}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, horario_previsto: e.target.value }))
                  }
                />
              </div>

              <div>
                <Label>Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(v) => setForm((f) => ({ ...f, status: v }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Prevista">Prevista</SelectItem>
                    <SelectItem value="Confirmada">Confirmada</SelectItem>
                    <SelectItem value="Chegou">Chegou</SelectItem>
                    <SelectItem value="Cancelada">Cancelada</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>Origem / Encaminhamento</Label>
                <Select
                  value={form.origem}
                  onValueChange={(v) => setForm((f) => ({ ...f, origem: v }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ORIGENS.map((o) => (
                      <SelectItem key={o} value={o}>
                        {o}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Nome do Paciente (opcional)</Label>
                <Input
                  placeholder="Deixe vazio se for vaga em lote"
                  value={form.paciente_nome}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, paciente_nome: e.target.value }))
                  }
                />
              </div>
            </div>

            <div>
              <Label>Observações para a Recepção / Portaria</Label>
              <Textarea
                rows={3}
                placeholder="Ex.: Vem de ambulância de Promissão, acompanhado pela família, aguardar assistente social na chegada..."
                value={form.observacoes}
                onChange={(e) =>
                  setForm((f) => ({ ...f, observacoes: e.target.value }))
                }
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalAberto(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={salvando}
                className="bg-blue-600 hover:bg-blue-700 text-white"
              >
                {salvando
                  ? "Salvando..."
                  : editando
                  ? "Salvar Alterações"
                  : "Confirmar Agendamento"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

