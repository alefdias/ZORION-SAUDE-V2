import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/db";
import { normalizeSearch } from "@/utils/searchUtils";
import PacienteFotoCapture from "@/components/shared/PacienteFotoCapture";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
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
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Play,
  Sparkles,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

const EQUIPE_DEFAULT = {
  enfermeiro: { feito: false, obs: "" },
  assistente_social: { feito: false, obs: "" },
  psicologo: { feito: false, obs: "" },
  medico: { feito: false, obs: "" },
};

const EQUIPE_ROLES = [
  { key: "enfermeiro", label: "Enfermeiro(a)" },
  { key: "assistente_social", label: "Assistente Social" },
  { key: "psicologo", label: "Psicólogo(a)" },
  { key: "medico", label: "Médico(a)" },
];

function parseEquipe(raw) {
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
      enfermeiro: { ...EQUIPE_DEFAULT.enfermeiro, ...(parsed?.enfermeiro || {}) },
      assistente_social: {
        ...EQUIPE_DEFAULT.assistente_social,
        ...(parsed?.assistente_social || {}),
      },
      psicologo: { ...EQUIPE_DEFAULT.psicologo, ...(parsed?.psicologo || {}) },
      medico: { ...EQUIPE_DEFAULT.medico, ...(parsed?.medico || {}) },
    };
  } catch {
    return { ...EQUIPE_DEFAULT };
  }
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

function minutosEspera(iso) {
  if (!iso) return 0;
  const diff = Date.now() - new Date(iso).getTime();
  return Math.max(0, Math.round(diff / 60000));
}

function calcularProximoProntuario(pacientes = []) {
  let maior = 0;
  (pacientes || []).forEach((p) => {
    const digits = String(p?.prontuario || "").replace(/\D/g, "");
    if (digits) {
      const n = parseInt(digits, 10);
      if (!Number.isNaN(n) && n > maior) maior = n;
    }
  });
  return String(maior + 1).padStart(6, "0");
}

export default function NIRAcolhimentoTab({
  pacientes = [],
  alas = [],
  regulador = {},
  onAfterChange,
}) {
  const queryClient = useQueryClient();
  const [filtro, setFiltro] = useState("fila");
  const [equipeModal, setEquipeModal] = useState(null);
  const [equipeForm, setEquipeForm] = useState(EQUIPE_DEFAULT);
  const [decisaoModal, setDecisaoModal] = useState(null);
  const [decisaoTipo, setDecisaoTipo] = useState("Internado");
  const [prontuarioInput, setProntuarioInput] = useState("");
  const [alaNome, setAlaNome] = useState("");
  const [leitoInput, setLeitoInput] = useState("");
  const [fotoInput, setFotoInput] = useState("");
  const [motivoDesfecho, setMotivoDesfecho] = useState("");
  const [saving, setSaving] = useState(false);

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
    refetchInterval: 3000,
  });

  const lista = useMemo(
    () =>
      (atendimentos || [])
        .filter((a) => !a.deleted_at && a.status !== "Na Recepção")
        .sort((a, b) =>
          String(b.hora_encaminhado_nir || b.hora_chegada || "").localeCompare(
            String(a.hora_encaminhado_nir || a.hora_chegada || "")
          )
        ),
    [atendimentos]
  );

  const filtrados = useMemo(() => {
    if (filtro === "fila") {
      return lista.filter((a) =>
        ["Aguardando NIR", "Em acolhimento no NIR"].includes(a.status)
      );
    }
    if (filtro === "todos") return lista;
    return lista.filter((a) => a.status === filtro);
  }, [lista, filtro]);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["recepcao-atendimentos"] }),
      queryClient.invalidateQueries({ queryKey: ["nir-pacientes"] }),
      queryClient.invalidateQueries({ queryKey: ["pacientes"] }),
    ]);
    if (typeof onAfterChange === "function") await onAfterChange();
  };

  const iniciarAcolhimento = async (item) => {
    try {
      await db.entities.RecepcaoAtendimento.update(item.id, {
        status: "Em acolhimento no NIR",
        hora_inicio_nir: item.hora_inicio_nir || new Date().toISOString(),
        regulador_nir_nome: regulador?.nome || "NIR",
      });
      await invalidate();
      toast.success(`Acolhimento iniciado para ${item.paciente_nome}.`);
    } catch (error) {
      toast.error(`Erro ao iniciar acolhimento: ${error?.message || error}`);
    }
  };

  const abrirEquipe = (item) => {
    setEquipeModal(item);
    setEquipeForm(parseEquipe(item.equipe_nir_json));
  };

  const salvarEquipe = async () => {
    if (!equipeModal) return;
    setSaving(true);
    try {
      await db.entities.RecepcaoAtendimento.update(equipeModal.id, {
        equipe_nir_json: JSON.stringify(equipeForm),
        status:
          equipeModal.status === "Aguardando NIR"
            ? "Em acolhimento no NIR"
            : equipeModal.status,
        hora_inicio_nir:
          equipeModal.hora_inicio_nir || new Date().toISOString(),
        regulador_nir_nome: regulador?.nome || "NIR",
      });
      await invalidate();
      setEquipeModal(null);
      toast.success("Avaliação da equipe NIR salva.");
    } catch (error) {
      toast.error(`Erro ao salvar avaliação: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const abrirDecisao = (item, tipoInicial = "Internado") => {
    setDecisaoModal(item);
    setDecisaoTipo(tipoInicial);
    setProntuarioInput(
      item.prontuario_liberado || calcularProximoProntuario(pacientes)
    );
    setAlaNome(item.ala_nome || alas[0]?.nome || "");
    setLeitoInput(item.leito || "");
    const pacExistente = item.paciente_id
      ? (pacientes || []).find((p) => String(p.id) === String(item.paciente_id))
      : null;
    setFotoInput(item.foto || pacExistente?.foto || "");
    setMotivoDesfecho(item.motivo_desfecho || "");
  };

  const confirmarDecisao = async (event) => {
    event.preventDefault();
    if (!decisaoModal) return;

    const agora = new Date().toISOString();

    if (decisaoTipo === "Internado") {
      const pront = prontuarioInput.trim();
      if (!pront) {
        toast.error("Informe ou gere o número de prontuário para internar.");
        return;
      }
      if (!alaNome.trim()) {
        toast.error("Selecione a ala de internação.");
        return;
      }
      // Validação anti-duplicidade de prontuário para pacientes diferentes
      const conflito = (pacientes || []).find(
        (p) =>
          !p.deleted_at &&
          String(p.prontuario || "").trim() === pront &&
          String(p.id) !== String(decisaoModal.paciente_id || "")
      );
      if (conflito) {
        toast.error(
          `O prontuário ${pront} já pertence a ${conflito.nome}. Gere outro número ou verifique se é o mesmo paciente.`
        );
        return;
      }

      const alaObj = (alas || []).find(
        (a) => normalizeSearch(a.nome) === normalizeSearch(alaNome)
      );

      setSaving(true);
      try {
        let pacienteId = decisaoModal.paciente_id || "";
        const dadosPaciente = {
          nome: decisaoModal.paciente_nome,
          prontuario: pront,
          cpf: decisaoModal.cpf || null,
          rg: decisaoModal.rg || null,
          cns: decisaoModal.cns || null,
          nome_mae: decisaoModal.nome_mae || null,
          telefone: decisaoModal.telefone || null,
          municipio: decisaoModal.municipio || null,
          dataNascimento: decisaoModal.data_nascimento || null,
          alaId: alaObj?.id || null,
          alaNome: alaObj?.nome || alaNome,
          leito: leitoInput.trim() || null,
          foto: fotoInput || null,
          status: "Ativo",
        };

        const existente = pacienteId
          ? (pacientes || []).find((p) => String(p.id) === String(pacienteId))
          : null;

        if (existente) {
          await db.entities.Paciente.update(existente.id, dadosPaciente);
        } else {
          const criado = await db.entities.Paciente.create({
            ...dadosPaciente,
            observacoes: `Admitido via Recepção/NIR (${decisaoModal.codigo_atendimento || ""}) por ${regulador?.nome || "NIR"}.`,
            created_at: agora,
          });
          pacienteId = criado?.id || "";
        }

        await db.entities.RecepcaoAtendimento.update(decisaoModal.id, {
          status: "Internado",
          desfecho: "Internado",
          paciente_id: pacienteId || null,
          prontuario_liberado: pront,
          ala_id: alaObj?.id || null,
          ala_nome: alaObj?.nome || alaNome,
          leito: leitoInput.trim() || null,
          foto: fotoInput || null,
          motivo_desfecho: motivoDesfecho.trim() || null,
          hora_inicio_nir: decisaoModal.hora_inicio_nir || agora,
          hora_fim_nir: agora,
          regulador_nir_nome: regulador?.nome || "NIR",
        });

        await invalidate();
        setDecisaoModal(null);
        toast.success(
          `Internação concluída! Prontuário ${pront} liberado — paciente já disponível para o Médico prescrever.`
        );
      } catch (error) {
        toast.error(`Erro ao finalizar internação: ${error?.message || error}`);
      } finally {
        setSaving(false);
      }
      return;
    }

    // Recusado ou Liberado após consulta (NÃO desperdiça número de prontuário!)
    if (decisaoTipo === "Recusado" && !motivoDesfecho.trim()) {
      toast.error("Informe o motivo da recusa ou redirecionamento.");
      return;
    }

    setSaving(true);
    try {
      await db.entities.RecepcaoAtendimento.update(decisaoModal.id, {
        status: decisaoTipo,
        desfecho:
          decisaoTipo === "Recusado"
            ? "Recusado / Não internado"
            : "Liberado após consulta",
        motivo_desfecho: motivoDesfecho.trim() || null,
        hora_inicio_nir: decisaoModal.hora_inicio_nir || agora,
        hora_fim_nir: agora,
        regulador_nir_nome: regulador?.nome || "NIR",
      });
      await invalidate();
      setDecisaoModal(null);
      toast.success(
        decisaoTipo === "Recusado"
          ? "Atendimento encerrado como Recusado (prontuário não gerado)."
          : "Paciente liberado após avaliação no NIR."
      );
    } catch (error) {
      toast.error(`Erro ao encerrar acolhimento: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="rounded-2xl border-slate-200/80 p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Acolhimento vindo da Recepção (Porta de Entrada NIR)
            </h2>
            <p className="text-xs text-slate-500">
              Acompanhe os pacientes encaminhados pela Recepção, registre a passagem pela equipe multiprofissional e libere o prontuário somente ao confirmar a internação.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "fila", label: "Na fila / Em acolhimento" },
              { id: "Internado", label: "Internados" },
              { id: "Recusado", label: "Recusados" },
              { id: "todos", label: "Todos" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFiltro(f.id)}
                className={
                  filtro === f.id
                    ? "rounded-xl bg-blue-600 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                    : "rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                }
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Chegada / Espera</TableHead>
              <TableHead>Paciente</TableHead>
              <TableHead>Equipe NIR</TableHead>
              <TableHead>Prontuário</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtrados.map((item) => {
              const eq = parseEquipe(item.equipe_nir_json);
              const feitos = EQUIPE_ROLES.filter((r) => eq[r.key]?.feito);
              const esperaMin = minutosEspera(
                item.hora_encaminhado_nir || item.hora_chegada
              );
              const emAberto = ["Aguardando NIR", "Em acolhimento no NIR"].includes(
                item.status
              );
              return (
                <TableRow key={item.id}>
                  <TableCell className="text-xs">
                    <div className="font-mono font-bold text-slate-900">
                      {item.codigo_atendimento}
                    </div>
                    <div className="text-[10.5px] text-slate-500">
                      Chegada {fmtHora(item.hora_chegada)} · NIR{" "}
                      {fmtHora(item.hora_encaminhado_nir)}
                    </div>
                    {emAberto && (
                      <div className="mt-0.5 inline-flex items-center gap-1 text-[10.5px] font-semibold text-amber-700">
                        <Clock className="h-3 w-3" /> {esperaMin} min
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <span>{item.paciente_nome}</span>
                      {item.prioridade === "Urgente" && (
                        <Badge className="bg-rose-600 text-white border-0 text-[9.5px]">
                          Urgente
                        </Badge>
                      )}
                    </div>
                    <div className="text-[10.5px] text-slate-500">
                      {item.origem_chegada}
                      {item.acompanhante_nome
                        ? ` · Acomp.: ${item.acompanhante_nome}`
                        : ""}
                    </div>
                    {item.motivo_chegada && (
                      <div className="mt-0.5 max-w-[260px] truncate text-[10.5px] text-slate-500 italic">
                        {item.motivo_chegada}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="flex flex-wrap gap-1">
                      {EQUIPE_ROLES.map((r) => (
                        <span
                          key={r.key}
                          className={
                            eq[r.key]?.feito
                              ? "rounded-md bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700"
                              : "rounded-md bg-slate-50 border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-400"
                          }
                        >
                          {r.label.split("(")[0].slice(0, 6)}
                        </span>
                      ))}
                    </div>
                    <span className="text-[10px] text-slate-400">
                      {feitos.length}/4 avaliações
                    </span>
                  </TableCell>
                  <TableCell className="text-xs">
                    {item.prontuario_liberado ? (
                      <Badge className="bg-blue-50 text-blue-700 border border-blue-200 font-mono font-bold">
                        Nº {item.prontuario_liberado}
                      </Badge>
                    ) : (
                      <span className="text-[11px] italic text-slate-400">
                        Não liberado
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">
                    <Badge
                      variant="outline"
                      className={
                        item.status === "Internado"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : item.status === "Recusado"
                          ? "bg-rose-50 text-rose-700 border-rose-200"
                          : item.status === "Em acolhimento no NIR"
                          ? "bg-blue-50 text-blue-700 border-blue-200"
                          : "bg-amber-50 text-amber-800 border-amber-200"
                      }
                    >
                      {item.status}
                    </Badge>
                    {item.ala_nome && item.status === "Internado" && (
                      <div className="mt-1 text-[10.5px] font-semibold text-emerald-700">
                        {item.ala_nome}
                        {item.leito ? ` · Leito ${item.leito}` : ""}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {item.status === "Aguardando NIR" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => iniciarAcolhimento(item)}
                          className="h-8 gap-1 text-xs"
                        >
                          <Play className="h-3 w-3" /> Iniciar
                        </Button>
                      )}
                      {emAberto && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => abrirEquipe(item)}
                            className="h-8 gap-1 text-xs"
                          >
                            <Users className="h-3.5 w-3.5" /> Equipe
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => abrirDecisao(item, "Internado")}
                            className="h-8 gap-1 bg-blue-600 text-white hover:bg-blue-700 text-xs"
                          >
                            <UserPlus className="h-3.5 w-3.5" /> Finalizar / Internar
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => abrirDecisao(item, "Recusado")}
                            className="h-8 gap-1 border-rose-200 text-rose-600 hover:bg-rose-50 text-xs"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Recusar
                          </Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {filtrados.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-8 text-center text-xs text-slate-500"
                >
                  Nenhum paciente encaminhado pela Recepção neste filtro.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Modal Equipe Multiprofissional do NIR */}
      <Dialog
        open={Boolean(equipeModal)}
        onOpenChange={(open) => !open && setEquipeModal(null)}
      >
        <DialogContent className="max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
              <ClipboardCheck className="h-5 w-5 text-blue-600" />
              Avaliação da Equipe NIR — {equipeModal?.paciente_nome}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Marque os profissionais que já avaliaram o paciente e registre um breve parecer.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {EQUIPE_ROLES.map((role) => {
              const info = equipeForm[role.key] || { feito: false, obs: "" };
              return (
                <div
                  key={role.key}
                  className="rounded-xl border border-slate-200 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      {role.label}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEquipeForm((prev) => ({
                          ...prev,
                          [role.key]: { ...info, feito: !info.feito },
                        }))
                      }
                      className={
                        info.feito
                          ? "rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                          : "rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                      }
                    >
                      {info.feito ? "✔ Avaliado" : "Marcar como avaliado"}
                    </button>
                  </div>
                  <Input
                    value={info.obs}
                    onChange={(e) =>
                      setEquipeForm((prev) => ({
                        ...prev,
                        [role.key]: { ...info, obs: e.target.value },
                      }))
                    }
                    placeholder={`Parecer / observação (${role.label})...`}
                    className="h-8 text-xs"
                  />
                </div>
              );
            })}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEquipeModal(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={salvarEquipe}
              className="bg-blue-600 text-white hover:bg-blue-700"
            >
              {saving ? "Salvando..." : "Salvar avaliação"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Finalizar Acolhimento / Liberação de Prontuário */}
      <Dialog
        open={Boolean(decisaoModal)}
        onOpenChange={(open) => !open && setDecisaoModal(null)}
      >
        <DialogContent className="max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              Decisão do NIR — {decisaoModal?.paciente_nome}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Ao confirmar a internação, o número de prontuário é liberado e o paciente fica imediatamente disponível para prescrição médica.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={confirmarDecisao} className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {[
                {
                  id: "Internado",
                  label: "Internar",
                  icon: CheckCircle2,
                  activeCls: "bg-emerald-600 text-white border-emerald-600",
                },
                {
                  id: "Recusado",
                  label: "Recusar",
                  icon: XCircle,
                  activeCls: "bg-rose-600 text-white border-rose-600",
                },
                {
                  id: "Liberado",
                  label: "Liberar",
                  icon: Users,
                  activeCls: "bg-slate-800 text-white border-slate-800",
                },
              ].map((op) => {
                const Icon = op.icon;
                const active = decisaoTipo === op.id;
                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => setDecisaoTipo(op.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? op.activeCls
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {op.label}
                  </button>
                );
              })}
            </div>

            {decisaoTipo === "Internado" ? (
              <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold text-slate-900">
                      Número do Prontuário *
                    </Label>
                    <button
                      type="button"
                      onClick={() =>
                        setProntuarioInput(calcularProximoProntuario(pacientes))
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" /> Gerar próximo nº
                    </button>
                  </div>
                  <Input
                    value={prontuarioInput}
                    onChange={(e) => setProntuarioInput(e.target.value)}
                    placeholder="Ex: 001425"
                    className="h-9 bg-white font-mono text-xs font-bold"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Ala *</Label>
                    <Select value={alaNome} onValueChange={setAlaNome}>
                      <SelectTrigger className="h-9 bg-white text-xs">
                        <SelectValue placeholder="Selecione a ala" />
                      </SelectTrigger>
                      <SelectContent>
                        {(alas || []).map((ala) => (
                          <SelectItem key={ala.id} value={ala.nome}>
                            {ala.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Leito</Label>
                    <Input
                      value={leitoInput}
                      onChange={(e) => setLeitoInput(e.target.value)}
                      placeholder="Ex: 04, B-02"
                      className="h-9 bg-white text-xs"
                    />
                  </div>
                </div>

                <PacienteFotoCapture
                  compact
                  value={fotoInput}
                  onChange={setFotoInput}
                  label="Foto do Paciente (Recepção / NIR → Sentinela)"
                />
              </div>
            ) : (
              <div className="space-y-1">
                <Label className="text-xs font-semibold">
                  {decisaoTipo === "Recusado"
                    ? "Motivo da recusa / redirecionamento *"
                    : "Observação da liberação"}
                </Label>
                <Textarea
                  rows={3}
                  value={motivoDesfecho}
                  onChange={(e) => setMotivoDesfecho(e.target.value)}
                  placeholder={
                    decisaoTipo === "Recusado"
                      ? "Ex: Sem perfil clínico/psiquiátrico, encaminhado à UPA/CAPS..."
                      : "Paciente avaliado e liberado com orientação/receita..."
                  }
                  className="text-xs"
                  required={decisaoTipo === "Recusado"}
                />
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDecisaoModal(null)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className={
                  decisaoTipo === "Recusado"
                    ? "bg-rose-600 text-white hover:bg-rose-700"
                    : "bg-blue-600 text-white hover:bg-blue-700"
                }
              >
                {saving
                  ? "Salvando..."
                  : decisaoTipo === "Internado"
                  ? "Liberar Prontuário e Internar"
                  : decisaoTipo === "Recusado"
                  ? "Confirmar Recusa"
                  : "Confirmar Liberação"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

