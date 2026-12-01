import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/db";
import { normalizeSearch } from "@/utils/searchUtils";
import {
  getReceitaHeaderConfig,
  getReceitaLogoSrc,
} from "@/utils/receitaConfig";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CheckCircle2,
  Clock,
  Download,
  Printer,
  Search,
  Timer,
  TrendingUp,
  XCircle,
} from "lucide-react";

function hojeISO() {
  return new Date().toISOString().slice(0, 10);
}

function diasAtrasISO(dias) {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  return d.toISOString().slice(0, 10);
}

function diffMinutos(inicioIso, fimIso) {
  if (!inicioIso || !fimIso) return null;
  const a = new Date(inicioIso).getTime();
  const b = new Date(fimIso).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return null;
  return Math.round((b - a) / 60000);
}

function fmtDuracao(minutos) {
  if (minutos === null || minutos === undefined) return "—";
  if (minutos < 60) return `${minutos} min`;
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return m > 0 ? `${h}h ${m}min` : `${h}h`;
}

function fmtHora(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function fmtData(iso) {
  if (!iso) return "—";
  const d = String(iso).slice(0, 10).split("-");
  if (d.length !== 3) return String(iso);
  return `${d[2]}/${d[1]}/${d[0]}`;
}

function mediaDe(valores) {
  const validos = valores.filter((v) => typeof v === "number" && !Number.isNaN(v));
  if (validos.length === 0) return null;
  return Math.round(validos.reduce((acc, v) => acc + v, 0) / validos.length);
}

export default function RecepcaoRelatorioTab({ usuario = {} }) {
  const [periodo, setPeriodo] = useState("7d");
  const [dataInicio, setDataInicio] = useState(() => diasAtrasISO(7));
  const [dataFim, setDataFim] = useState(() => hojeISO());
  const [desfechoFiltro, setDesfechoFiltro] = useState("todos");
  const [busca, setBusca] = useState("");
  const [printOpen, setPrintOpen] = useState(false);

  const { data: atendimentos = [] } = useQuery({
    queryKey: ["recepcao-atendimentos"],
    queryFn: async () => {
      try {
        const list = await db.entities.RecepcaoAtendimento.list("-hora_chegada");
        return Array.isArray(list) ? list : [];
      } catch {
        try {
          const list = await db.entities.RecepcaoAtendimento.list();
          return Array.isArray(list) ? list : [];
        } catch {
          return [];
        }
      }
    },
    refetchInterval: 10000,
  });

  const aplicarPeriodo = (p) => {
    setPeriodo(p);
    const hoje = hojeISO();
    setDataFim(hoje);
    if (p === "hoje") setDataInicio(hoje);
    else if (p === "7d") setDataInicio(diasAtrasISO(7));
    else if (p === "30d") setDataInicio(diasAtrasISO(30));
  };

  const registros = useMemo(() => {
    const termo = normalizeSearch(busca);
    return (atendimentos || [])
      .filter((a) => !a.deleted_at)
      .filter((a) => ["Internado", "Recusado", "Liberado"].includes(a.status))
      .filter((a) => {
        const dia = String(a.hora_chegada || a.created_at || "").slice(0, 10);
        if (dataInicio && dia < dataInicio) return false;
        if (dataFim && dia > dataFim) return false;
        if (desfechoFiltro !== "todos" && a.status !== desfechoFiltro) return false;
        if (!termo) return true;
        return [
          a.codigo_atendimento,
          a.paciente_nome,
          a.prontuario_liberado,
          a.origem_chegada,
          a.ala_nome,
          a.motivo_desfecho,
        ].some((c) => normalizeSearch(c).includes(termo));
      })
      .map((a) => ({
        ...a,
        minRecepcao: diffMinutos(a.hora_chegada, a.hora_encaminhado_nir),
        minEsperaNir: diffMinutos(a.hora_encaminhado_nir, a.hora_inicio_nir),
        minConsultaNir: diffMinutos(a.hora_inicio_nir, a.hora_fim_nir),
        minTotal: diffMinutos(a.hora_chegada, a.hora_fim_nir),
      }))
      .sort((a, b) =>
        String(b.hora_chegada || b.created_at || "").localeCompare(
          String(a.hora_chegada || a.created_at || "")
        )
      );
  }, [atendimentos, dataInicio, dataFim, desfechoFiltro, busca]);

  const resumo = useMemo(() => {
    const internados = registros.filter((r) => r.status === "Internado").length;
    const recusados = registros.filter((r) => r.status === "Recusado").length;
    const liberados = registros.filter((r) => r.status === "Liberado").length;
    return {
      total: registros.length,
      internados,
      recusados,
      liberados,
      taxaInternacao: registros.length
        ? Math.round((internados / registros.length) * 100)
        : 0,
      mediaRecepcao: mediaDe(registros.map((r) => r.minRecepcao)),
      mediaEsperaNir: mediaDe(registros.map((r) => r.minEsperaNir)),
      mediaConsultaNir: mediaDe(registros.map((r) => r.minConsultaNir)),
      mediaTotal: mediaDe(registros.map((r) => r.minTotal)),
    };
  }, [registros]);

  const exportarCsv = () => {
    const headers = [
      "Data",
      "Atendimento",
      "Paciente",
      "Prontuario",
      "Origem",
      "Hora Chegada",
      "Enviado NIR",
      "Inicio NIR",
      "Decisao / Fim",
      "Tempo Recepcao (min)",
      "Espera NIR (min)",
      "Consulta NIR (min)",
      "Tempo Total (min)",
      "Desfecho",
      "Ala / Leito / Motivo",
    ];
    const rows = registros.map((r) => [
      fmtData(r.hora_chegada || r.created_at),
      r.codigo_atendimento || "",
      r.paciente_nome || "",
      r.prontuario_liberado || "Nao gerado",
      r.origem_chegada || "",
      fmtHora(r.hora_chegada),
      fmtHora(r.hora_encaminhado_nir),
      fmtHora(r.hora_inicio_nir),
      fmtHora(r.hora_fim_nir),
      r.minRecepcao ?? "",
      r.minEsperaNir ?? "",
      r.minConsultaNir ?? "",
      r.minTotal ?? "",
      r.status || "",
      r.status === "Internado"
        ? `${r.ala_nome || ""}${r.leito ? ` / Leito ${r.leito}` : ""}`
        : r.motivo_desfecho || "",
    ]);
    const csv =
      "\uFEFF" +
      [headers, ...rows]
        .map((line) =>
          line.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")
        )
        .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `relatorio-tempos-recepcao-nir-${dataInicio}-a-${dataFim}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* KPIs de Tempos Médios */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="rounded-2xl border-slate-200/80 p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Finalizados no período
            </p>
            <p className="mt-1 text-2xl font-black text-slate-900">
              {resumo.total}
            </p>
            <p className="text-[10.5px] text-slate-500 mt-0.5">
              {resumo.internados} admit. ({resumo.taxaInternacao}%) ·{" "}
              {resumo.recusados} rec.
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <TrendingUp className="h-5 w-5" />
          </div>
        </Card>

        <Card className="rounded-2xl border-slate-200/80 p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Média Recepção → NIR
            </p>
            <p className="mt-1 text-2xl font-black text-slate-900">
              {fmtDuracao(resumo.mediaRecepcao)}
            </p>
            <p className="text-[10.5px] text-slate-500 mt-0.5">
              Pré-cadastro e xerox
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Clock className="h-5 w-5" />
          </div>
        </Card>

        <Card className="rounded-2xl border-slate-200/80 p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Média Espera pelo NIR
            </p>
            <p className="mt-1 text-2xl font-black text-slate-900">
              {fmtDuracao(resumo.mediaEsperaNir)}
            </p>
            <p className="text-[10.5px] text-slate-500 mt-0.5">
              Envio até chamar
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <Timer className="h-5 w-5" />
          </div>
        </Card>

        <Card className="rounded-2xl border-slate-200/80 p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Média Consulta NIR
            </p>
            <p className="mt-1 text-2xl font-black text-slate-900">
              {fmtDuracao(resumo.mediaConsultaNir)}
            </p>
            <p className="text-[10.5px] text-slate-500 mt-0.5">
              Equipe + Médico NIR
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-5 w-5" />
          </div>
        </Card>

        <Card className="rounded-2xl border-slate-200/80 p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Tempo Médio Total
            </p>
            <p className="mt-1 text-2xl font-black text-blue-700">
              {fmtDuracao(resumo.mediaTotal)}
            </p>
            <p className="text-[10.5px] text-slate-500 mt-0.5">
              Chegada → Admissão/Recusa
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Timer className="h-5 w-5" />
          </div>
        </Card>
      </div>

      {/* Filtros e Tabela */}
      <Card className="rounded-2xl border-slate-200/80 p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Relatório de Tempos — Chegada → NIR → Admissão / Recusa
            </h2>
            <p className="text-xs text-slate-500">
              Acompanhamento completo do tempo de atendimento desde a chegada na Recepção até a decisão do médico/equipe do NIR.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={exportarCsv}
              disabled={registros.length === 0}
              className="gap-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" /> Exportar CSV
            </Button>
            <Button
              size="sm"
              onClick={() => setPrintOpen(true)}
              className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700 text-xs"
            >
              <Printer className="h-3.5 w-3.5" /> Imprimir A4
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "hoje", label: "Hoje" },
            { id: "7d", label: "7 dias" },
            { id: "30d", label: "30 dias" },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => aplicarPeriodo(p.id)}
              className={
                periodo === p.id
                  ? "rounded-xl bg-blue-600 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                  : "rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              }
            >
              {p.label}
            </button>
          ))}
          <Input
            type="date"
            value={dataInicio}
            onChange={(e) => {
              setPeriodo("custom");
              setDataInicio(e.target.value);
            }}
            className="h-8 w-36 text-xs"
          />
          <span className="text-xs text-slate-400">até</span>
          <Input
            type="date"
            value={dataFim}
            onChange={(e) => {
              setPeriodo("custom");
              setDataFim(e.target.value);
            }}
            className="h-8 w-36 text-xs"
          />

          <div className="flex flex-wrap gap-1 ml-auto">
            {[
              { id: "todos", label: "Todos" },
              { id: "Internado", label: "Admitidos" },
              { id: "Recusado", label: "Recusados" },
              { id: "Liberado", label: "Liberados" },
            ].map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDesfechoFiltro(d.id)}
                className={
                  desfechoFiltro === d.id
                    ? "rounded-xl bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                    : "rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                }
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Filtrar paciente, prontuário, ala ou motivo..."
            className="h-8 pl-8 text-xs"
          />
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data / Paciente</TableHead>
                <TableHead>Horários (Cheg · Env · NIR · Fim)</TableHead>
                <TableHead>Recepção</TableHead>
                <TableHead>Espera NIR</TableHead>
                <TableHead>Consulta NIR</TableHead>
                <TableHead>Tempo Total</TableHead>
                <TableHead>Desfecho</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {registros.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="text-xs">
                    <div className="font-bold text-slate-900">
                      {r.paciente_nome}
                    </div>
                    <div className="text-[10.5px] text-slate-500">
                      {fmtData(r.hora_chegada || r.created_at)} ·{" "}
                      {r.codigo_atendimento}
                      {r.prontuario_liberado
                        ? ` · Pront. ${r.prontuario_liberado}`
                        : ""}
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-[11px] text-slate-700 whitespace-nowrap">
                    {fmtHora(r.hora_chegada)} → {fmtHora(r.hora_encaminhado_nir)} →{" "}
                    {fmtHora(r.hora_inicio_nir)} → {fmtHora(r.hora_fim_nir)}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-slate-700">
                    {fmtDuracao(r.minRecepcao)}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-amber-700 font-semibold">
                    {fmtDuracao(r.minEsperaNir)}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-emerald-700 font-semibold">
                    {fmtDuracao(r.minConsultaNir)}
                  </TableCell>
                  <TableCell className="font-mono text-xs font-black text-blue-700">
                    {fmtDuracao(r.minTotal)}
                  </TableCell>
                  <TableCell className="text-xs">
                    <Badge
                      variant="outline"
                      className={
                        r.status === "Internado"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : r.status === "Recusado"
                          ? "bg-rose-50 text-rose-700 border-rose-200"
                          : "bg-slate-100 text-slate-700 border-slate-200"
                      }
                    >
                      {r.status === "Internado" ? (
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                      ) : r.status === "Recusado" ? (
                        <XCircle className="mr-1 h-3 w-3" />
                      ) : null}
                      {r.status}
                    </Badge>
                    {r.status === "Internado" && r.ala_nome && (
                      <div className="mt-0.5 text-[10.5px] text-emerald-700 font-semibold">
                        {r.ala_nome}
                        {r.leito ? ` · Leito ${r.leito}` : ""}
                      </div>
                    )}
                    {r.status !== "Internado" && r.motivo_desfecho && (
                      <div className="mt-0.5 max-w-[200px] truncate text-[10.5px] text-slate-500">
                        {r.motivo_desfecho}
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {registros.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-8 text-center text-xs text-slate-500"
                  >
                    Nenhum atendimento finalizado no período selecionado.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Modal Impressão Relatório A4 */}
      <Dialog open={printOpen} onOpenChange={setPrintOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden rounded-2xl">
          <style>{`
            @media print {
              body * { visibility: hidden !important; }
              #recepcao-relatorio-tempos-print, #recepcao-relatorio-tempos-print * { visibility: visible !important; }
              #recepcao-relatorio-tempos-print {
                position: fixed !important; inset: 0 !important; width: 100% !important;
                margin: 0 !important; padding: 18px !important; background: #fff !important;
                box-shadow: none !important; border: none !important;
                -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
              }
            }
          `}</style>
          <DialogHeader className="flex flex-row items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div>
              <DialogTitle className="text-base font-black text-slate-900">
                Relatório de Tempos — Recepção ⇄ NIR (A4)
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Período: {fmtData(dataInicio)} até {fmtData(dataFim)} ·{" "}
                {registros.length} atendimento(s)
              </DialogDescription>
            </div>
            <div className="pr-6">
              <Button
                type="button"
                onClick={() => window.print()}
                className="h-9 gap-1.5 rounded-xl bg-blue-600 text-xs font-bold text-white hover:bg-blue-700"
              >
                <Printer className="h-4 w-4" /> Imprimir (A4)
              </Button>
            </div>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto bg-slate-50 p-5">
            {(() => {
              const cfg = getReceitaHeaderConfig();
              const logo = getReceitaLogoSrc(cfg);
              return (
                <div
                  id="recepcao-relatorio-tempos-print"
                  className="mx-auto max-w-[820px] space-y-4 rounded-xl border border-slate-200 bg-white p-7 text-slate-900"
                >
                  <div className="flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={logo}
                        alt="Brasão Oficial"
                        className="h-14 w-auto max-w-[130px] object-contain"
                      />
                      <div className="space-y-0.5">
                        <p className="text-[11px] font-black uppercase">
                          {cfg.governo}
                        </p>
                        <p className="text-[10px] font-bold uppercase text-slate-700">
                          {cfg.secretaria}
                        </p>
                        <p className="text-sm font-black uppercase">
                          {cfg.unidade}
                        </p>
                        <p className="text-[9.5px] text-slate-600">
                          CNES: {cfg.cnes} · {cfg.endereco}
                        </p>
                      </div>
                    </div>
                    <div className="border-l border-slate-300 pl-3 text-right">
                      <span className="inline-block rounded border-2 border-slate-900 px-2 py-0.5 text-[10px] font-black uppercase">
                        TEMPOS RECEPÇÃO / NIR
                      </span>
                      <p className="mt-1 text-[11px] font-mono font-bold">
                        {fmtData(dataInicio)} a {fmtData(dataFim)}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-2 rounded-lg border border-slate-300 bg-slate-50 p-3 text-center text-xs">
                    <div>
                      <span className="block text-[9px] font-bold uppercase text-slate-500">
                        Total
                      </span>
                      <strong className="text-sm font-black">
                        {resumo.total} ({resumo.internados} admit.)
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[9px] font-bold uppercase text-slate-500">
                        Média Recepção
                      </span>
                      <strong className="text-sm font-black">
                        {fmtDuracao(resumo.mediaRecepcao)}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[9px] font-bold uppercase text-slate-500">
                        Média Espera NIR
                      </span>
                      <strong className="text-sm font-black">
                        {fmtDuracao(resumo.mediaEsperaNir)}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[9px] font-bold uppercase text-slate-500">
                        Média Consulta
                      </span>
                      <strong className="text-sm font-black">
                        {fmtDuracao(resumo.mediaConsultaNir)}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[9px] font-bold uppercase text-slate-500">
                        Média Total
                      </span>
                      <strong className="text-sm font-black">
                        {fmtDuracao(resumo.mediaTotal)}
                      </strong>
                    </div>
                  </div>

                  <table className="w-full border-collapse text-[10.5px]">
                    <thead>
                      <tr className="border-b-2 border-slate-800 text-left">
                        <th className="py-1.5">Data</th>
                        <th>Paciente / Prontuário</th>
                        <th>Cheg.</th>
                        <th>Env. NIR</th>
                        <th>Início</th>
                        <th>Fim</th>
                        <th>Consulta</th>
                        <th>Total</th>
                        <th>Desfecho</th>
                      </tr>
                    </thead>
                    <tbody>
                      {registros.map((r) => (
                        <tr key={r.id} className="border-b border-slate-200">
                          <td className="py-1 font-mono">
                            {fmtData(r.hora_chegada || r.created_at)}
                          </td>
                          <td className="font-semibold">
                            {r.paciente_nome}
                            {r.prontuario_liberado
                              ? ` (${r.prontuario_liberado})`
                              : ""}
                          </td>
                          <td className="font-mono">{fmtHora(r.hora_chegada)}</td>
                          <td className="font-mono">
                            {fmtHora(r.hora_encaminhado_nir)}
                          </td>
                          <td className="font-mono">
                            {fmtHora(r.hora_inicio_nir)}
                          </td>
                          <td className="font-mono">{fmtHora(r.hora_fim_nir)}</td>
                          <td className="font-mono">
                            {fmtDuracao(r.minConsultaNir)}
                          </td>
                          <td className="font-mono font-bold">
                            {fmtDuracao(r.minTotal)}
                          </td>
                          <td>
                            {r.status}
                            {r.status === "Internado" && r.ala_nome
                              ? ` (${r.ala_nome})`
                              : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="pt-8 text-center text-xs">
                    <div className="mx-auto w-72 border-t border-slate-900 pt-1.5">
                      <p className="font-bold">
                        {usuario?.nome || "Responsável pela Recepção"}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        Recepção · Emitido em{" "}
                        {new Date().toLocaleString("pt-BR")}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

