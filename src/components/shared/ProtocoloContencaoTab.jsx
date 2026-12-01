import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/db";
import { getActiveUser } from "@/utils/authUtils";
import { normalizeSearch } from "@/utils/searchUtils";
import {
  getReceitaHeaderConfig,
  getReceitaLogoSrc,
} from "@/utils/receitaConfig";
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
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  HeartPulse,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  Unlock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const TIPOS_CONTENCAO = [
  "Contenção Mecânica (4 pontos)",
  "Contenção Mecânica (2 pontos)",
  "Contenção Química + Observação Intensiva",
  "Manejo de Intercorrência Psiquiátrica Grave",
];

function parseChecagens(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function fmtDataHora(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    return `${d.toLocaleDateString("pt-BR")} ${d.toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    })}`;
  } catch {
    return "—";
  }
}

function minutosDesde(iso, nowMs) {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return 0;
  return Math.max(0, Math.floor((nowMs - t) / 60000));
}

export default function ProtocoloContencaoTab({ origem = "Enfermagem" }) {
  const queryClient = useQueryClient();
  const headerCfg = useMemo(() => getReceitaHeaderConfig(), []);
  const logoSrc = useMemo(() => getReceitaLogoSrc(headerCfg), [headerCfg]);

  const usuarioAtual = useMemo(() => {
    const u = getActiveUser();
    const reg = u?.crm || u?.coren || "";
    const nome = u?.full_name || u?.nome || u?.name || origem;
    return {
      nome,
      reg,
      assinatura: reg ? `${nome} (${reg})` : nome,
    };
  }, [origem]);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const [filtroStatus, setFiltroStatus] = useState("andamento"); // andamento | encerradas | todas
  const [busca, setBusca] = useState("");
  const [saving, setSaving] = useState(false);

  // Modal: Novo Protocolo
  const [novoOpen, setNovoOpen] = useState(false);
  const [buscaPac, setBuscaPac] = useState("");
  const [formNovo, setFormNovo] = useState({
    paciente_id: "",
    paciente_nome: "",
    prontuario: "",
    ala_nome: "",
    leito: "",
    tipo_contencao: TIPOS_CONTENCAO[0],
    medico_prescritor: origem === "Médico" ? usuarioAtual.nome : "",
    crm_medico: origem === "Médico" ? usuarioAtual.reg : "",
    justificativa: "",
  });

  // Modal: Checagem 30 min
  const [checagemTarget, setChecagemTarget] = useState(null);
  const [formChecagem, setFormChecagem] = useState({
    pa: "",
    fc: "",
    perfusao: "Normal (aquecida / corada)",
    consciencia: "Agitado",
    conduta: "",
    profissional: usuarioAtual.assinatura,
  });

  // Modal: Encerrar / Liberar
  const [encerrarTarget, setEncerrarTarget] = useState(null);
  const [motivoEncerramento, setMotivoEncerramento] = useState(
    "Paciente calmo, cooperativo e sem risco imediato."
  );

  // Impressão A4
  const [printProtocolo, setPrintProtocolo] = useState(null);

  const { data: protocolosRaw = [] } = useQuery({
    queryKey: ["protocolos_contencao"],
    queryFn: async () => {
      try {
        const list = await db.entities.ProtocoloContencao.list("-data_hora_inicio");
        return Array.isArray(list) ? list : [];
      } catch {
        try {
          const list = await db.entities.ProtocoloContencao.list();
          return Array.isArray(list) ? list : [];
        } catch {
          return [];
        }
      }
    },
    refetchInterval: 10000,
  });

  const { data: pacientes = [] } = useQuery({
    queryKey: ["pacientes"],
    queryFn: () => db.entities.Paciente.list(),
  });

  const pacientesAtivos = useMemo(
    () =>
      (pacientes || []).filter(
        (p) => !p.deleted_at && p.status !== "Alta" && p.status !== "Óbito"
      ),
    [pacientes]
  );

  const sugestoesPacientes = useMemo(() => {
    const q = normalizeSearch(buscaPac);
    return pacientesAtivos
      .filter((p) => {
        if (!q) return true;
        return [p.nome, p.prontuario, p.alaNome, p.leito].some((c) =>
          normalizeSearch(c).includes(q)
        );
      })
      .slice(0, 8);
  }, [pacientesAtivos, buscaPac]);

  const protocolos = useMemo(() => {
    return (protocolosRaw || [])
      .filter((p) => !p.deleted_at)
      .map((p) => {
        const checagens = parseChecagens(p.checagens_json);
        const ultimaRef = checagens[0]?.hora || p.data_hora_inicio;
        const minsSemChecagem =
          p.status === "Em Andamento" ? minutosDesde(ultimaRef, nowMs) : 0;
        const atrasada30 = p.status === "Em Andamento" && minsSemChecagem >= 30;
        const duracaoMin =
          p.status === "Encerrada" && p.data_hora_fim
            ? minutosDesde(p.data_hora_inicio, new Date(p.data_hora_fim).getTime())
            : minutosDesde(p.data_hora_inicio, nowMs);

        return {
          ...p,
          checagens,
          minsSemChecagem,
          atrasada30,
          duracaoMin,
        };
      });
  }, [protocolosRaw, nowMs]);

  const listaFiltrada = useMemo(() => {
    const q = normalizeSearch(busca);
    return protocolos.filter((p) => {
      if (filtroStatus === "andamento" && p.status !== "Em Andamento") return false;
      if (filtroStatus === "encerradas" && p.status !== "Encerrada") return false;
      if (!q) return true;
      return [
        p.paciente_nome,
        p.prontuario,
        p.ala_nome,
        p.medico_prescritor,
        p.justificativa,
      ].some((c) => normalizeSearch(c).includes(q));
    });
  }, [protocolos, filtroStatus, busca]);

  const emAndamentoCount = protocolos.filter((p) => p.status === "Em Andamento").length;
  const atrasadasCount = protocolos.filter((p) => p.atrasada30).length;

  const salvarNovoProtocolo = async (e) => {
    e.preventDefault();
    if (!formNovo.paciente_nome.trim()) {
      toast.error("Selecione o paciente.");
      return;
    }
    if (!formNovo.justificativa.trim()) {
      toast.error("Informe a justificativa clínica da contenção/intercorrência.");
      return;
    }
    const agora = new Date().toISOString();
    setSaving(true);
    try {
      await db.entities.ProtocoloContencao.create({
        id: crypto.randomUUID(),
        paciente_id: formNovo.paciente_id || `manual-${Date.now()}`,
        paciente_nome: formNovo.paciente_nome.trim(),
        prontuario: formNovo.prontuario.trim() || null,
        ala_nome: formNovo.ala_nome.trim() || null,
        leito: formNovo.leito.trim() || null,
        tipo_contencao: formNovo.tipo_contencao,
        medico_prescritor: formNovo.medico_prescritor.trim() || "Médico Plantonista",
        crm_medico: formNovo.crm_medico.trim() || null,
        justificativa: formNovo.justificativa.trim(),
        data_hora_inicio: agora,
        status: "Em Andamento",
        checagens_json: "[]",
        criado_por: usuarioAtual.assinatura,
        created_at: agora,
        updated_at: agora,
      });
      await queryClient.invalidateQueries({ queryKey: ["protocolos_contencao"] });
      setNovoOpen(false);
      toast.success("Protocolo de contenção iniciado! Lembrete de checagem a cada 30 min ativo.");
    } catch (err) {
      toast.error("Erro ao abrir protocolo: " + (err?.message || err));
    } finally {
      setSaving(false);
    }
  };

  const salvarChecagem = async (e) => {
    e.preventDefault();
    if (!checagemTarget) return;
    const agora = new Date().toISOString();
    const nova = {
      hora: agora,
      pa: formChecagem.pa.trim() || "N/I",
      fc: formChecagem.fc.trim() || "N/I",
      perfusao: formChecagem.perfusao,
      consciencia: formChecagem.consciencia,
      conduta: formChecagem.conduta.trim() || "Mantida vigilância e conforto no leito.",
      profissional: formChecagem.profissional.trim() || usuarioAtual.assinatura,
    };
    const listaAtual = [nova, ...(checagemTarget.checagens || [])];

    setSaving(true);
    try {
      await db.entities.ProtocoloContencao.update(checagemTarget.id, {
        checagens_json: JSON.stringify(listaAtual),
        updated_at: agora,
      });
      await queryClient.invalidateQueries({ queryKey: ["protocolos_contencao"] });
      setChecagemTarget(null);
      toast.success("Checagem de 30 min registrada com sucesso!");
    } catch (err) {
      toast.error("Erro ao registrar checagem: " + (err?.message || err));
    } finally {
      setSaving(false);
    }
  };

  const confirmarEncerramento = async (e) => {
    e.preventDefault();
    if (!encerrarTarget) return;
    const agora = new Date().toISOString();
    setSaving(true);
    try {
      await db.entities.ProtocoloContencao.update(encerrarTarget.id, {
        status: "Encerrada",
        data_hora_fim: agora,
        motivo_encerramento:
          motivoEncerramento.trim() || "Liberação realizada após estabilização clínica.",
        encerrado_por: usuarioAtual.assinatura,
        updated_at: agora,
      });
      await queryClient.invalidateQueries({ queryKey: ["protocolos_contencao"] });
      setEncerrarTarget(null);
      toast.success("Contenção encerrada e registrada para auditoria.");
    } catch (err) {
      toast.error("Erro ao encerrar protocolo: " + (err?.message || err));
    } finally {
      setSaving(false);
    }
  };

  const imprimirProtocoloA4 = (prot) => {
    setPrintProtocolo(prot);
    setTimeout(() => window.print(), 180);
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-extrabold text-slate-900">
                Protocolo de Contenção &amp; Intercorrência Psiquiátrica
              </h2>
              <Badge className="bg-rose-600 text-white text-[10px] font-bold">
                {emAndamentoCount} Em Andamento
              </Badge>
              {atrasadasCount > 0 && (
                <Badge className="bg-amber-500 text-white text-[10px] font-black animate-pulse gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  {atrasadasCount} Checagem &gt;30 min
                </Badge>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Registro padronizado COREN/CRM com lembrete de sinais vitais e perfusão a cada 30 minutos e relatório oficial A4.
            </p>
          </div>
        </div>

        <Button
          onClick={() => {
            setBuscaPac("");
            setFormNovo({
              paciente_id: "",
              paciente_nome: "",
              prontuario: "",
              ala_nome: "",
              leito: "",
              tipo_contencao: TIPOS_CONTENCAO[0],
              medico_prescritor: origem === "Médico" ? usuarioAtual.nome : "",
              crm_medico: origem === "Médico" ? usuarioAtual.reg : "",
              justificativa: "",
            });
            setNovoOpen(true);
          }}
          className="h-9 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white gap-1.5 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Novo Protocolo de Contenção
        </Button>
      </div>

      {/* Filtros */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por paciente, prontuário, ala ou médico..."
            className="pl-9 h-9 text-xs"
          />
        </div>

        <div className="flex items-center gap-1.5">
          {[
            { id: "andamento", label: `Em Andamento (${emAndamentoCount})` },
            { id: "encerradas", label: "Encerradas" },
            { id: "todas", label: "Todas" },
          ].map((op) => (
            <button
              key={op.id}
              type="button"
              onClick={() => setFiltroStatus(op.id)}
              className={cn(
                "h-9 px-3 rounded-lg border text-xs font-bold transition-all cursor-pointer",
                filtroStatus === op.id
                  ? "bg-blue-600 border-blue-600 text-white shadow-xs"
                  : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
              )}
            >
              {op.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista de Protocolos */}
      <div className="space-y-3">
        {listaFiltrada.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-xs text-slate-500">
            Nenhum protocolo de contenção encontrado neste filtro.
          </div>
        ) : (
          listaFiltrada.map((prot) => (
            <div
              key={prot.id}
              className={cn(
                "bg-white rounded-2xl border-2 p-4 space-y-3 shadow-xs",
                prot.status === "Em Andamento" && prot.atrasada30
                  ? "border-rose-500 bg-rose-50/30"
                  : prot.status === "Em Andamento"
                  ? "border-amber-400"
                  : "border-slate-200"
              )}
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-black text-slate-900">
                      {prot.paciente_nome}
                    </span>
                    {prot.prontuario && (
                      <Badge variant="outline" className="font-mono text-[10px]">
                        Pront. {prot.prontuario}
                      </Badge>
                    )}
                    <Badge className="bg-blue-50 text-blue-800 border border-blue-200 text-[10px]">
                      {prot.ala_nome || "Ala N/I"}
                      {prot.leito ? ` · Leito ${prot.leito}` : ""}
                    </Badge>
                    <Badge
                      className={cn(
                        "text-[10px] font-bold text-white",
                        prot.status === "Em Andamento"
                          ? "bg-rose-600"
                          : "bg-emerald-600"
                      )}
                    >
                      {prot.status}
                    </Badge>
                    {prot.atrasada30 && (
                      <Badge className="bg-rose-600 text-white text-[10px] font-black animate-pulse gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        CHECAGEM ATRASADA ({prot.minsSemChecagem} min)
                      </Badge>
                    )}
                  </div>

                  <p className="text-xs font-bold text-slate-800">
                    {prot.tipo_contencao}
                  </p>
                  <p className="text-xs text-slate-600">
                    <strong>Justificativa:</strong> {prot.justificativa}
                  </p>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-blue-600" />
                      Início: <strong>{fmtDataHora(prot.data_hora_inicio)}</strong> (
                      {prot.duracaoMin} min)
                    </span>
                    <span>
                      Médico: <strong>{prot.medico_prescritor || "—"}</strong>{" "}
                      {prot.crm_medico ? `(${prot.crm_medico})` : ""}
                    </span>
                    {prot.data_hora_fim && (
                      <span className="text-emerald-700 font-semibold">
                        Encerrada em {fmtDataHora(prot.data_hora_fim)} por{" "}
                        {prot.encerrado_por}
                      </span>
                    )}
                  </div>
                </div>

                {/* Ações */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {prot.status === "Em Andamento" && (
                    <>
                      <Button
                        size="sm"
                        onClick={() => {
                          setFormChecagem({
                            pa: "",
                            fc: "",
                            perfusao: "Normal (aquecida / corada)",
                            consciencia: "Agitado",
                            conduta: "",
                            profissional: usuarioAtual.assinatura,
                          });
                          setChecagemTarget(prot);
                        }}
                        className={cn(
                          "h-8 text-xs font-bold text-white gap-1.5",
                          prot.atrasada30
                            ? "bg-rose-600 hover:bg-rose-700"
                            : "bg-blue-600 hover:bg-blue-700"
                        )}
                      >
                        <HeartPulse className="w-3.5 h-3.5" />
                        Registrar Checagem (30m)
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setMotivoEncerramento(
                            "Paciente calmo, cooperativo e sem risco imediato."
                          );
                          setEncerrarTarget(prot);
                        }}
                        className="h-8 text-xs font-bold border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 gap-1"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        Encerrar / Liberar
                      </Button>
                    </>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => imprimirProtocoloA4(prot)}
                    className="h-8 text-xs font-semibold bg-white gap-1"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Relatório A4
                  </Button>
                </div>
              </div>

              {/* Mini-tabela de checagens registradas */}
              {prot.checagens.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-blue-600" />
                    Checagens de Sinais Vitais &amp; Perfusão ({prot.checagens.length})
                  </p>
                  <div className="space-y-1 max-h-36 overflow-y-auto">
                    {prot.checagens.map((c, idx) => (
                      <div
                        key={idx}
                        className="bg-white rounded-lg border border-slate-200/80 px-2.5 py-1.5 text-[11px] flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-blue-800">
                            {fmtDataHora(c.hora)}
                          </span>
                          <span>
                            PA: <strong>{c.pa}</strong>
                          </span>
                          <span>
                            FC: <strong>{c.fc}</strong>
                          </span>
                          <span>
                            Perfusão: <strong>{c.perfusao}</strong>
                          </span>
                          <span>
                            Estado: <strong>{c.consciencia}</strong>
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-500 font-medium">
                          {c.profissional}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Modal: Novo Protocolo */}
      <Dialog open={novoOpen} onOpenChange={setNovoOpen}>
        <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-600" />
              Abrir Protocolo de Contenção / Intercorrência
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Registra o início oficial do procedimento e ativa o lembrete de checagem de 30 em 30 minutos.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={salvarNovoProtocolo} className="space-y-3.5 py-1">
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 space-y-2">
              <Label className="text-xs font-bold text-blue-900">
                Selecionar Paciente Internado
              </Label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={buscaPac}
                  onChange={(e) => setBuscaPac(e.target.value)}
                  placeholder="Digite nome, prontuário ou ala..."
                  className="h-8.5 pl-8 bg-white text-xs"
                />
              </div>
              {sugestoesPacientes.length > 0 && (
                <div className="max-h-32 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                  {sugestoesPacientes.map((pac) => (
                    <button
                      key={pac.id}
                      type="button"
                      onClick={() => {
                        setFormNovo((prev) => ({
                          ...prev,
                          paciente_id: String(pac.id),
                          paciente_nome: pac.nome || "",
                          prontuario: pac.prontuario || "",
                          ala_nome: pac.alaNome || "",
                          leito: pac.leito || "",
                        }));
                        setBuscaPac("");
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs hover:bg-blue-50 flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-bold text-slate-900">{pac.nome}</span>
                      <span className="font-mono text-[11px] text-blue-700">
                        {pac.prontuario ? `#${pac.prontuario} · ` : ""}
                        {pac.alaNome || "—"}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {formNovo.paciente_nome && (
                <p className="text-[11px] font-bold text-emerald-700">
                  ✔ Paciente: {formNovo.paciente_nome}{" "}
                  {formNovo.prontuario ? `(#${formNovo.prontuario})` : ""} ·{" "}
                  {formNovo.ala_nome || "Sem ala"}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">Tipo de Procedimento *</Label>
              <Select
                value={formNovo.tipo_contencao}
                onValueChange={(val) =>
                  setFormNovo((p) => ({ ...p, tipo_contencao: val }))
                }
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIPOS_CONTENCAO.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Médico Prescritor</Label>
                <Input
                  value={formNovo.medico_prescritor}
                  onChange={(e) =>
                    setFormNovo((p) => ({ ...p, medico_prescritor: e.target.value }))
                  }
                  placeholder="Dr(a). Nome"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">CRM</Label>
                <Input
                  value={formNovo.crm_medico}
                  onChange={(e) =>
                    setFormNovo((p) => ({ ...p, crm_medico: e.target.value }))
                  }
                  placeholder="CRM-SP 000000"
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Justificativa Clínica / Motivo *
              </Label>
              <Textarea
                rows={3}
                value={formNovo.justificativa}
                onChange={(e) =>
                  setFormNovo((p) => ({ ...p, justificativa: e.target.value }))
                }
                placeholder="Ex: Agitação psicomotora intensa com risco iminente de auto e heteroagressão, sem resposta ao manejo verbal..."
                className="text-xs resize-none"
                required
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNovoOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-rose-600 hover:bg-rose-700 text-white font-bold"
              >
                Iniciar Protocolo
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Checagem 30 minutos */}
      <Dialog
        open={Boolean(checagemTarget)}
        onOpenChange={(open) => !open && setChecagemTarget(null)}
      >
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <HeartPulse className="w-5 h-5 text-blue-600" />
              Checagem de Sinais Vitais &amp; Perfusão (30 min)
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Paciente: <strong>{checagemTarget?.paciente_nome}</strong>
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={salvarChecagem} className="space-y-3 py-1">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">PA (mmHg)</Label>
                <Input
                  value={formChecagem.pa}
                  onChange={(e) =>
                    setFormChecagem((p) => ({ ...p, pa: e.target.value }))
                  }
                  placeholder="Ex: 120x80"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">FC (bpm)</Label>
                <Input
                  value={formChecagem.fc}
                  onChange={(e) =>
                    setFormChecagem((p) => ({ ...p, fc: e.target.value }))
                  }
                  placeholder="Ex: 84 bpm"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Perfusão Periférica</Label>
                <Select
                  value={formChecagem.perfusao}
                  onValueChange={(val) =>
                    setFormChecagem((p) => ({ ...p, perfusao: val }))
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Normal (aquecida / corada)">
                      Normal (aquecida / corada)
                    </SelectItem>
                    <SelectItem value="Lentificada / Fria">
                      Lentificada / Fria
                    </SelectItem>
                    <SelectItem value="Cianose / Alterada (AVALIAR)">
                      Cianose / Alterada (AVALIAR)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Estado / Consciência</Label>
                <Select
                  value={formChecagem.consciencia}
                  onValueChange={(val) =>
                    setFormChecagem((p) => ({ ...p, consciencia: val }))
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Calmo / Cooperativo">Calmo / Cooperativo</SelectItem>
                    <SelectItem value="Agitado">Agitado</SelectItem>
                    <SelectItem value="Sonolento">Sonolento</SelectItem>
                    <SelectItem value="Sedado">Sedado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Conduta / Observações</Label>
              <Input
                value={formChecagem.conduta}
                onChange={(e) =>
                  setFormChecagem((p) => ({ ...p, conduta: e.target.value }))
                }
                placeholder="Ex: Extremidades aquecidas, oferecida hidratação oral."
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Profissional</Label>
              <Input
                value={formChecagem.profissional}
                onChange={(e) =>
                  setFormChecagem((p) => ({ ...p, profissional: e.target.value }))
                }
                className="h-9 text-xs"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setChecagemTarget(null)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                Salvar Checagem
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Encerrar / Liberar Contenção */}
      <Dialog
        open={Boolean(encerrarTarget)}
        onOpenChange={(open) => !open && setEncerrarTarget(null)}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Unlock className="w-5 h-5 text-emerald-600" />
              Encerrar / Liberar Contenção
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Paciente: <strong>{encerrarTarget?.paciente_nome}</strong>
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={confirmarEncerramento} className="space-y-3 py-1">
            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Condição Clínica na Liberação *
              </Label>
              <Textarea
                rows={3}
                value={motivoEncerramento}
                onChange={(e) => setMotivoEncerramento(e.target.value)}
                className="text-xs resize-none"
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEncerrarTarget(null)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              >
                Confirmar Liberação
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Folha A4 Oficial de Impressão (@media print nativo) */}
      {printProtocolo && (
        <>
          <style>{`
            @media print {
              @page { size: A4 portrait; margin: 10mm; }
              body * { visibility: hidden !important; }
              #printable-contencao-sheet, #printable-contencao-sheet * { visibility: visible !important; }
              #printable-contencao-sheet {
                position: fixed !important; left: 0 !important; top: 0 !important;
                width: 190mm !important; background: white !important; color: #0f172a !important;
              }
            }
          `}</style>
          <div style={{ position: "fixed", left: "-9999px", top: 0 }}>
            <div
              id="printable-contencao-sheet"
              className="w-[190mm] bg-white text-slate-900 p-4 space-y-3 text-[11px]"
            >
              <div className="border-b-2 border-slate-800 pb-2 flex items-center gap-3">
                {logoSrc && (
                  <img src={logoSrc} alt="" className="h-12 w-auto object-contain" />
                )}
                <div>
                  <p className="text-[9px] font-bold uppercase text-slate-600">
                    {headerCfg.estado || "GOVERNO DO ESTADO DE SÃO PAULO"}
                  </p>
                  <p className="text-xs font-black uppercase">
                    {headerCfg.hospital || "CAIS CLEMENTE FERREIRA DE LINS"}
                  </p>
                  <p className="text-[11px] font-extrabold text-blue-900 uppercase">
                    PROTOCOLO OFICIAL DE CONTENÇÃO / INTERCORRÊNCIA PSIQUIÁTRICA
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 p-2 border border-slate-300 rounded">
                <p><strong>Paciente:</strong> {printProtocolo.paciente_nome}</p>
                <p><strong>Prontuário:</strong> {printProtocolo.prontuario || "—"}</p>
                <p><strong>Ala / Leito:</strong> {printProtocolo.ala_nome || "—"} {printProtocolo.leito ? `· Leito ${printProtocolo.leito}` : ""}</p>
                <p><strong>Status:</strong> {printProtocolo.status}</p>
                <p><strong>Início:</strong> {fmtDataHora(printProtocolo.data_hora_inicio)}</p>
                <p><strong>Término:</strong> {fmtDataHora(printProtocolo.data_hora_fim)}</p>
                <p className="col-span-2"><strong>Tipo:</strong> {printProtocolo.tipo_contencao}</p>
                <p className="col-span-2"><strong>Médico Prescritor:</strong> {printProtocolo.medico_prescritor || "—"} {printProtocolo.crm_medico ? `(${printProtocolo.crm_medico})` : ""}</p>
                <p className="col-span-2"><strong>Justificativa Clínica:</strong> {printProtocolo.justificativa}</p>
                {printProtocolo.motivo_encerramento && (
                  <p className="col-span-2"><strong>Condição na Liberação:</strong> {printProtocolo.motivo_encerramento}</p>
                )}
              </div>

              <div>
                <h4 className="font-bold uppercase text-[10px] border-b border-slate-300 pb-1 mb-1">
                  Registro Cronológico de Checagens (Sinais Vitais e Perfusão)
                </h4>
                <table className="w-full border-collapse text-[9.5px]">
                  <thead>
                    <tr className="bg-slate-800 text-white">
                      <th className="p-1 text-left">Data/Hora</th>
                      <th className="p-1 text-left">PA</th>
                      <th className="p-1 text-left">FC</th>
                      <th className="p-1 text-left">Perfusão</th>
                      <th className="p-1 text-left">Estado</th>
                      <th className="p-1 text-left">Profissional</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printProtocolo.checagens.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-2 text-center italic text-slate-500">
                          Nenhuma checagem registrada.
                        </td>
                      </tr>
                    ) : (
                      printProtocolo.checagens.map((c, idx) => (
                        <tr key={idx} className="border-b border-slate-200">
                          <td className="p-1 font-mono">{fmtDataHora(c.hora)}</td>
                          <td className="p-1">{c.pa}</td>
                          <td className="p-1">{c.fc}</td>
                          <td className="p-1">{c.perfusao}</td>
                          <td className="p-1">{c.consciencia}</td>
                          <td className="p-1">{c.profissional}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="pt-8 grid grid-cols-2 gap-8 text-center text-[10px]">
                <div>
                  <div className="border-b border-slate-400 w-4/5 mx-auto mb-1" />
                  <p className="font-bold">{printProtocolo.medico_prescritor || "Médico Responsável"}</p>
                  <p className="text-slate-500 font-mono">{printProtocolo.crm_medico || "CRM"}</p>
                </div>
                <div>
                  <div className="border-b border-slate-400 w-4/5 mx-auto mb-1" />
                  <p className="font-bold">Enfermeiro(a) Responsável</p>
                  <p className="text-slate-500 font-mono">COREN</p>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

