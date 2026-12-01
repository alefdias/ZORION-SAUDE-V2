import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/db";
import { getActiveUser } from "@/utils/authUtils";
import { normalizeSearch } from "@/utils/searchUtils";
import {
  TIPOS_RISCO,
  getTurnoAtualInfo,
  getCienciaNoTurnoAtual,
  getReavaliacaoStatus,
} from "@/utils/sentinelaConfig";
import PacienteFotoCapture from "@/components/shared/PacienteFotoCapture";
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
  AlertTriangle,
  CheckCircle2,
  Clock,
  Edit3,
  Plus,
  PowerOff,
  Radio,
  Search,
  ShieldAlert,
  Trash2,
  User,
  UserCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

function parseJsonArray(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function inferSexoAla(alaNome = "", sexoAla = "") {
  const s = normalizeSearch(sexoAla || alaNome);
  if (s.includes("fem")) return "feminina";
  if (s.includes("masc")) return "masculina";
  return "outra";
}

function formatDataHora(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    return `${d.toLocaleDateString("pt-BR")} às ${d.toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    })}`;
  } catch {
    return "—";
  }
}

export default function SentinelaGestaoTab({ origem = "Enfermagem" }) {
  const queryClient = useQueryClient();
  const usuarioAtual = useMemo(() => {
    const u = getActiveUser();
    const reg = u?.crm || u?.coren || u?.crf || "";
    const nome = u?.full_name || u?.nome || u?.name || origem;
    return {
      nome: reg ? `${nome} (${reg})` : nome,
    };
  }, [origem]);

  const [busca, setBusca] = useState("");
  const [filtroAla, setFiltroAla] = useState("todas");
  const [filtroPendencia, setFiltroPendencia] = useState("todos"); // todos | vencidos | sem_ciencia
  const turnoAtual = useMemo(() => getTurnoAtualInfo(), []);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAlerta, setEditingAlerta] = useState(null);
  const [buscaPaciente, setBuscaPaciente] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    paciente_id: "",
    paciente_nome: "",
    prontuario: "",
    ala_id: "",
    ala_nome: "",
    leito: "",
    sexo_ala: "masculina",
    foto: "",
    riscos: ["queda"],
    observacaoClinica: "",
    orientacao: TIPOS_RISCO[0].orientacaoPadrao,
    avaliado_por: usuarioAtual.nome,
  });

  const [confirmModalAlerta, setConfirmModalAlerta] = useState(null);
  const [confirmNome, setConfirmNome] = useState(usuarioAtual.nome);
  const [confirmObs, setConfirmObs] = useState("");

  const { data: alertasRaw = [] } = useQuery({
    queryKey: ["sentinela_alertas"],
    queryFn: async () => {
      try {
        const list = await db.entities.AlertaRiscoPaciente.list("-avaliado_em");
        return Array.isArray(list) ? list : [];
      } catch {
        try {
          const list = await db.entities.AlertaRiscoPaciente.list();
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

  const { data: alas = [] } = useQuery({
    queryKey: ["alas"],
    queryFn: () => db.entities.Ala.list(),
  });

  const pacientesAtivos = useMemo(
    () =>
      (pacientes || []).filter(
        (p) => !p.deleted_at && p.status !== "Alta" && p.status !== "Óbito"
      ),
    [pacientes]
  );

  const pacienteById = useMemo(() => {
    const map = new Map();
    (pacientes || []).forEach((p) => {
      if (p?.id != null) map.set(String(p.id), p);
    });
    return map;
  }, [pacientes]);

  const alertasEnriquecidos = useMemo(() => {
    return (alertasRaw || [])
      .filter((a) => !a.deleted_at)
      .map((a) => {
        const pac = a.paciente_id ? pacienteById.get(String(a.paciente_id)) : null;
        const riscosIds = parseJsonArray(a.riscos_json);
        const riscosObjs = riscosIds
          .map((id) => TIPOS_RISCO.find((t) => t.id === id))
          .filter(Boolean);
        const hasVermelho =
          a.nivel === "vermelho" || riscosObjs.some((r) => r.nivel === "vermelho");
        const nivelEfetivo = hasVermelho ? "vermelho" : "laranja";
        const alaNome = pac?.alaNome || a.ala_nome || "Sem ala";
        const confirmacoes = parseJsonArray(a.confirmacoes_json);
        const [orientacaoPrincipal, obsExtra] = String(a.orientacao || "").split(" || ");
        const ativoEfetivo =
          a.ativo !== false && a.ativo !== 0 && a.ativo !== "false";
        const cienciaTurno = getCienciaNoTurnoAtual(confirmacoes);
        const reavaliacao = getReavaliacaoStatus(a.avaliado_em, 24);

        return {
          ...a,
          paciente_nome: pac?.nome || a.paciente_nome,
          prontuario: pac?.prontuario || a.prontuario || "",
          ala_nome: alaNome,
          leito: pac?.leito || a.leito || "",
          foto: pac?.foto || a.foto || "",
          sexo_ala: inferSexoAla(alaNome, a.sexo_ala),
          riscosIds,
          riscosObjs:
            riscosObjs.length > 0
              ? riscosObjs
              : [TIPOS_RISCO[nivelEfetivo === "vermelho" ? 0 : 5]],
          nivelEfetivo,
          orientacao: orientacaoPrincipal || "",
          observacaoClinica: obsExtra || pac?.observacoes || "",
          confirmacoes,
          cienciaTurno,
          reavaliacao,
          ativoEfetivo,
        };
      });
  }, [alertasRaw, pacienteById]);

  const listaFiltrada = useMemo(() => {
    const q = normalizeSearch(busca);
    return alertasEnriquecidos.filter((a) => {
      if (
        filtroAla !== "todas" &&
        normalizeSearch(a.ala_nome) !== normalizeSearch(filtroAla)
      ) {
        return false;
      }
      if (filtroPendencia === "vencidos" && (!a.ativoEfetivo || !a.reavaliacao?.vencida)) {
        return false;
      }
      if (filtroPendencia === "sem_ciencia" && (!a.ativoEfetivo || Boolean(a.cienciaTurno))) {
        return false;
      }
      if (!q) return true;
      return [
        a.paciente_nome,
        a.prontuario,
        a.ala_nome,
        a.leito,
        a.avaliado_por,
        ...a.riscosObjs.map((r) => r.labelCompleto),
      ].some((c) => normalizeSearch(c).includes(q));
    });
  }, [alertasEnriquecidos, busca, filtroAla, filtroPendencia]);

  const sugestoesPacientes = useMemo(() => {
    const q = normalizeSearch(buscaPaciente);
    return pacientesAtivos
      .filter((p) => {
        if (!q) return true;
        return [p.nome, p.prontuario, p.alaNome, p.leito].some((c) =>
          normalizeSearch(c).includes(q)
        );
      })
      .slice(0, 8);
  }, [pacientesAtivos, buscaPaciente]);

  const abrirNovoAlerta = () => {
    setEditingAlerta(null);
    setBuscaPaciente("");
    setForm({
      paciente_id: "",
      paciente_nome: "",
      prontuario: "",
      ala_id: "",
      ala_nome: "",
      leito: "",
      sexo_ala: "masculina",
      foto: "",
      riscos: ["queda"],
      observacaoClinica: "",
      orientacao: TIPOS_RISCO[0].orientacaoPadrao,
      avaliado_por: usuarioAtual.nome,
    });
    setModalOpen(true);
  };

  const abrirEditarAlerta = (alerta) => {
    setEditingAlerta(alerta);
    setBuscaPaciente("");
    setForm({
      paciente_id: alerta.paciente_id || "",
      paciente_nome: alerta.paciente_nome || "",
      prontuario: alerta.prontuario || "",
      ala_id: alerta.ala_id || "",
      ala_nome: alerta.ala_nome || "",
      leito: alerta.leito || "",
      sexo_ala: alerta.sexo_ala || inferSexoAla(alerta.ala_nome),
      foto: alerta.foto || "",
      riscos: alerta.riscosIds?.length > 0 ? alerta.riscosIds : ["queda"],
      observacaoClinica: alerta.observacaoClinica || "",
      orientacao: alerta.orientacao || "",
      avaliado_por: usuarioAtual.nome,
    });
    setModalOpen(true);
  };

  const selecionarPacienteModal = (pac) => {
    setForm((prev) => ({
      ...prev,
      paciente_id: String(pac.id),
      paciente_nome: pac.nome || "",
      prontuario: pac.prontuario || "",
      ala_id: pac.alaId ? String(pac.alaId) : "",
      ala_nome: pac.alaNome || "",
      leito: pac.leito || "",
      sexo_ala: inferSexoAla(pac.alaNome),
      foto: pac.foto || prev.foto || "",
      observacaoClinica: prev.observacaoClinica || pac.observacoes || "",
    }));
    setBuscaPaciente("");
  };

  const toggleRiscoForm = (riscoId) => {
    setForm((prev) => {
      const exists = prev.riscos.includes(riscoId);
      const nextRiscos = exists
        ? prev.riscos.filter((r) => r !== riscoId)
        : [...prev.riscos, riscoId];
      const padroes = nextRiscos
        .map((id) => TIPOS_RISCO.find((t) => t.id === id)?.orientacaoPadrao)
        .filter(Boolean);
      return {
        ...prev,
        riscos: nextRiscos,
        orientacao:
          !prev.orientacao.trim() ||
          TIPOS_RISCO.some((t) => t.orientacaoPadrao === prev.orientacao.trim())
            ? padroes[0] || ""
            : prev.orientacao,
      };
    });
  };

  const salvarAlerta = async (e) => {
    e.preventDefault();
    if (!form.paciente_nome.trim()) {
      toast.error("Selecione um paciente.");
      return;
    }
    if (form.riscos.length === 0) {
      toast.error("Selecione pelo menos um tipo de risco.");
      return;
    }

    const agora = new Date().toISOString();
    const hasVermelho = form.riscos.some(
      (id) => TIPOS_RISCO.find((t) => t.id === id)?.nivel === "vermelho"
    );
    const orientacaoCombinada = form.observacaoClinica.trim()
      ? `${form.orientacao.trim()} || ${form.observacaoClinica.trim()}`
      : form.orientacao.trim();

    setSaving(true);
    try {
      if (form.paciente_id && form.foto) {
        const pac = pacienteById.get(String(form.paciente_id));
        if (pac && pac.foto !== form.foto) {
          await db.entities.Paciente.update(pac.id, { foto: form.foto });
        }
      }

      const payload = {
        paciente_id: form.paciente_id || `manual-${Date.now()}`,
        paciente_nome: form.paciente_nome.trim(),
        prontuario: form.prontuario.trim() || null,
        ala_id: form.ala_id || null,
        ala_nome: form.ala_nome.trim() || null,
        leito: form.leito.trim() || null,
        sexo_ala: form.sexo_ala,
        foto: form.foto || null,
        nivel: hasVermelho ? "vermelho" : "laranja",
        riscos_json: JSON.stringify(form.riscos),
        orientacao: orientacaoCombinada || null,
        avaliado_por: form.avaliado_por.trim() || usuarioAtual.nome,
        avaliado_em: agora,
        ativo: true,
        updated_at: agora,
      };

      if (editingAlerta) {
        await db.entities.AlertaRiscoPaciente.update(editingAlerta.id, payload);
        toast.success("Alerta atualizado no painel TV ZORION Sentinela!");
      } else {
        await db.entities.AlertaRiscoPaciente.create({
          id: crypto.randomUUID(),
          ...payload,
          confirmacoes_json: "[]",
          created_at: agora,
        });
        toast.success("Alerta ativado no painel TV ZORION Sentinela!");
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["sentinela_alertas"] }),
        queryClient.invalidateQueries({ queryKey: ["pacientes"] }),
      ]);
      setModalOpen(false);
    } catch (err) {
      toast.error("Erro ao salvar alerta: " + (err?.message || err));
    } finally {
      setSaving(false);
    }
  };

  const registrarConfirmacaoLeitura = async (e) => {
    e.preventDefault();
    if (!confirmModalAlerta) return;
    if (!confirmNome.trim()) {
      toast.error("Informe o nome do profissional.");
      return;
    }

    const agora = new Date().toISOString();
    const novaConfirmacao = {
      profissional: confirmNome.trim(),
      observacao: confirmObs.trim() || `Ciência confirmada via ${origem}`,
      data_hora: agora,
    };
    const listaAtual = [
      novaConfirmacao,
      ...(confirmModalAlerta.confirmacoes || []),
    ].slice(0, 30);

    setSaving(true);
    try {
      await db.entities.AlertaRiscoPaciente.update(confirmModalAlerta.id, {
        confirmacoes_json: JSON.stringify(listaAtual),
        updated_at: agora,
      });
      await queryClient.invalidateQueries({ queryKey: ["sentinela_alertas"] });
      setConfirmModalAlerta(null);
      setConfirmObs("");
      toast.success(`Leitura confirmada por ${novaConfirmacao.profissional}!`);
    } catch (err) {
      toast.error("Erro ao registrar confirmação: " + (err?.message || err));
    } finally {
      setSaving(false);
    }
  };

  const alternarStatusAlerta = async (alerta) => {
    try {
      await db.entities.AlertaRiscoPaciente.update(alerta.id, {
        ativo: !alerta.ativoEfetivo,
        updated_at: new Date().toISOString(),
      });
      await queryClient.invalidateQueries({ queryKey: ["sentinela_alertas"] });
      toast.success(
        alerta.ativoEfetivo
          ? "Alerta encerrado na TV Sentinela."
          : "Alerta reativado na TV Sentinela!"
      );
    } catch (err) {
      toast.error("Erro ao alterar status: " + (err?.message || err));
    }
  };

  const excluirAlerta = async (alerta) => {
    if (!window.confirm(`Excluir o alerta de ${alerta.paciente_nome}?`)) return;
    try {
      await db.entities.AlertaRiscoPaciente.delete(alerta.id);
      await queryClient.invalidateQueries({ queryKey: ["sentinela_alertas"] });
      toast.success("Alerta removido.");
    } catch (err) {
      toast.error("Erro ao excluir alerta: " + (err?.message || err));
    }
  };

  const ativosCount = alertasEnriquecidos.filter((a) => a.ativoEfetivo).length;
  const vermelhosCount = alertasEnriquecidos.filter(
    (a) => a.ativoEfetivo && a.nivelEfetivo === "vermelho"
  ).length;
  const laranjasCount = alertasEnriquecidos.filter(
    (a) => a.ativoEfetivo && a.nivelEfetivo === "laranja"
  ).length;
  const vencidosCount = alertasEnriquecidos.filter(
    (a) => a.ativoEfetivo && a.reavaliacao?.vencida
  ).length;
  const semCienciaCount = alertasEnriquecidos.filter(
    (a) => a.ativoEfetivo && !a.cienciaTurno
  ).length;

  return (
    <div className="space-y-4">
      {/* Cabeçalho da Gestão */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-extrabold text-slate-900">
                Alertas de Risco — ZORION Sentinela (TV)
              </h2>
              <Badge className="bg-rose-600 text-white text-[10px] font-bold gap-1">
                <Radio className="w-3 h-3 animate-pulse" />
                {vermelhosCount} Alto
              </Badge>
              <Badge className="bg-amber-500 text-white text-[10px] font-bold">
                {laranjasCount} Médio
              </Badge>
              <Badge variant="outline" className="text-[10px] font-bold text-slate-600">
                {ativosCount} Ativo(s)
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Alterações feitas aqui por <strong>{origem}</strong> atualizam automaticamente a TV do ZORION Sentinela (somente visualização).
            </p>
          </div>
        </div>

        <Button
          onClick={abrirNovoAlerta}
          className="h-9 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white gap-1.5 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Nova Avaliação de Risco
        </Button>
      </div>

      {/* Filtros */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-3 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por paciente, prontuário, risco ou avaliador..."
            className="pl-9 h-9 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "todos", label: `Todos (${ativosCount})` },
            { id: "sem_ciencia", label: `Sem ciência ${turnoAtual.labelCurto} (${semCienciaCount})` },
            { id: "vencidos", label: `Reavaliar >24h (${vencidosCount})` },
          ].map((op) => (
            <button
              key={op.id}
              type="button"
              onClick={() => setFiltroPendencia(op.id)}
              className={cn(
                "h-9 px-2.5 rounded-lg border text-xs font-bold transition-all cursor-pointer",
                filtroPendencia === op.id
                  ? "bg-blue-600 border-blue-600 text-white shadow-xs"
                  : op.id === "vencidos" && vencidosCount > 0
                  ? "bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100"
                  : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
              )}
            >
              {op.label}
            </button>
          ))}
        </div>

        <select
          value={filtroAla}
          onChange={(e) => setFiltroAla(e.target.value)}
          className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 outline-none cursor-pointer sm:w-56"
        >
          <option value="todas">Todas as alas</option>
          {Array.from(
            new Set([
              ...(alas || []).map((a) => a.nome).filter(Boolean),
              ...alertasEnriquecidos.map((a) => a.ala_nome).filter(Boolean),
            ])
          )
            .sort((a, b) => a.localeCompare(b))
            .map((ala) => (
              <option key={ala} value={ala}>
                {ala}
              </option>
            ))}
        </select>
      </div>

      {/* Lista de Alertas */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-2.5">
        {listaFiltrada.length === 0 ? (
          <div className="text-center py-12 text-xs text-slate-500">
            Nenhum alerta de risco encontrado para o filtro atual.
          </div>
        ) : (
          listaFiltrada.map((alerta) => (
            <div
              key={alerta.id}
              className={cn(
                "p-3.5 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3",
                !alerta.ativoEfetivo
                  ? "bg-slate-50 border-slate-200 opacity-70"
                  : alerta.nivelEfetivo === "vermelho"
                  ? "bg-rose-50/30 border-rose-200"
                  : "bg-amber-50/30 border-amber-200"
              )}
            >
              <div className="flex items-start gap-3">
                <div className="w-12 h-14 rounded-xl border border-slate-200 bg-white overflow-hidden flex items-center justify-center shrink-0">
                  {alerta.foto ? (
                    <img
                      src={alerta.foto}
                      alt={alerta.paciente_nome}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-5 h-5 text-slate-300" />
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-extrabold text-sm text-slate-900">
                      {alerta.paciente_nome}
                    </span>
                    {alerta.prontuario && (
                      <Badge variant="outline" className="font-mono text-[10px]">
                        Pront. {alerta.prontuario}
                      </Badge>
                    )}
                    <Badge className="bg-blue-50 text-blue-800 border border-blue-200 text-[10px]">
                      {alerta.ala_nome}
                      {alerta.leito ? ` · Leito ${alerta.leito}` : ""}
                    </Badge>
                    {!alerta.ativoEfetivo && (
                      <Badge variant="outline" className="text-[10px] text-slate-500">
                        Encerrado
                      </Badge>
                    )}
                    {alerta.ativoEfetivo && alerta.reavaliacao?.vencida && (
                      <Badge className="bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        Reavaliar (&gt;24h)
                      </Badge>
                    )}
                    {alerta.ativoEfetivo &&
                      (alerta.cienciaTurno ? (
                        <Badge className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          Ciência OK ({turnoAtual.labelCurto})
                        </Badge>
                      ) : (
                        <Badge className="bg-rose-50 text-rose-800 border border-rose-200 text-[10px] font-bold gap-1">
                          <Clock className="w-3 h-3" />
                          Sem ciência ({turnoAtual.labelCurto})
                        </Badge>
                      ))}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {alerta.riscosObjs.map((r) => (
                      <Badge
                        key={r.id}
                        className={cn(
                          "text-[10px] font-bold text-white",
                          r.nivel === "vermelho" ? "bg-rose-600" : "bg-amber-500"
                        )}
                      >
                        {r.labelCompleto}
                      </Badge>
                    ))}
                  </div>

                  {alerta.orientacao && (
                    <p className="text-xs text-slate-700 font-medium">
                      Conduta: {alerta.orientacao}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-slate-500">
                    <span>
                      Avaliado em <strong>{formatDataHora(alerta.avaliado_em)}</strong> por{" "}
                      <strong>{alerta.avaliado_por || "—"}</strong>
                    </span>
                    <span>
                      Confirmações de leitura:{" "}
                      <strong>{alerta.confirmacoes.length}</strong>
                      {alerta.confirmacoes[0]
                        ? ` (última: ${alerta.confirmacoes[0].profissional} em ${formatDataHora(
                            alerta.confirmacoes[0].data_hora
                          )})`
                        : ""}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <Button
                  size="sm"
                  onClick={() => {
                    setConfirmNome(usuarioAtual.nome);
                    setConfirmObs("");
                    setConfirmModalAlerta(alerta);
                  }}
                  className="h-8 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Confirmar Leitura
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => abrirEditarAlerta(alerta)}
                  className="h-8 text-xs font-semibold bg-white gap-1"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Reavaliar
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => alternarStatusAlerta(alerta)}
                  className="h-8 text-xs font-semibold bg-white gap-1"
                >
                  <PowerOff className="w-3.5 h-3.5" />
                  {alerta.ativoEfetivo ? "Encerrar" : "Reativar"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => excluirAlerta(alerta)}
                  className="h-8 w-8 p-0 text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                  title="Excluir alerta"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal: Nova / Editar Avaliação de Risco */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-600" />
              {editingAlerta
                ? "Reavaliar Risco do Paciente"
                : "Nova Avaliação de Risco — ZORION Sentinela"}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Os dados salvos aparecem automaticamente na TV do ZORION Sentinela.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={salvarAlerta} className="space-y-4 py-1">
            {!editingAlerta && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 space-y-2">
                <Label className="text-xs font-bold text-blue-900">
                  Buscar Paciente Internado
                </Label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <Input
                    value={buscaPaciente}
                    onChange={(e) => setBuscaPaciente(e.target.value)}
                    placeholder="Digite nome, prontuário ou ala..."
                    className="h-8.5 pl-8 bg-white text-xs"
                  />
                </div>
                {sugestoesPacientes.length > 0 && (
                  <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                    {sugestoesPacientes.map((pac) => (
                      <button
                        key={pac.id}
                        type="button"
                        onClick={() => selecionarPacienteModal(pac)}
                        className="w-full px-3 py-2 text-left text-xs hover:bg-blue-50 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {pac.foto ? (
                            <img
                              src={pac.foto}
                              alt=""
                              className="w-6 h-6 rounded-full object-cover shrink-0"
                            />
                          ) : (
                            <User className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span className="font-bold text-slate-900 truncate">
                            {pac.nome}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-blue-700 shrink-0">
                          {pac.prontuario ? `#${pac.prontuario} · ` : ""}
                          {pac.alaNome || "Sem ala"}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <Label className="text-xs font-bold">Nome do Paciente *</Label>
                <Input
                  value={form.paciente_nome}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, paciente_nome: e.target.value }))
                  }
                  placeholder="Nome completo"
                  className="h-9 text-xs"
                  required
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Prontuário</Label>
                <Input
                  value={form.prontuario}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, prontuario: e.target.value }))
                  }
                  placeholder="Ex: 0147"
                  className="h-9 text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Leito</Label>
                <Input
                  value={form.leito}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, leito: e.target.value }))
                  }
                  placeholder="Ex: 04"
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Ala</Label>
                <Select
                  value={form.ala_nome}
                  onValueChange={(val) => {
                    const found = (alas || []).find((a) => a.nome === val);
                    setForm((p) => ({
                      ...p,
                      ala_id: found?.id ? String(found.id) : "",
                      ala_nome: val,
                      sexo_ala: inferSexoAla(val),
                    }));
                  }}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Selecione a ala" />
                  </SelectTrigger>
                  <SelectContent>
                    {(alas || []).map((a) => (
                      <SelectItem key={a.id} value={a.nome}>
                        {a.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Filtro de Ala (TV)</Label>
                <Select
                  value={form.sexo_ala}
                  onValueChange={(val) =>
                    setForm((p) => ({ ...p, sexo_ala: val }))
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="masculina">Ala Masculina</SelectItem>
                    <SelectItem value="feminina">Ala Feminina</SelectItem>
                    <SelectItem value="outra">Outra / Geral</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <PacienteFotoCapture
              compact
              value={form.foto}
              onChange={(val) => setForm((p) => ({ ...p, foto: val }))}
              label="Foto do Paciente (puxada da Recepção / NIR ou atualizada aqui)"
            />

            <div className="space-y-2">
              <Label className="text-xs font-bold">
                Tipos de Alerta de Risco *
              </Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {TIPOS_RISCO.map((risco) => {
                  const selected = form.riscos.includes(risco.id);
                  return (
                    <button
                      key={risco.id}
                      type="button"
                      onClick={() => toggleRiscoForm(risco.id)}
                      className={cn(
                        "p-2.5 rounded-xl border text-left transition-all flex items-start gap-2 cursor-pointer",
                        selected
                          ? risco.nivel === "vermelho"
                            ? "bg-rose-50 border-rose-500 text-rose-900 ring-1 ring-rose-300"
                            : "bg-amber-50 border-amber-500 text-amber-900 ring-1 ring-amber-300"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      )}
                    >
                      <span
                        className={cn(
                          "w-3 h-3 rounded-full mt-0.5 shrink-0",
                          risco.nivel === "vermelho" ? "bg-rose-600" : "bg-amber-500"
                        )}
                      />
                      <div>
                        <span className="text-[10px] font-black uppercase block opacity-75">
                          {risco.nivel === "vermelho"
                            ? "Vermelho · ALTO"
                            : "Laranja · MÉDIO"}
                        </span>
                        <span className="text-xs font-bold leading-snug">
                          {risco.labelCompleto}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Observações Clínicas
              </Label>
              <Input
                value={form.observacaoClinica}
                onChange={(e) =>
                  setForm((p) => ({ ...p, observacaoClinica: e.target.value }))
                }
                placeholder="Ex: Paciente agitado, histórico de surtos."
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Conduta / Orientação para Enfermagem (narrada na TV)
              </Label>
              <Textarea
                rows={2}
                value={form.orientacao}
                onChange={(e) =>
                  setForm((p) => ({ ...p, orientacao: e.target.value }))
                }
                placeholder="Ex: Acompanhar durante a locomoção."
                className="text-xs resize-none"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">
                Avaliação realizada por
              </Label>
              <Input
                value={form.avaliado_por}
                onChange={(e) =>
                  setForm((p) => ({ ...p, avaliado_por: e.target.value }))
                }
                className="h-9 text-xs"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold"
              >
                {editingAlerta ? "Salvar Reavaliação" : "Ativar na TV Sentinela"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Confirmação de Leitura */}
      <Dialog
        open={Boolean(confirmModalAlerta)}
        onOpenChange={(open) => !open && setConfirmModalAlerta(null)}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-emerald-600" />
              Confirmar Leitura pela Enfermagem
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Registra ciência sobre os riscos de{" "}
              <strong>{confirmModalAlerta?.paciente_nome}</strong>.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={registrarConfirmacaoLeitura} className="space-y-3 py-1">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Profissional *</Label>
              <Input
                value={confirmNome}
                onChange={(e) => setConfirmNome(e.target.value)}
                className="h-9 text-xs"
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Observação (opcional)</Label>
              <Input
                value={confirmObs}
                onChange={(e) => setConfirmObs(e.target.value)}
                placeholder="Ex: Grades elevadas e pulseira conferida"
                className="h-9 text-xs"
              />
            </div>

            {confirmModalAlerta?.confirmacoes?.length > 0 && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-1.5 max-h-32 overflow-y-auto">
                <p className="text-[10px] font-bold uppercase text-slate-500">
                  Últimas confirmações registradas
                </p>
                {confirmModalAlerta.confirmacoes.slice(0, 5).map((c, idx) => (
                  <div
                    key={idx}
                    className="text-[11px] text-slate-700 flex items-center justify-between gap-2"
                  >
                    <span className="font-semibold truncate">{c.profissional}</span>
                    <span className="font-mono text-[10px] text-slate-500 shrink-0">
                      {formatDataHora(c.data_hora)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmModalAlerta(null)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                Confirmar Ciência
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

