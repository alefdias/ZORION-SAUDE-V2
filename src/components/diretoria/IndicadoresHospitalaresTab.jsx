import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/db";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  BedDouble,
  CalendarClock,
  Clock,
  DoorOpen,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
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
import { safeParseISO } from "@/utils/dateUtils";
import { getTipoAltaMeta } from "@/utils/altaUtils";

const PERIODOS = [
  { id: "7", label: "7 dias", dias: 7 },
  { id: "30", label: "30 dias", dias: 30 },
  { id: "90", label: "90 dias", dias: 90 },
  { id: "365", label: "12 meses", dias: 365 },
];

async function safeList(entityName, sort) {
  try {
    const ent = db.entities?.[entityName];
    if (!ent?.list) return [];
    const res = sort ? await ent.list(sort) : await ent.list();
    return Array.isArray(res) ? res.filter((r) => !r?.deleted_at) : [];
  } catch {
    return [];
  }
}

function dentroPeriodo(dateValue, limiteMs) {
  if (!dateValue) return false;
  const parsed = safeParseISO(dateValue) || new Date(dateValue);
  if (!parsed || Number.isNaN(parsed.getTime())) return false;
  return parsed.getTime() >= limiteMs;
}

function diasEntre(inicioVal, fimVal) {
  const ini = safeParseISO(inicioVal) || (inicioVal ? new Date(inicioVal) : null);
  const fim = fimVal
    ? safeParseISO(fimVal) || new Date(fimVal)
    : new Date();
  if (!ini || Number.isNaN(ini.getTime()) || !fim || Number.isNaN(fim.getTime())) {
    return null;
  }
  const diff = Math.round((fim.getTime() - ini.getTime()) / 86400000);
  return diff >= 0 ? diff : 0;
}

function pacienteNaAla(paciente, ala) {
  const nomeAla = String(ala?.nome || "").trim();
  return (
    String(paciente?.alaId || paciente?.ala_id || "") === String(ala?.id || "") ||
    (Boolean(nomeAla) &&
      String(paciente?.alaNome || paciente?.ala_nome || "").trim() === nomeAla)
  );
}

export default function IndicadoresHospitalaresTab() {
  const [periodoId, setPeriodoId] = useState("30");

  const periodoAtual = useMemo(
    () => PERIODOS.find((p) => p.id === periodoId) || PERIODOS[1],
    [periodoId]
  );

  const { data: alas = [], refetch: refetchAlas, isFetching: fetchAlas } = useQuery({
    queryKey: ["dir-ind-alas"],
    queryFn: () => safeList("Ala", "nome"),
  });

  const { data: pacientes = [], refetch: refetchPac, isFetching: fetchPac } = useQuery({
    queryKey: ["dir-ind-pacientes"],
    queryFn: () => safeList("Paciente"),
  });

  const { data: nirAltas = [], refetch: refetchAltas } = useQuery({
    queryKey: ["dir-ind-nir-altas"],
    queryFn: () => safeList("NIRAlta", "-created_at"),
  });

  const { data: produtividadeRaw, refetch: refetchProd, isFetching: fetchProd } = useQuery({
    queryKey: ["dir-ind-produtividade"],
    queryFn: async () => {
      const [
        prescricoes,
        enfChecagens,
        enfSinais,
        enfAnotacoes,
        ssAtendimentos,
        ssEstudos,
        ssVisitas,
        ssEncaminhamentos,
        toSessoes,
        toAvaliacoes,
        toGrupos,
        recAcolhimentos,
        visitas,
        contencoes,
        alertasSentinela,
        restricoesVisita,
        agendaInternacoes,
      ] = await Promise.all([
        safeList("PrescricaoPaciente"),
        safeList("EnfermagemChecagem"),
        safeList("EnfermagemSinalVital"),
        safeList("EnfermagemAnotacao"),
        safeList("SSAtendimento"),
        safeList("SSEstudoSocial"),
        safeList("SSVisita"),
        safeList("SSEncaminhamento"),
        safeList("TOSessao"),
        safeList("TOAvaliacao"),
        safeList("TOGrupoSessao"),
        safeList("RecepcaoAtendimento"),
        safeList("Visita"),
        safeList("ProtocoloContencao"),
        safeList("AlertaRiscoPaciente"),
        safeList("RestricaoVisita"),
        safeList("AgendaInternacao"),
      ]);

      return {
        prescricoes,
        enfChecagens,
        enfSinais,
        enfAnotacoes,
        ssAtendimentos,
        ssEstudos,
        ssVisitas,
        ssEncaminhamentos,
        toSessoes,
        toAvaliacoes,
        toGrupos,
        recAcolhimentos,
        visitas,
        contencoes,
        alertasSentinela,
        restricoesVisita,
        agendaInternacoes,
      };
    },
  });

  const atualizarTudo = () => {
    refetchAlas();
    refetchPac();
    refetchAltas();
    refetchProd();
  };

  const atualizando = fetchAlas || fetchPac || fetchProd;

  const metricas = useMemo(() => {
    const agoraMs = Date.now();
    const limiteMs = agoraMs - periodoAtual.dias * 86400000;

    const pacientesAtivos = pacientes.filter(
      (p) => String(p?.status || "Ativo").trim() !== "Alta"
    );

    // 1) Taxa de Ocupação por Ala + TMP por Ala
    const ocupacaoPorAla = alas.map((ala) => {
      const totalLeitos = Math.max(0, Number(ala.leitos) || 0);
      const pacsAla = pacientesAtivos.filter((p) => pacienteNaAla(p, ala));
      const ocupados = pacsAla.length;
      const livres = Math.max(0, totalLeitos - ocupados);
      const taxa = totalLeitos > 0 ? Math.round((ocupados / totalLeitos) * 100) : 0;

      // TMP dos pacientes ativos na ala
      const permanencias = pacsAla
        .map((p) =>
          diasEntre(p.dataInternacao || p.data_internacao || p.created_at, null)
        )
        .filter((d) => d !== null);
      const tmpAla =
        permanencias.length > 0
          ? Number(
              (
                permanencias.reduce((acc, d) => acc + d, 0) / permanencias.length
              ).toFixed(1)
            )
          : 0;

      // Altas programadas ativas nessa ala
      const altasProgAla = nirAltas.filter(
        (a) =>
          !["Liberado Portaria", "Concluída", "Cancelada"].includes(
            String(a.status || "")
          ) &&
          String(a.ala_nome || "").trim() === String(ala.nome || "").trim()
      ).length;

      return {
        id: ala.id,
        nome: ala.nome,
        totalLeitos,
        ocupados,
        livres,
        taxa,
        tmpAla,
        altasProgAla,
      };
    });

    const totalLeitosHospital = ocupacaoPorAla.reduce(
      (acc, a) => acc + a.totalLeitos,
      0
    );
    const totalOcupadosHospital =
      ocupacaoPorAla.reduce((acc, a) => acc + a.ocupados, 0) ||
      pacientesAtivos.length;
    const taxaOcupacaoGlobal =
      totalLeitosHospital > 0
        ? Number(((totalOcupadosHospital / totalLeitosHospital) * 100).toFixed(1))
        : 0;

    // 2) Tempo Médio de Permanência (TMP Global — pacientes ativos + altas do período)
    const amostrasTMP = [];
    for (const p of pacientes) {
      const ini = p.dataInternacao || p.data_internacao || p.created_at;
      const ehAlta = String(p.status || "").trim() === "Alta";
      if (!ehAlta) {
        const d = diasEntre(ini, null);
        if (d !== null) amostrasTMP.push(d);
      } else if (dentroPeriodo(p.dataAlta || p.updated_at, limiteMs)) {
        const d = diasEntre(ini, p.dataAlta || p.updated_at);
        if (d !== null) amostrasTMP.push(d);
      }
    }
    const tmpGlobal =
      amostrasTMP.length > 0
        ? Number(
            (amostrasTMP.reduce((acc, v) => acc + v, 0) / amostrasTMP.length).toFixed(1)
          )
        : 0;

    // 3) Taxa de Reinternação em 30 dias
    // Detecta pacientes com mesmo CPF/prontuário/nome normalizado com >1 internação
    // ou reinternação dentro de 30 dias após dataAlta
    const gruposPaciente = new Map();
    for (const p of pacientes) {
      const chave = String(
        p.cpf || p.prontuario || p.nome || p.id || ""
      )
        .trim()
        .toLowerCase();
      if (!chave) continue;
      if (!gruposPaciente.has(chave)) gruposPaciente.set(chave, []);
      gruposPaciente.get(chave).push(p);
    }

    let reinternacoes30d = 0;
    for (const [, registros] of gruposPaciente.entries()) {
      if (registros.length < 2) continue;
      const ordenados = [...registros].sort((a, b) => {
        const da = new Date(a.dataInternacao || a.data_internacao || a.created_at || 0).getTime();
        const dbTime = new Date(b.dataInternacao || b.data_internacao || b.created_at || 0).getTime();
        return da - dbTime;
      });
      for (let i = 1; i < ordenados.length; i++) {
        const anterior = ordenados[i - 1];
        const atual = ordenados[i];
        const dataAltaAnt = anterior.dataAlta || anterior.updated_at;
        const dataNovaInt = atual.dataInternacao || atual.data_internacao || atual.created_at;
        const intervalo = diasEntre(dataAltaAnt, dataNovaInt);
        if (
          intervalo !== null &&
          intervalo <= 30 &&
          dentroPeriodo(dataNovaInt, limiteMs)
        ) {
          reinternacoes30d += 1;
        }
      }
    }
    const admissoesPeriodo = pacientes.filter((p) =>
      dentroPeriodo(p.dataInternacao || p.data_internacao || p.created_at, limiteMs)
    ).length;
    const baseReinternacao = Math.max(admissoesPeriodo, pacientesAtivos.length, 1);
    const taxaReinternacao30d = Number(
      ((reinternacoes30d / baseReinternacao) * 100).toFixed(1)
    );

    // 4) Altas no período, Índice de Evasão e Distribuição por Tipo de Alta
    const altasPeriodo = nirAltas.filter(
      (a) =>
        a.status !== "Cancelada" &&
        dentroPeriodo(a.data_prevista || a.created_at, limiteMs)
    );
    const evasoesPeriodo = altasPeriodo.filter((a) =>
      String(a.tipo || "").toLowerCase().includes("evas")
    ).length;
    const indiceEvasao =
      altasPeriodo.length > 0
        ? Number(((evasoesPeriodo / altasPeriodo.length) * 100).toFixed(1))
        : 0;

    const altasProgramadasAtivas = nirAltas.filter(
      (a) =>
        !["Liberado Portaria", "Concluída", "Cancelada"].includes(
          String(a.status || "")
        )
    );
    const altasJudiciaisAtivas = altasProgramadasAtivas.filter((a) =>
      String(a.tipo || "").toLowerCase().includes("judicial")
    ).length;

    const mapaTiposAlta = new Map();
    for (const a of altasPeriodo) {
      const meta = getTipoAltaMeta(a.tipo);
      const nome = meta.short;
      mapaTiposAlta.set(nome, (mapaTiposAlta.get(nome) || 0) + 1);
    }
    const distribuicaoAltas = Array.from(mapaTiposAlta.entries())
      .map(([tipo, quantidade]) => ({ tipo, quantidade }))
      .sort((a, b) => b.quantidade - a.quantidade);

    // 5) Produtividade por Equipe no período
    const pr = produtividadeRaw || {};
    const contar = (lista, camposData = ["created_at", "data"]) =>
      (lista || []).filter((item) => {
        for (const c of camposData) {
          if (item?.[c]) return dentroPeriodo(item[c], limiteMs);
        }
        return false;
      }).length;

    const prodMedico =
      contar(pr.prescricoes, ["created_at", "data_inicio"]) +
      altasPeriodo.filter((a) => a.origem_registro === "Médico").length;
    const prodEnfermagem =
      contar(pr.enfChecagens, ["data_hora", "created_at"]) +
      contar(pr.enfSinais, ["data_hora", "created_at"]) +
      contar(pr.enfAnotacoes, ["data_hora", "created_at"]);
    const prodServicoSocial =
      contar(pr.ssAtendimentos, ["data", "created_at"]) +
      contar(pr.ssEstudos, ["data", "created_at"]) +
      contar(pr.ssVisitas, ["data", "created_at"]) +
      contar(pr.ssEncaminhamentos, ["data", "created_at"]);
    const prodTO =
      contar(pr.toSessoes, ["data", "created_at"]) +
      contar(pr.toAvaliacoes, ["data", "created_at"]) +
      contar(pr.toGrupos, ["data", "created_at"]);
    const prodRecepcao =
      contar(pr.recAcolhimentos, ["data_chegada", "created_at"]) +
      contar(pr.visitas, ["dataHoraEntrada", "created_at"]);

    const produtividadeEquipes = [
      {
        equipe: "Médico",
        total: prodMedico,
        detalhe: `${contar(pr.prescricoes, ["created_at", "data_inicio"])} prescrições · ${altasPeriodo.filter((a) => a.origem_registro === "Médico").length} altas`,
      },
      {
        equipe: "Enfermagem",
        total: prodEnfermagem,
        detalhe: `${contar(pr.enfChecagens, ["data_hora", "created_at"])} checagens · ${contar(pr.enfSinais, ["data_hora", "created_at"])} sinais · ${contar(pr.enfAnotacoes, ["data_hora", "created_at"])} anotações`,
      },
      {
        equipe: "Serviço Social",
        total: prodServicoSocial,
        detalhe: `${contar(pr.ssAtendimentos, ["data", "created_at"])} atend. · ${contar(pr.ssEstudos, ["data", "created_at"])} estudos · ${contar(pr.ssVisitas, ["data", "created_at"]) + contar(pr.ssEncaminhamentos, ["data", "created_at"])} vis./encam.`,
      },
      {
        equipe: "Terapia Ocup.",
        total: prodTO,
        detalhe: `${contar(pr.toSessoes, ["data", "created_at"])} sessões · ${contar(pr.toAvaliacoes, ["data", "created_at"])} aval. · ${contar(pr.toGrupos, ["data", "created_at"])} grupos`,
      },
      {
        equipe: "Recepção",
        total: prodRecepcao,
        detalhe: `${contar(pr.recAcolhimentos, ["data_chegada", "created_at"])} acolhimentos · ${contar(pr.visitas, ["dataHoraEntrada", "created_at"])} visitas`,
      },
    ];

    const totalProducao = produtividadeEquipes.reduce(
      (acc, e) => acc + e.total,
      0
    );

    // 6) Segurança Assistencial no período
    const seguranca = {
      contencoesPeriodo: contar(pr.contencoes, ["data_inicio", "created_at"]),
      alertasSentinelaAtivos: (pr.alertasSentinela || []).filter(
        (a) => a.ativo !== false && String(a.status || "Ativo") !== "Resolvido"
      ).length,
      restricoesVisitaAtivas: (pr.restricoesVisita || []).filter(
        (r) => r.ativo !== false
      ).length,
      internacoesAgendadasPeriodo: (pr.agendaInternacoes || [])
        .filter(
          (ag) =>
            ag.status !== "Cancelada" &&
            dentroPeriodo(ag.data_internacao || ag.created_at, limiteMs)
        )
        .reduce((acc, ag) => acc + Math.max(1, Number(ag.quantidade) || 1), 0),
    };

    return {
      ocupacaoPorAla,
      totalLeitosHospital,
      totalOcupadosHospital,
      taxaOcupacaoGlobal,
      tmpGlobal,
      reinternacoes30d,
      taxaReinternacao30d,
      altasPeriodoCount: altasPeriodo.length,
      evasoesPeriodo,
      indiceEvasao,
      altasProgramadasCount: altasProgramadasAtivas.length,
      altasJudiciaisAtivas,
      distribuicaoAltas,
      produtividadeEquipes,
      totalProducao,
      seguranca,
    };
  }, [alas, pacientes, nirAltas, produtividadeRaw, periodoAtual]);

  const corBarraOcupacao = (taxa) => {
    if (taxa >= 95) return "#dc2626";
    if (taxa >= 80) return "#d97706";
    return "#2563eb";
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho exclusivo de impressão */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4 text-center">
        <div className="text-xs font-bold uppercase text-slate-600">
          Governo do Estado de São Paulo · Secretaria de Estado da Saúde
        </div>
        <div className="text-base font-extrabold uppercase">
          CAIS Clemente Ferreira de Lins — Relatório de Indicadores Hospitalares
        </div>
        <div className="text-xs text-slate-600">
          Período analisado: Últimos {periodoAtual.label} · Emitido em{" "}
          {new Date().toLocaleDateString("pt-BR")}
        </div>
      </div>

      {/* Barra de controles */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-blue-600" />
            Painel de Indicadores Hospitalares
          </h2>
          <p className="text-sm text-slate-500">
            Ocupação por Ala, Tempo Médio de Permanência (TMP), reinternação em
            30 dias, índice de evasão e produtividade multiprofissional.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-slate-200 bg-white p-1">
            {PERIODOS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriodoId(p.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  periodoId === p.id
                    ? "bg-blue-600 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={atualizarTudo}
            disabled={atualizando}
          >
            <RefreshCw
              className={`w-4 h-4 mr-1.5 ${atualizando ? "animate-spin" : ""}`}
            />
            Atualizar
          </Button>

          <Button
            size="sm"
            className="bg-blue-600 hover:bg-blue-700 text-white"
            onClick={() => window.print()}
          >
            <Printer className="w-4 h-4 mr-1.5" />
            Imprimir Relatório
          </Button>
        </div>
      </div>

      {/* 6 KPIs Executivos */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <Card className="p-4 border-l-4 border-l-blue-600">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Ocupação Global</span>
            <BedDouble className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {metricas.taxaOcupacaoGlobal}%
          </div>
          <div className="text-[11px] text-slate-500">
            {metricas.totalOcupadosHospital} de {metricas.totalLeitosHospital}{" "}
            leitos
          </div>
        </Card>

        <Card className="p-4 border-l-4 border-l-sky-500">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>TMP Médio</span>
            <Clock className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {metricas.tmpGlobal}d
          </div>
          <div className="text-[11px] text-slate-500">
            Tempo médio de permanência
          </div>
        </Card>

        <Card className="p-4 border-l-4 border-l-amber-500">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Reinternação 30d</span>
            <RotateCcw className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {metricas.taxaReinternacao30d}%
          </div>
          <div className="text-[11px] text-slate-500">
            {metricas.reinternacoes30d} retorno(s) ≤ 30 dias
          </div>
        </Card>

        <Card className="p-4 border-l-4 border-l-red-500">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Índice de Evasão</span>
            <AlertTriangle className="w-4 h-4 text-red-600" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-red-700">
            {metricas.indiceEvasao}%
          </div>
          <div className="text-[11px] text-slate-500">
            {metricas.evasoesPeriodo} de {metricas.altasPeriodoCount} alta(s)
          </div>
        </Card>

        <Card className="p-4 border-l-4 border-l-emerald-500">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Altas Programadas</span>
            <CalendarClock className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-emerald-700">
            {metricas.altasProgramadasCount}
          </div>
          <div className="text-[11px] text-slate-500">
            {metricas.altasJudiciaisAtivas} judicial(is) ativa(s)
          </div>
        </Card>

        <Card className="p-4 border-l-4 border-l-slate-600">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Produção Equipe</span>
            <Activity className="w-4 h-4 text-slate-600" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {metricas.totalProducao.toLocaleString("pt-BR")}
          </div>
          <div className="text-[11px] text-slate-500">
            Registros em {periodoAtual.label}
          </div>
        </Card>
      </div>

      {/* Linha 1: Taxa de Ocupação por Ala (Gráfico + Tabela) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card className="xl:col-span-6 p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-1">
            Taxa de Ocupação por Ala (%)
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Azul: normal (&lt;80%) · Âmbar: atenção (80–94%) · Vermelho: lotação
            crítica (≥95%)
          </p>

          {metricas.ocupacaoPorAla.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Nenhuma Ala cadastrada no sistema.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={metricas.ocupacaoPorAla}
                  margin={{ top: 8, right: 12, left: -12, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="nome"
                    tick={{ fontSize: 11, fill: "#475569" }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fontSize: 11, fill: "#475569" }}
                  />
                  <Tooltip
                    formatter={(val, _name, props) => [
                      `${val}% (${props.payload.ocupados}/${props.payload.totalLeitos} leitos)`,
                      "Ocupação",
                    ]}
                  />
                  <Bar dataKey="taxa" radius={[6, 6, 0, 0]} maxBarSize={44}>
                    {metricas.ocupacaoPorAla.map((entry) => (
                      <Cell
                        key={entry.id}
                        fill={corBarraOcupacao(entry.taxa)}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="xl:col-span-6 p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            Detalhamento por Ala (Leitos, Ocupação &amp; TMP)
          </h3>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ala</TableHead>
                  <TableHead className="text-center">Ocup. / Total</TableHead>
                  <TableHead className="text-center">Livres</TableHead>
                  <TableHead className="text-center">Taxa</TableHead>
                  <TableHead className="text-center">TMP</TableHead>
                  <TableHead className="text-center">Altas Prog.</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {metricas.ocupacaoPorAla.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="text-center text-xs text-slate-400 py-8"
                    >
                      Sem Alas cadastradas.
                    </TableCell>
                  </TableRow>
                ) : (
                  metricas.ocupacaoPorAla.map((ala) => (
                    <TableRow key={ala.id}>
                      <TableCell className="font-semibold text-xs text-slate-900">
                        {ala.nome}
                      </TableCell>
                      <TableCell className="text-center text-xs font-mono">
                        {ala.ocupados} / {ala.totalLeitos}
                      </TableCell>
                      <TableCell className="text-center text-xs font-semibold text-emerald-700">
                        {ala.livres}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={`text-[11px] font-bold ${
                            ala.taxa >= 95
                              ? "bg-red-100 text-red-800 border-red-200"
                              : ala.taxa >= 80
                              ? "bg-amber-100 text-amber-800 border-amber-200"
                              : "bg-blue-100 text-blue-800 border-blue-200"
                          }`}
                        >
                          {ala.taxa}%
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center text-xs text-slate-700">
                        {ala.tmpAla}d
                      </TableCell>
                      <TableCell className="text-center text-xs font-semibold text-blue-700">
                        {ala.altasProgAla}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      </div>

      {/* Linha 2: Produtividade por Equipe + Distribuição de Altas & Segurança */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card className="xl:col-span-7 p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-blue-600" />
                Produtividade por Equipe (Últimos {periodoAtual.label})
              </h3>
              <p className="text-xs text-slate-500">
                Consolidado de registros clínicos, assistenciais e de portaria.
              </p>
            </div>
          </div>

          <div className="h-56 mb-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={metricas.produtividadeEquipes}
                margin={{ top: 8, right: 12, left: -12, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="equipe"
                  tick={{ fontSize: 11, fill: "#475569" }}
                />
                <YAxis tick={{ fontSize: 11, fill: "#475569" }} />
                <Tooltip />
                <Bar
                  dataKey="total"
                  name="Registros"
                  fill="#2563eb"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={44}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-2">
            {metricas.produtividadeEquipes.map((eq) => (
              <div
                key={eq.equipe}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-100 text-xs"
              >
                <div>
                  <span className="font-bold text-slate-900">{eq.equipe}</span>
                  <span className="ml-2 text-slate-500">{eq.detalhe}</span>
                </div>
                <Badge className="bg-blue-600 text-white font-bold">
                  {eq.total.toLocaleString("pt-BR")}
                </Badge>
              </div>
            ))}
          </div>
        </Card>

        <div className="xl:col-span-5 space-y-5">
          {/* Distribuição de Altas */}
          <Card className="p-5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 mb-3">
              <DoorOpen className="w-4 h-4 text-blue-600" />
              Distribuição por Tipo de Alta ({periodoAtual.label})
            </h3>
            {metricas.distribuicaoAltas.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                Nenhuma alta registrada no período selecionado.
              </div>
            ) : (
              <div className="space-y-2">
                {metricas.distribuicaoAltas.map((item) => {
                  const pct =
                    metricas.altasPeriodoCount > 0
                      ? Math.round(
                          (item.quantidade / metricas.altasPeriodoCount) * 100
                        )
                      : 0;
                  return (
                    <div key={item.tipo} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">
                          {item.tipo}
                        </span>
                        <span className="text-slate-600 font-mono">
                          {item.quantidade} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            item.tipo === "Evasão"
                              ? "bg-red-500"
                              : item.tipo === "Judicial"
                              ? "bg-amber-500"
                              : "bg-blue-600"
                          }`}
                          style={{ width: `${Math.max(pct, 4)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Segurança Assistencial & Fluxo */}
          <Card className="p-5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 mb-3">
              <ShieldAlert className="w-4 h-4 text-blue-600" />
              Segurança Assistencial &amp; Fluxo
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">
                  Contenções ({periodoAtual.label})
                </div>
                <div className="text-xl font-extrabold text-slate-900 mt-0.5">
                  {metricas.seguranca.contencoesPeriodo}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">
                  Alertas Sentinela Ativos
                </div>
                <div className="text-xl font-extrabold text-red-700 mt-0.5">
                  {metricas.seguranca.alertasSentinelaAtivos}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">
                  Restrições de Visita
                </div>
                <div className="text-xl font-extrabold text-amber-700 mt-0.5">
                  {metricas.seguranca.restricoesVisitaAtivas}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">
                  Internações Agendadas
                </div>
                <div className="text-xl font-extrabold text-blue-700 mt-0.5">
                  {metricas.seguranca.internacoesAgendadasPeriodo}
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

