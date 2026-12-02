import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/db";
import { getActiveUser } from "@/utils/authUtils";
import { normalizeSearch } from "@/utils/searchUtils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  DoorOpen,
  Package,
  Pill,
  Search,
  ShieldCheck,
  Stethoscope,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { formatarContagemAlta, getTipoAltaMeta } from "@/utils/altaUtils";

function hojeISO() {
  return new Date().toISOString().slice(0, 10);
}

function fmtDate(value) {
  if (!value) return "—";
  const iso = String(value).slice(0, 10);
  const [ano, mes, dia] = iso.split("-");
  if (!ano || !mes || !dia) return String(value);
  return `${dia}/${mes}/${ano}`;
}

function daysAgo(isoDate) {
  if (!isoDate) return 999;
  const d = new Date(`${String(isoDate).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return 999;
  const today = new Date(`${hojeISO()}T00:00:00`);
  return Math.floor((today - d) / (1000 * 60 * 60 * 24));
}

export default function AltaSeguraTab({ origem = "Recepção" }) {
  const queryClient = useQueryClient();
  const usuario = getActiveUser();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState("pendentes"); // "pendentes" | "liberados" | "todos"
  const [processandoId, setProcessandoId] = useState(null);

  const { data: pacientes = [], isRefetching } = useQuery({
    queryKey: ["pacientes"],
    queryFn: () => db.entities.Paciente.list("nome"),
    refetchInterval: 20000,
  });

  const { data: nirAltas = [] } = useQuery({
    queryKey: ["nir_altas"],
    queryFn: () =>
      db.entities.NIRAlta ? db.entities.NIRAlta.list("-created_at") : [],
    refetchInterval: 20000,
  });

  const { data: prescricoes = [] } = useQuery({
    queryKey: ["prescricoes_paciente"],
    queryFn: () =>
      db.entities.PrescricaoPaciente
        ? db.entities.PrescricaoPaciente.list()
        : [],
    refetchInterval: 30000,
  });

  const { data: pertences = [] } = useQuery({
    queryKey: ["termos_pertences"],
    queryFn: () =>
      db.entities.TermoPertences
        ? db.entities.TermoPertences.list("-created_at")
        : [],
    refetchInterval: 20000,
  });

  const { data: notificacoesFarm = [] } = useQuery({
    queryKey: ["notificacoes_farmacia"],
    queryFn: () =>
      db.entities.NotificacaoFarmacia
        ? db.entities.NotificacaoFarmacia.list("-created_at")
        : [],
    refetchInterval: 30000,
  });

  const itensAlta = useMemo(() => {
    const mapa = new Map();

    // 1) Altas registradas no NIR (previstas, confirmadas, liberadas)
    nirAltas
      .filter((a) => !a.deleted_at)
      .forEach((alta) => {
        const pac = pacientes.find(
          (p) => String(p.id) === String(alta.paciente_id)
        );
        const key = String(alta.paciente_id || alta.id);
        if (!mapa.has(key)) {
          mapa.set(key, {
            key,
            pacienteId: alta.paciente_id || pac?.id || "",
            pacienteNome: alta.paciente_nome || pac?.nome || "Paciente",
            prontuario: pac?.prontuario || "",
            alaNome: pac?.alaNome || pac?.ala_nome || "",
            leito: pac?.leito || "",
            paciente: pac || null,
            alta,
            dataReferencia:
              alta.data_prevista ||
              pac?.dataAlta ||
              String(alta.created_at || "").slice(0, 10),
          });
        }
      });

    // 2) Pacientes marcados com status Alta nos últimos 7 dias sem registro NIRAlta
    pacientes
      .filter(
        (p) =>
          !p.deleted_at &&
          String(p.status || "").trim() === "Alta" &&
          daysAgo(p.dataAlta || p.updated_at) <= 7
      )
      .forEach((pac) => {
        const key = String(pac.id);
        if (!mapa.has(key)) {
          mapa.set(key, {
            key,
            pacienteId: pac.id,
            pacienteNome: pac.nome,
            prontuario: pac.prontuario || "",
            alaNome: pac.alaNome || pac.ala_nome || "",
            leito: pac.leito || "",
            paciente: pac,
            alta: null,
            dataReferencia:
              pac.dataAlta || String(pac.updated_at || "").slice(0, 10),
          });
        }
      });

    return Array.from(mapa.values())
      .map((row) => {
        const pid = String(row.pacienteId || "");
        const nomeNorm = normalizeSearch(row.pacienteNome);

        // Etapa 1: Médico / NIR
        const medicoOk =
          String(row.paciente?.status || "").trim() === "Alta" ||
          ["Confirmada", "Concluída", "Liberado Portaria"].includes(
            String(row.alta?.status || "")
          );

        // Etapa 2: Enfermagem (prescrições ativas pendentes)
        const prescAtivas = prescricoes.filter(
          (pr) =>
            !pr.deleted_at &&
            String(pr.pacienteId || pr.paciente_id) === pid &&
            !["Suspenso", "Cancelado", "Encerrado", "Alta"].includes(
              String(pr.status || "")
            )
        );
        const enfermagemOk = prescAtivas.length === 0;

        // Etapa 3: Farmácia Satélite (notificação de alta ou sem prescrição ativa)
        const notifAlta = notificacoesFarm.find((n) => {
          if (n.deleted_at) return false;
          const texto = normalizeSearch(
            `${n.titulo || ""} ${n.mensagem || ""} ${n.tipo || ""}`
          );
          const mesmoPac =
            (pid && String(n.pacienteId || n.paciente_id) === pid) ||
            (nomeNorm && texto.includes(nomeNorm));
          return mesmoPac && (texto.includes("alta") || texto.includes("suspens"));
        });
        const farmaciaOk = Boolean(notifAlta) || enfermagemOk;

        // Etapa 4: Recepção / Pertences
        const pertencesEmGuarda = pertences.filter(
          (t) =>
            !t.deleted_at &&
            String(t.status || "Em Guarda") === "Em Guarda" &&
            ((pid && String(t.paciente_id) === pid) ||
              (nomeNorm && normalizeSearch(t.paciente_nome) === nomeNorm))
        );
        const pertencesDevolvidos = pertences.filter(
          (t) =>
            !t.deleted_at &&
            String(t.status) === "Devolvido" &&
            ((pid && String(t.paciente_id) === pid) ||
              (nomeNorm && normalizeSearch(t.paciente_nome) === nomeNorm))
        );
        const pertencesOk = pertencesEmGuarda.length === 0;

        const liberadoPortaria =
          String(row.alta?.status || "") === "Liberado Portaria";

        const etapasConcluidas = [
          medicoOk,
          enfermagemOk,
          farmaciaOk,
          pertencesOk,
        ].filter(Boolean).length;

        return {
          ...row,
          medicoOk,
          enfermagemOk,
          prescAtivasCount: prescAtivas.length,
          farmaciaOk,
          pertencesOk,
          pertencesEmGuarda,
          pertencesDevolvidosCount: pertencesDevolvidos.length,
          liberadoPortaria,
          etapasConcluidas,
        };
      })
      .sort((a, b) => {
        if (a.liberadoPortaria !== b.liberadoPortaria) {
          return a.liberadoPortaria ? 1 : -1;
        }
        if (a.pertencesEmGuarda.length !== b.pertencesEmGuarda.length) {
          return b.pertencesEmGuarda.length - a.pertencesEmGuarda.length;
        }
        return String(b.dataReferencia || "").localeCompare(
          String(a.dataReferencia || "")
        );
      });
  }, [nirAltas, pacientes, prescricoes, pertences, notificacoesFarm]);

  const itensFiltrados = useMemo(() => {
    const q = normalizeSearch(busca);
    return itensAlta.filter((item) => {
      if (filtro === "pendentes" && item.liberadoPortaria) return false;
      if (filtro === "liberados" && !item.liberadoPortaria) return false;
      if (!q) return true;
      return normalizeSearch(
        `${item.pacienteNome} ${item.prontuario} ${item.alaNome} ${item.leito}`
      ).includes(q);
    });
  }, [itensAlta, busca, filtro]);

  const resumo = useMemo(() => {
    const pendentes = itensAlta.filter((i) => !i.liberadoPortaria);
    const bloqueadosPertences = pendentes.filter((i) => !i.pertencesOk);
    const prontos = pendentes.filter(
      (i) => i.medicoOk && i.enfermagemOk && i.farmaciaOk && i.pertencesOk
    );
    const liberados = itensAlta.filter((i) => i.liberadoPortaria);
    return {
      pendentes: pendentes.length,
      bloqueadosPertences: bloqueadosPertences.length,
      prontos: prontos.length,
      liberados: liberados.length,
    };
  }, [itensAlta]);

  const handleRefresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["pacientes"] }),
      queryClient.invalidateQueries({ queryKey: ["nir_altas"] }),
      queryClient.invalidateQueries({ queryKey: ["prescricoes_paciente"] }),
      queryClient.invalidateQueries({ queryKey: ["termos_pertences"] }),
      queryClient.invalidateQueries({ queryKey: ["notificacoes_farmacia"] }),
    ]);
    toast.success("Checklist de Alta Segura atualizado.");
  };

  const handleConfirmarLiberacao = async (item) => {
    if (!item.pertencesOk) {
      toast.error(
        `Devolva os ${item.pertencesEmGuarda.length} termo(s) de pertences em guarda antes de liberar a saída na portaria.`
      );
      return;
    }

    setProcessandoId(item.key);
    try {
      const carimbo = `Liberado na portaria (${origem}) por ${
        usuario?.nome || "Equipe"
      } em ${new Date().toLocaleString("pt-BR")}`;

      if (item.alta?.id) {
        await db.entities.NIRAlta.update(item.alta.id, {
          status: "Liberado Portaria",
          observacoes: item.alta.observacoes
            ? `${item.alta.observacoes} | ${carimbo}`
            : carimbo,
        });
      } else if (db.entities.NIRAlta) {
        await db.entities.NIRAlta.create({
          paciente_id: item.pacienteId,
          paciente_nome: item.pacienteNome,
          tipo: "Hospitalar",
          data_prevista: item.dataReferencia || hojeISO(),
          status: "Liberado Portaria",
          resumo: "Alta segura concluída com conferência integrada.",
          observacoes: carimbo,
          created_at: new Date().toISOString(),
        });
      }

      if (item.paciente?.id && String(item.paciente.status || "") !== "Alta") {
        await db.entities.Paciente.update(item.paciente.id, {
          status: "Alta",
          dataAlta: hojeISO(),
        });
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["nir_altas"] }),
        queryClient.invalidateQueries({ queryKey: ["pacientes"] }),
      ]);
      toast.success(`Saída de ${item.pacienteNome} liberada com segurança!`);
    } catch (err) {
      console.error("Erro ao confirmar liberação:", err);
      toast.error("Não foi possível confirmar a liberação na portaria.");
    } finally {
      setProcessandoId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho + KPIs */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <ClipboardCheck className="h-5 w-5 text-emerald-600" />
            Checklist de Alta Segura Integrado
          </h2>
          <p className="text-xs text-slate-500">
            Conferência integrada Médico → Enfermagem → Farmácia Satélite →
            Recepção (Pertences) antes da saída do paciente.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={handleRefresh}
          disabled={isRefetching}
          className="gap-1.5 border-slate-200 bg-white text-slate-700"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefetching ? "animate-spin" : ""}`}
          />
          Atualizar Status
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="rounded-2xl border-slate-200/80 bg-white p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Em processo de alta
          </p>
          <p className="mt-1 text-2xl font-black text-slate-900">
            {resumo.pendentes}
          </p>
        </Card>
        <Card className="rounded-2xl border-rose-200 bg-rose-50/60 p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
            Com pertences em guarda
          </p>
          <p className="mt-1 text-2xl font-black text-rose-700">
            {resumo.bloqueadosPertences}
          </p>
        </Card>
        <Card className="rounded-2xl border-emerald-200 bg-emerald-50/60 p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
            Prontos para portaria
          </p>
          <p className="mt-1 text-2xl font-black text-emerald-700">
            {resumo.prontos}
          </p>
        </Card>
        <Card className="rounded-2xl border-slate-200/80 bg-white p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Liberados na portaria
          </p>
          <p className="mt-1 text-2xl font-black text-sky-700">
            {resumo.liberados}
          </p>
        </Card>
      </div>

      {/* Filtros */}
      <Card className="rounded-2xl border-slate-200/80 bg-white p-4">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar paciente, prontuário ou ala..."
              className="h-9 pl-8 text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "pendentes", label: `Pendentes (${resumo.pendentes})` },
              { id: "liberados", label: `Liberados (${resumo.liberados})` },
              { id: "todos", label: `Todos (${itensAlta.length})` },
            ].map((opt) => (
              <Button
                key={opt.id}
                size="sm"
                variant={filtro === opt.id ? "default" : "outline"}
                onClick={() => setFiltro(opt.id)}
                className={
                  filtro === opt.id
                    ? "bg-blue-600 text-white hover:bg-blue-700"
                    : "border-slate-200 bg-white text-slate-600"
                }
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Lista de pacientes em processo de alta */}
        <div className="space-y-3">
          {itensFiltrados.map((item) => (
            <div
              key={item.key}
              className={`rounded-2xl border p-4 transition-colors ${
                item.liberadoPortaria
                  ? "border-slate-200 bg-slate-50/70"
                  : !item.pertencesOk
                    ? "border-rose-300 bg-rose-50/40"
                    : item.etapasConcluidas === 4
                      ? "border-emerald-200 bg-emerald-50/30"
                      : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      {item.pacienteNome}
                    </h3>
                    {item.prontuario && (
                      <Badge
                        variant="outline"
                        className="font-mono text-[10px] text-slate-600"
                      >
                        Pront. {item.prontuario}
                      </Badge>
                    )}
                    {item.alaNome && (
                      <Badge
                        variant="outline"
                        className="border-sky-200 bg-sky-50 text-[10px] text-sky-700"
                      >
                        {item.alaNome}
                        {item.leito ? ` · Leito ${item.leito}` : ""}
                      </Badge>
                    )}
                    {item.alta?.tipo && (
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${getTipoAltaMeta(item.alta.tipo).badgeClass}`}
                      >
                        {item.alta.tipo}
                      </Badge>
                    )}
                    {!item.liberadoPortaria && item.dataReferencia && (
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-semibold ${
                          formatarContagemAlta(
                            item.dataReferencia,
                            item.alta?.status
                          ).badgeClass
                        }`}
                      >
                        {
                          formatarContagemAlta(
                            item.dataReferencia,
                            item.alta?.status
                          ).texto
                        }
                      </Badge>
                    )}
                    <Badge
                      variant="outline"
                      className={
                        item.liberadoPortaria
                          ? "border-emerald-200 bg-emerald-100 text-emerald-800"
                          : "border-amber-200 bg-amber-50 text-amber-800"
                      }
                    >
                      {item.liberadoPortaria
                        ? "Liberado na Portaria"
                        : item.alta?.status || "Alta Registrada"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Referência: {fmtDate(item.dataReferencia)} · Checklist:{" "}
                    <strong>{item.etapasConcluidas}/4 etapas OK</strong>
                    {item.alta?.numero_processo && (
                      <span className="ml-2 font-semibold text-red-700">
                        · Processo/Ofício: {item.alta.numero_processo}
                      </span>
                    )}
                    {item.alta?.solicitante_nome && (
                      <span className="ml-2 font-medium text-amber-800">
                        · Solicitante: {item.alta.solicitante_nome}
                      </span>
                    )}
                  </p>
                </div>

                {!item.liberadoPortaria ? (
                  <Button
                    size="sm"
                    disabled={processandoId === item.key || !item.pertencesOk}
                    onClick={() => handleConfirmarLiberacao(item)}
                    className={
                      item.pertencesOk
                        ? "gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                        : "gap-1.5 bg-rose-600 text-white opacity-70"
                    }
                  >
                    <DoorOpen className="h-4 w-4" />
                    {item.pertencesOk
                      ? "Confirmar Liberação na Portaria"
                      : "Bloqueado: Devolver Pertences"}
                  </Button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                    <ShieldCheck className="h-4 w-4" />
                    Saída Concluída
                  </span>
                )}
              </div>

              {/* Alerta Crítico de Pertences */}
              {!item.pertencesOk && !item.liberadoPortaria && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-100/80 px-3 py-2 text-xs text-rose-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                  <div>
                    <p className="font-bold uppercase tracking-wide">
                      DEVOLVER PERTENCES ANTES DA SAÍDA
                    </p>
                    <p className="text-[11px] text-rose-800">
                      Existem{" "}
                      <strong>{item.pertencesEmGuarda.length} termo(s)</strong>{" "}
                      com status <em>Em Guarda</em> na aba{" "}
                      <strong>Pertences &amp; Valores</strong>. Registre a
                      devolução e colha a assinatura antes de liberar o paciente.
                    </p>
                  </div>
                </div>
              )}

              {/* Barra 4 etapas */}
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <div
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                    item.medicoOk
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-amber-200 bg-amber-50 text-amber-800"
                  }`}
                >
                  <Stethoscope className="h-4 w-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-bold">1. Médico / NIR</p>
                    <p className="truncate text-[10px]">
                      {item.medicoOk ? "Alta confirmada" : "Alta prevista"}
                    </p>
                  </div>
                  {item.medicoOk ? (
                    <CheckCircle2 className="ml-auto h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <Clock className="ml-auto h-4 w-4 shrink-0 text-amber-600" />
                  )}
                </div>

                <div
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                    item.enfermagemOk
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-amber-200 bg-amber-50 text-amber-800"
                  }`}
                >
                  <ClipboardCheck className="h-4 w-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-bold">2. Enfermagem</p>
                    <p className="truncate text-[10px]">
                      {item.enfermagemOk
                        ? "Sem prescrição ativa"
                        : `${item.prescAtivasCount} prescrição(ões) ativa(s)`}
                    </p>
                  </div>
                  {item.enfermagemOk ? (
                    <CheckCircle2 className="ml-auto h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <Clock className="ml-auto h-4 w-4 shrink-0 text-amber-600" />
                  )}
                </div>

                <div
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                    item.farmaciaOk
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-amber-200 bg-amber-50 text-amber-800"
                  }`}
                >
                  <Pill className="h-4 w-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-bold">3. Farmácia Satélite</p>
                    <p className="truncate text-[10px]">
                      {item.farmaciaOk
                        ? "Dispensação encerrada"
                        : "Aguardando baixa"}
                    </p>
                  </div>
                  {item.farmaciaOk ? (
                    <CheckCircle2 className="ml-auto h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <Clock className="ml-auto h-4 w-4 shrink-0 text-amber-600" />
                  )}
                </div>

                <div
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                    item.pertencesOk
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-rose-300 bg-rose-100 text-rose-800"
                  }`}
                >
                  <Package className="h-4 w-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-bold">4. Pertences</p>
                    <p className="truncate text-[10px]">
                      {item.pertencesOk
                        ? item.pertencesDevolvidosCount > 0
                          ? `${item.pertencesDevolvidosCount} termo(s) devolvido(s)`
                          : "Sem pendências"
                        : `${item.pertencesEmGuarda.length} em guarda!`}
                    </p>
                  </div>
                  {item.pertencesOk ? (
                    <CheckCircle2 className="ml-auto h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="ml-auto h-4 w-4 shrink-0 text-rose-600" />
                  )}
                </div>
              </div>
            </div>
          ))}

          {itensFiltrados.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
              Nenhuma alta encontrada para o filtro selecionado.
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

