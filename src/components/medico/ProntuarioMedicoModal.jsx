import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Ban,
  CalendarDays,
  ClipboardList,
  ClipboardCheck,
  Droplets,
  FileText,
  FlaskConical,
  HeartPulse,
  History,
  PackageCheck,
  Pencil,
  Pill,
  Plus,
  Printer,
  Stethoscope,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { db } from "@/api/db";
import { Prontuario, listarCiclos } from "@/api/medicoService";
import { isPrescricaoAtiva, isPrescricaoDoPaciente } from "@/utils/prescricaoUtils";
import {
  alertasDoSinal,
  calcularBalanco,
} from "@/utils/enfermagemUtils";
import { DocumentoPrintModal } from "@/components/medico/DocumentoPrintModal";

function horarioInicioBadge(horarioInicio) {
  if (horarioInicio === "22:00") {
    return {
      label: "Início: 22h",
      cls: "bg-indigo-50 text-indigo-700 border-indigo-200",
    };
  }
  if (horarioInicio === "14:00") {
    return {
      label: "Início: 14h",
      cls: "bg-amber-50 text-amber-700 border-amber-200",
    };
  }
  if (horarioInicio === "06:00") {
    return {
      label: "Início: 06h",
      cls: "bg-purple-50 text-purple-700 border-purple-200",
    };
  }
  return {
    label: "Início: 08h",
    cls: "bg-sky-50 text-sky-700 border-sky-200",
  };
}

function TabelaPrescricoesProntuario({
  lista,
  onImprimirReceita,
  onAlterarPrescricao,
  onSuspenderPrescricao,
  mostrarStatus = false,
  selectedIds = null,
  onToggleSelect = null,
  onToggleSelectAll = null,
}) {
  if (!lista || lista.length === 0) {
    return (
      <div className="py-8 text-center text-sm text-slate-500 font-medium border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
        Nenhuma medicação registrada.
      </div>
    );
  }

  const selectable = Array.isArray(selectedIds) && typeof onToggleSelect === "function";
  const listaIds = lista.map((pr) => pr.id);
  const allSelected = selectable && listaIds.length > 0 && listaIds.every((id) => selectedIds.includes(id));

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <Table className="min-w-[720px]">
        <TableHeader className="bg-slate-50">
          <TableRow>
            {selectable && (
              <TableHead className="w-10 text-center">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={() => onToggleSelectAll?.(listaIds, !allSelected)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer accent-blue-600"
                  title={allSelected ? "Desmarcar todas" : "Selecionar todas"}
                />
              </TableHead>
            )}
            <TableHead className="text-[11px] font-bold uppercase text-slate-600">Medicamento</TableHead>
            <TableHead className="text-[11px] font-bold uppercase text-slate-600">Dose</TableHead>
            <TableHead className="text-[11px] font-bold uppercase text-slate-600">Esquema / Início</TableHead>
            <TableHead className="text-[11px] font-bold uppercase text-slate-600">Via</TableHead>
            <TableHead className="text-[11px] font-bold uppercase text-slate-600">Período</TableHead>
            <TableHead className="text-[11px] font-bold uppercase text-slate-600">Prescrito por</TableHead>
            <TableHead className="text-[11px] font-bold uppercase text-slate-600 text-right">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lista.map((pr) => {
            const via = pr.viaAdministracao || pr.via_administracao || "Oral";
            const apresentacao = pr.apresentacao || "Comprimido";
            const conc = (pr.concentracao || "").trim();
            const hasConcInName =
              conc && (pr.medicamentoNome || "").toLowerCase().includes(conc.toLowerCase());
            const totalDia =
              pr.totalDiario ||
              ["dose08", "dose14", "dose22", "dose06"].reduce(
                (acc, k) => acc + (Number(pr[k]) || 0),
                0
              );
            const inicioInfo = horarioInicioBadge(pr.horarioInicio);
            const ativa = isPrescricaoAtiva(pr);
            const dataIni = pr.dataInicio || pr.data_inicio;
            const dataFim = pr.dataFim || pr.data_fim;
            const checked = selectable && selectedIds.includes(pr.id);

            return (
              <TableRow
                key={pr.id}
                className={cn(
                  "hover:bg-slate-50/80 border-b border-slate-100",
                  checked && "bg-blue-50/50"
                )}
              >
                {selectable && (
                  <TableCell className="text-center">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleSelect(pr.id)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer accent-blue-600"
                      title="Incluir na Receita Unificada"
                    />
                  </TableCell>
                )}
                <TableCell className="py-3 max-w-[240px] min-w-[160px] break-words whitespace-normal leading-snug">
                  <div className="font-bold text-slate-900 text-xs sm:text-sm">
                    {pr.medicamentoNome || pr.medicamento_nome || "Medicamento"}
                    {conc && !hasConcInName && (
                      <span className="ml-1 font-medium text-slate-600">({conc})</span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <Badge
                      variant="outline"
                      className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200 rounded font-semibold"
                    >
                      {apresentacao}
                    </Badge>
                    {mostrarStatus && (
                      <Badge
                        variant="outline"
                        className={
                          ativa
                            ? "text-[10px] border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "text-[10px] border-slate-200 bg-slate-100 text-slate-600"
                        }
                      >
                        {pr.status || "Ativa"}
                      </Badge>
                    )}
                  </div>
                </TableCell>

                <TableCell className="text-xs font-medium text-slate-700 whitespace-nowrap">
                  <div className="font-bold text-slate-900">
                    {totalDia > 0 ? `${totalDia} un/dia` : "—"}
                  </div>
                  <span className="text-[10px] text-slate-500 capitalize">
                    {pr.tipoFrequencia === "semanal" && pr.diasSemana
                      ? pr.diasSemana
                      : pr.tipoFrequencia || "Diário"}
                  </span>
                </TableCell>

                <TableCell className="text-xs">
                  <div className="font-mono font-bold text-slate-900">
                    {pr.esquemaPosologico || "—"}
                  </div>
                  <span
                    className={cn(
                      "mt-1 inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold",
                      inicioInfo.cls
                    )}
                  >
                    {inicioInfo.label}
                  </span>
                </TableCell>

                <TableCell className="text-xs font-medium text-slate-700 whitespace-nowrap">
                  {via}
                </TableCell>

                <TableCell className="text-xs text-slate-700 whitespace-nowrap">
                  {dataFim ? (
                    <span className="font-semibold">
                      {fmtDate(dataIni)} a {fmtDate(dataFim)}
                    </span>
                  ) : (
                    <div>
                      <span className="font-semibold">{fmtDate(dataIni)}</span>
                      <span className="block text-[10px] text-emerald-700 font-semibold">
                        Uso contínuo
                      </span>
                    </div>
                  )}
                </TableCell>

                <TableCell className="text-xs text-slate-600">
                  <div className="font-semibold text-slate-800 truncate max-w-[140px]">
                    {pr.medico_nome || "—"}
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono">
                    CRM {pr.medico_crm || "—"}
                  </div>
                </TableCell>

                <TableCell className="text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 w-7 p-0 rounded-lg"
                      onClick={() => onImprimirReceita?.(pr)}
                      title="Imprimir receita"
                    >
                      <Printer className="h-3.5 w-3.5" />
                    </Button>
                    {ativa && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 w-7 p-0 rounded-lg"
                          onClick={() => onAlterarPrescricao?.(pr)}
                          title="Alterar prescrição"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 w-7 p-0 rounded-lg border-rose-200 text-rose-600 hover:bg-rose-50"
                          onClick={() => onSuspenderPrescricao?.(pr)}
                          title="Suspender prescrição"
                        >
                          <Ban className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

const TABS = [
  { id: "resumo", label: "Resumo", icon: Activity },
  { id: "evolucao", label: "Evolução", icon: HeartPulse },
  { id: "prescricoes", label: "Prescrições", icon: Pill },
  { id: "sinais", label: "Sinais Vitais", icon: HeartPulse },
  { id: "balanco", label: "Balanço Hídrico", icon: Droplets },
  { id: "cuidados", label: "Cuidados Enf.", icon: ClipboardCheck },
  { id: "anotacoes", label: "Anotações Enf.", icon: FileText },
  { id: "to", label: "Terapia Ocupacional", icon: HeartPulse },
  { id: "exames", label: "Exames", icon: FlaskConical },
  { id: "alergias", label: "Alergias", icon: AlertTriangle },
  { id: "documentos", label: "Documentos", icon: FileText },
  { id: "dispensacao", label: "Dispensação", icon: ClipboardList },
];

const GRAVIDADES = ["Leve", "Moderada", "Grave", "Choque Anafilático"];
const TIPOS_EXAME = ["Laboratorial", "Imagem", "Cardiológico", "Outro"];
const CATEGORIAS_DOC = ["Relatório Médico", "Atestado", "Declaração", "Laudo", "Outro"];

function fmtDate(value) {
  if (!value) return "—";
  const iso = String(value).slice(0, 10);
  const [ano, mes, dia] = iso.split("-");
  if (!ano || !mes || !dia) return String(value);
  return `${dia}/${mes}/${ano}`;
}

function fmtDateTime(value) {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(value);
  }
}

function coverageTone(value) {
  if (!value) return "text-rose-600";
  const dias = Math.ceil(
    (new Date(`${String(value).slice(0, 10)}T00:00:00`) -
      new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00`)) /
      86400000
  );
  if (dias <= 0) return "text-rose-600";
  if (dias <= 7) return "text-amber-600";
  return "text-emerald-600";
}

export function ProntuarioMedicoModal({
  open,
  onOpenChange,
  patient,
  prescricoes = [],
  ciclos: ciclosProp = [],
  doctor,
  onNovaPrescricao,
  onAlterarPrescricao,
  onSuspenderPrescricao,
  onImprimirReceita,
  onRefresh,
}) {
  const [tab, setTab] = useState("resumo");
  const [evolucoes, setEvolucoes] = useState([]);
  const [exames, setExames] = useState([]);
  const [alergias, setAlergias] = useState([]);
  const [documentos, setDocumentos] = useState([]);
  const [ciclos, setCiclos] = useState(ciclosProp);
  const [saidasPaciente, setSaidasPaciente] = useState([]);
  const [sinaisEnf, setSinaisEnf] = useState([]);
  const [balancosEnf, setBalancosEnf] = useState([]);
  const [cuidadosEnf, setCuidadosEnf] = useState([]);
  const [checagensCuidadoEnf, setChecagensCuidadoEnf] = useState([]);
  const [anotacoesEnf, setAnotacoesEnf] = useState([]);
  const [toAvaliacoes, setToAvaliacoes] = useState([]);
  const [toPlanos, setToPlanos] = useState([]);
  const [toMetas, setToMetas] = useState([]);
  const [toSessoes, setToSessoes] = useState([]);
  const [toAdaptacoes, setToAdaptacoes] = useState([]);
  const [toAltas, setToAltas] = useState([]);
  const [photoZoomOpen, setPhotoZoomOpen] = useState(false);
  const [selectedPrescIds, setSelectedPrescIds] = useState([]);
  const [docPrintState, setDocPrintState] = useState({
    open: false,
    mode: "documento",
    documento: null,
    exames: [],
  });
  const [editDiagOpen, setEditDiagOpen] = useState(false);
  const [diagForm, setDiagForm] = useState({ cid: "", diagnostico: "" });
  const [diagLocal, setDiagLocal] = useState({ cid: "", diagnostico: "" });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [evoForm, setEvoForm] = useState({
    titulo: "Evolução médica",
    descricao: "",
    conduta: "",
    pressao_arterial: "",
    frequencia_cardiaca: "",
    temperatura: "",
    saturacao_o2: "",
    glicemia: "",
  });
  const [exameForm, setExameForm] = useState({
    tipo: "Laboratorial",
    nome_exame: "",
    status: "Solicitado",
    resultado: "",
    laudo_medico: "",
  });
  const [alergiaForm, setAlergiaForm] = useState({
    agente: "",
    tipo: "Medicamentosa",
    gravidade: "Grave",
    reacao: "",
  });
  const [docForm, setDocForm] = useState({
    titulo: "",
    categoria: "Relatório Médico",
    conteudo: "",
  });

  const pacienteId = patient?.id;

  useEffect(() => {
    if (!open || !pacienteId) return;
    let cancelled = false;
    setLoading(true);
    Promise.allSettled([
      Prontuario.listEvolucoes(pacienteId),
      Prontuario.listExames(pacienteId),
      Prontuario.listAlergias(pacienteId),
      Prontuario.listDocumentos(pacienteId),
      listarCiclos({ pacienteId }),
      db.entities.Saida.list(),
      db.entities.EnfermagemSinalVital.list("-data_hora"),
      db.entities.EnfermagemBalancoHidrico.list("-data_hora"),
      db.entities.EnfermagemPrescricaoCuidado.list("-created_at"),
      db.entities.EnfermagemChecagemCuidado.list("-data_hora"),
      db.entities.EnfermagemAnotacao.list("-data_hora"),
      db.entities.TOAvaliacao.list("-data"),
      db.entities.TOPlanoTerapeutico.list("-data_inicio"),
      db.entities.TOMeta.list("prazo"),
      db.entities.TOSessao.list("-data"),
      db.entities.TOAdaptacao.list("-created_at"),
      db.entities.TOPlanoAlta.list("-data_prevista"),
    ])
      .then(([evo, exa, ale, doc, cic, sai, enfSin, enfBal, enfCui, enfChe, enfAno, toAva, toPla, toMet, toSes, toAda, toAlt]) => {
        if (cancelled) return;
        setEvolucoes(evo.status === "fulfilled" ? evo.value : []);
        setExames(exa.status === "fulfilled" ? exa.value : []);
        setAlergias(ale.status === "fulfilled" ? ale.value : []);
        setDocumentos(doc.status === "fulfilled" ? doc.value : []);
        setCiclos(cic.status === "fulfilled" ? cic.value : []);

        const filtrarEnfermagem = (resultado) => {
          const lista =
            resultado.status === "fulfilled" && Array.isArray(resultado.value)
              ? resultado.value
              : [];
          return lista.filter(
            (item) =>
              !item.deleted_at &&
              String(item.paciente_id) === String(pacienteId)
          );
        };

        setSinaisEnf(filtrarEnfermagem(enfSin));
        setBalancosEnf(filtrarEnfermagem(enfBal));
        setCuidadosEnf(
          filtrarEnfermagem(enfCui).filter(
            (cuidado) => String(cuidado.status || "Ativo") === "Ativo"
          )
        );
        setChecagensCuidadoEnf(filtrarEnfermagem(enfChe));
        setAnotacoesEnf(filtrarEnfermagem(enfAno));

        const filtrarTO = (resultado) => {
          const lista =
            resultado.status === "fulfilled" && Array.isArray(resultado.value)
              ? resultado.value
              : [];
          return lista.filter(
            (item) =>
              !item.deleted_at &&
              String(item.paciente_id) === String(pacienteId)
          );
        };
        setToAvaliacoes(filtrarTO(toAva));
        setToPlanos(filtrarTO(toPla));
        setToMetas(filtrarTO(toMet));
        setToSessoes(filtrarTO(toSes));
        setToAdaptacoes(filtrarTO(toAda));
        setToAltas(filtrarTO(toAlt));

        const allSaidas = sai.status === "fulfilled" && Array.isArray(sai.value) ? sai.value : [];
        const nomeAlvo = String(patient?.nome || "").trim().toLowerCase();
        const filtradas = allSaidas
          .filter((s) => {
            if (!s || s.deleted_at) return false;
            if (s.status === "Cancelada" || s.status === "Cancelado") return false;
            if (s.motivo === "Transferência de Estoque") return false;
            const txt = `${s.motivo || ""} ${s.tipo || ""} ${s.medicamento_nome || ""}`.toLowerCase();
            if (txt.includes("[log") || txt.includes("estorno") || txt.includes("exclus") || txt.includes("cancel")) {
              return false;
            }
            const sPacId = String(s.paciente_id || s.pacienteId || "").trim();
            const sPacNome = String(s.paciente_nome || s.pacienteNome || "").trim().toLowerCase();
            return (
              (sPacId && sPacId === String(pacienteId)) ||
              (nomeAlvo && sPacNome && sPacNome === nomeAlvo)
            );
          })
          .sort((a, b) =>
            String(b.data_saida || b.created_at || "").localeCompare(
              String(a.data_saida || a.created_at || "")
            )
          );
        setSaidasPaciente(filtradas);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, pacienteId, patient?.nome]);

  useEffect(() => {
    if (ciclosProp?.length) setCiclos(ciclosProp);
  }, [ciclosProp]);

  useEffect(() => {
    setSelectedPrescIds([]);
    setEditDiagOpen(false);
    const cidAtual = patient?.cid || patient?.cid10 || "";
    const diagAtual = patient?.diagnostico || patient?.observacoes || "";
    setDiagLocal({ cid: cidAtual, diagnostico: diagAtual });
    setDiagForm({ cid: cidAtual, diagnostico: diagAtual });
  }, [pacienteId, open, patient?.cid, patient?.cid10, patient?.diagnostico, patient?.observacoes]);

  const salvarDiagnostico = async () => {
    if (!pacienteId) return;
    setSaving(true);
    try {
      const cidClean = diagForm.cid.trim().toUpperCase();
      const diagClean = diagForm.diagnostico.trim();
      await db.entities.Paciente.update(pacienteId, {
        cid: cidClean,
        diagnostico: diagClean,
        observacoes: diagClean,
      });
      setDiagLocal({ cid: cidClean, diagnostico: diagClean });
      setEditDiagOpen(false);
      toast.success("Diagnóstico e CID-10 atualizados.");
      onRefresh?.();
    } catch (error) {
      toast.error(`Erro ao salvar diagnóstico: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const prescricoesDoPaciente = useMemo(
    () =>
      (Array.isArray(prescricoes) ? prescricoes : []).filter(
        (p) => !p.deleted_at && patient && isPrescricaoDoPaciente(p, patient)
      ),
    [prescricoes, patient]
  );

  const togglePrescSelection = (id) => {
    setSelectedPrescIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllInList = (ids, shouldSelect) => {
    setSelectedPrescIds((prev) => {
      if (shouldSelect) {
        const merged = new Set([...prev, ...ids]);
        return Array.from(merged);
      }
      const removeSet = new Set(ids);
      return prev.filter((id) => !removeSet.has(id));
    });
  };

  const imprimirReceitaSelecionadas = (listaCustom = null) => {
    const escolhidas =
      listaCustom ||
      prescricoesDoPaciente.filter((p) => selectedPrescIds.includes(p.id));
    if (!escolhidas.length) {
      toast.error("Selecione ao menos uma medicação para imprimir a receita unificada.");
      return;
    }
    onImprimirReceita?.(escolhidas, patient);
  };

  const ativas = useMemo(
    () => prescricoesDoPaciente.filter((p) => isPrescricaoAtiva(p)),
    [prescricoesDoPaciente]
  );

  const historicoPrescricoes = useMemo(
    () => prescricoesDoPaciente.filter((p) => !isPrescricaoAtiva(p)),
    [prescricoesDoPaciente]
  );

  const hojeEnf = new Date().toISOString().slice(0, 10);
  const balancoHojeEnf = useMemo(
    () =>
      calcularBalanco(
        balancosEnf.filter(
          (item) =>
            String(item.data_hora || "").slice(0, 10) === hojeEnf
        )
      ),
    [balancosEnf, hojeEnf]
  );
  const ultimoSinalEnf = sinaisEnf[0] || null;
  const alertasUltimoSinalEnf = ultimoSinalEnf
    ? alertasDoSinal(ultimoSinalEnf)
    : [];

  const salvarEvolucao = async () => {
    if (!evoForm.descricao.trim()) {
      toast.error("Descreva a evolução clínica.");
      return;
    }
    setSaving(true);
    try {
      await Prontuario.createEvolucao({
        paciente_id: pacienteId,
        tipo: "Evolução Médica",
        titulo: evoForm.titulo,
        descricao: evoForm.descricao,
        conduta: evoForm.conduta,
        pressao_arterial: evoForm.pressao_arterial,
        frequencia_cardiaca: evoForm.frequencia_cardiaca,
        temperatura: evoForm.temperatura,
        saturacao_o2: evoForm.saturacao_o2,
        glicemia: evoForm.glicemia,
        profissional_nome: doctor?.nome || "Médico",
        profissional_cargo: "Médico",
        profissional_crm: doctor?.crm || "",
      });
      toast.success("Evolução registrada.");
      setEvoForm({
        titulo: "Evolução médica",
        descricao: "",
        conduta: "",
        pressao_arterial: "",
        frequencia_cardiaca: "",
        temperatura: "",
        saturacao_o2: "",
        glicemia: "",
      });
      setEvolucoes(await Prontuario.listEvolucoes(pacienteId));
      onRefresh?.();
    } catch (error) {
      toast.error(`Erro ao registrar evolução: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const solicitarExame = async () => {
    if (!exameForm.nome_exame.trim()) {
      toast.error("Informe o nome do exame.");
      return;
    }
    setSaving(true);
    try {
      await Prontuario.createExame({
        paciente_id: pacienteId,
        tipo: exameForm.tipo,
        nome_exame: exameForm.nome_exame,
        data_solicitacao: new Date().toISOString().slice(0, 10),
        status: exameForm.status,
        resultado: exameForm.resultado,
        laudo_medico: exameForm.laudo_medico,
        solicitante_nome: doctor?.nome || "Médico",
      });
      toast.success("Exame registrado.");
      setExameForm({
        tipo: "Laboratorial",
        nome_exame: "",
        status: "Solicitado",
        resultado: "",
        laudo_medico: "",
      });
      setExames(await Prontuario.listExames(pacienteId));
    } catch (error) {
      toast.error(`Erro ao registrar exame: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const registrarAlergia = async () => {
    if (!alergiaForm.agente.trim()) {
      toast.error("Informe o agente da alergia.");
      return;
    }
    setSaving(true);
    try {
      await Prontuario.createAlergia({
        paciente_id: pacienteId,
        agente: alergiaForm.agente,
        tipo: alergiaForm.tipo,
        gravidade: alergiaForm.gravidade,
        reacao: alergiaForm.reacao,
        registrado_por: doctor?.nome || "Médico",
      });
      toast.success("Alergia registrada.");
      setAlergiaForm({ agente: "", tipo: "Medicamentosa", gravidade: "Grave", reacao: "" });
      setAlergias(await Prontuario.listAlergias(pacienteId));
    } catch (error) {
      toast.error(`Erro ao registrar alergia: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const emitirDocumento = async () => {
    if (!docForm.titulo.trim() || !docForm.conteudo.trim()) {
      toast.error("Informe título e conteúdo do documento.");
      return;
    }
    setSaving(true);
    try {
      await Prontuario.createDocumento({
        paciente_id: pacienteId,
        titulo: docForm.titulo,
        categoria: docForm.categoria,
        conteudo: docForm.conteudo,
        responsavel_nome: doctor?.nome || "Médico",
        responsavel_cargo: "Médico",
      });
      toast.success("Documento emitido.");
      setDocForm({ titulo: "", categoria: "Relatório Médico", conteudo: "" });
      setDocumentos(await Prontuario.listDocumentos(pacienteId));
    } catch (error) {
      toast.error(`Erro ao emitir documento: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[96vw] max-w-6xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white rounded-2xl">
        <DialogHeader className="border-b border-slate-200 px-4 sm:px-6 py-4 bg-white shrink-0">
          <div className="flex items-center gap-3.5 pr-8">
            {/* Foto do Paciente (clique para ampliar se houver foto) */}
            {patient?.foto ? (
              <button
                type="button"
                onClick={() => setPhotoZoomOpen(true)}
                title="Clique para ampliar a foto do paciente"
                className="w-14 h-14 rounded-2xl overflow-hidden border-2 border-blue-200 shadow-xs shrink-0 hover:ring-2 hover:ring-blue-400 transition-all cursor-pointer bg-slate-100"
              >
                <img
                  src={patient.foto}
                  alt={patient?.nome || "Paciente"}
                  className="w-full h-full object-cover"
                />
              </button>
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-600 text-white flex items-center justify-center font-black text-lg shadow-xs shrink-0">
                {String(patient?.nome || "P")
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((part) => part[0])
                  .join("")
                  .toUpperCase()}
              </div>
            )}

            <div className="min-w-0">
              <DialogTitle className="flex items-center gap-2 text-lg sm:text-xl font-black text-slate-900">
                <Stethoscope className="h-5 w-5 text-blue-600 shrink-0 hidden sm:block" />
                <span className="truncate">Prontuário de {patient?.nome || "paciente"}</span>
              </DialogTitle>
              <DialogDescription className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Prontuário <strong className="font-mono text-slate-800">{patient?.prontuario || "—"}</strong> ·{" "}
                {patient?.alaNome || "—"} / {patient?.leito || "—"} · Cobertura{" "}
                <span className={cn("font-bold", coverageTone(patient?.ciclo_coberto_ate))}>
                  {fmtDate(patient?.ciclo_coberto_ate)}
                </span>
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-slate-200 px-4 sm:px-6 py-2.5 bg-slate-50/70 shrink-0">
          {TABS.map((item) => {
            const Icon = item.icon;
            const ativo = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer",
                  ativo
                    ? "border-blue-600 bg-blue-600 text-white shadow-2xs"
                    : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto zorion-scrollbar p-4 sm:p-6">
          {loading && <p className="text-sm text-slate-500">Carregando prontuário…</p>}

          {!loading && tab === "resumo" && (
            <div className="space-y-5">
              {/* Topo responsivo: Diagnóstico + Cobertura + Alergias */}
              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 md:col-span-2 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                      Diagnóstico e CID-10
                      {diagLocal.cid && !editDiagOpen && (
                        <Badge variant="outline" className="bg-blue-50 border-blue-200 text-blue-700 font-mono text-[10px]">
                          CID {diagLocal.cid}
                        </Badge>
                      )}
                    </h3>
                    {!editDiagOpen && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs font-bold text-blue-700 hover:bg-blue-50 gap-1 rounded-lg"
                        onClick={() => {
                          setDiagForm({ cid: diagLocal.cid, diagnostico: diagLocal.diagnostico });
                          setEditDiagOpen(true);
                        }}
                      >
                        <Pencil className="w-3 h-3" />
                        Editar
                      </Button>
                    )}
                  </div>

                  {editDiagOpen ? (
                    <div className="space-y-2.5 pt-1">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <Input
                          value={diagForm.cid}
                          onChange={(e) => setDiagForm((p) => ({ ...p, cid: e.target.value }))}
                          placeholder="CID-10 (ex.: F20.0)"
                          className="h-8 text-xs font-mono bg-white rounded-lg"
                        />
                        <div className="sm:col-span-2 flex justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs rounded-lg"
                            onClick={() => setEditDiagOpen(false)}
                            disabled={saving}
                          >
                            Cancelar
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            className="h-8 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg"
                            onClick={salvarDiagnostico}
                            disabled={saving}
                          >
                            {saving ? "Salvando…" : "Salvar Diagnóstico"}
                          </Button>
                        </div>
                      </div>
                      <Textarea
                        value={diagForm.diagnostico}
                        onChange={(e) => setDiagForm((p) => ({ ...p, diagnostico: e.target.value }))}
                        placeholder="Descreva a hipótese diagnóstica, quadro clínico e observações relevantes..."
                        rows={3}
                        className="text-xs bg-white rounded-xl"
                      />
                    </div>
                  ) : (
                    <p className="text-sm text-slate-800 font-medium whitespace-pre-wrap">
                      {diagLocal.diagnostico || "Nenhum diagnóstico registrado."}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 md:grid-cols-1 gap-3">
                  <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Cobertura até
                    </p>
                    <p className={cn("text-xl font-black mt-0.5", coverageTone(patient?.ciclo_coberto_ate))}>
                      {fmtDate(patient?.ciclo_coberto_ate)}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Último ciclo: {ciclos[0] ? `${ciclos[0].dias} dias` : "—"}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Alergias ({alergias.length})
                    </p>
                    {alergias.length === 0 ? (
                      <p className="text-xs text-slate-500 mt-1">Nenhuma alergia registrada.</p>
                    ) : (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {alergias.map((a) => (
                          <Badge key={a.id} variant="outline" className="border-rose-200 bg-rose-50 text-rose-700 text-[10px]">
                            {a.agente}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Tabela de Prescrições Ativas no modelo do Prontuário da Satélite */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-black text-slate-900">
                    <Pill className="h-4 w-4 text-emerald-600" />
                    Prescrições Ativas ({ativas.length})
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedPrescIds.length > 0 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="rounded-xl h-8 text-xs font-bold text-slate-500 hover:text-slate-800"
                        onClick={() => setSelectedPrescIds([])}
                      >
                        Limpar
                      </Button>
                    )}
                    {ativas.length > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="rounded-xl h-8 text-xs font-bold border-blue-200 text-blue-700 hover:bg-blue-50 gap-1.5"
                        onClick={() =>
                          selectedPrescIds.length > 0
                            ? imprimirReceitaSelecionadas()
                            : imprimirReceitaSelecionadas(ativas)
                        }
                        title={
                          selectedPrescIds.length > 0
                            ? "Imprimir somente as medicações marcadas na receita A4"
                            : "Imprimir todas as prescrições ativas em uma única receita A4"
                        }
                      >
                        <Printer className="h-3.5 w-3.5" />
                        {selectedPrescIds.length > 0
                          ? `Imprimir ${selectedPrescIds.length === 1 ? "Selecionada" : "Selecionadas"} (${selectedPrescIds.length})`
                          : `Imprimir Todas Ativas (${ativas.length})`}
                      </Button>
                    )}
                    <Button
                      className="rounded-xl h-8 text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 gap-1.5"
                      size="sm"
                      onClick={() => onNovaPrescricao?.(patient)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Adicionar Medicação
                    </Button>
                  </div>
                </div>

                <TabelaPrescricoesProntuario
                  lista={ativas}
                  onImprimirReceita={(pr) => onImprimirReceita?.([pr], patient)}
                  onAlterarPrescricao={onAlterarPrescricao}
                  onSuspenderPrescricao={onSuspenderPrescricao}
                  selectedIds={selectedPrescIds}
                  onToggleSelect={togglePrescSelection}
                  onToggleSelectAll={toggleSelectAllInList}
                />
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                      <HeartPulse className="h-4 w-4 text-rose-500" />
                      Últimos sinais vitais
                    </h3>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1.5 text-[10px] text-blue-700"
                      onClick={() => setTab("sinais")}
                    >
                      Ver todos
                    </Button>
                  </div>
                  {ultimoSinalEnf ? (
                    <div className="mt-2 space-y-1 text-xs text-slate-700">
                      <p>
                        <strong>PA</strong> {ultimoSinalEnf.pressao_arterial || "—"}{" "}
                        · <strong>FC</strong>{" "}
                        {ultimoSinalEnf.frequencia_cardiaca || "—"} ·{" "}
                        <strong>T</strong> {ultimoSinalEnf.temperatura || "—"}
                      </p>
                      <p>
                        <strong>SatO₂</strong>{" "}
                        {ultimoSinalEnf.saturacao_o2 || "—"} · <strong>Glic</strong>{" "}
                        {ultimoSinalEnf.glicemia_capilar || "—"} ·{" "}
                        <strong>Dor</strong> {ultimoSinalEnf.dor_eva ?? "—"}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {fmtDateTime(ultimoSinalEnf.data_hora)} ·{" "}
                        {ultimoSinalEnf.profissional_nome}
                      </p>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {alertasUltimoSinalEnf.length === 0 ? (
                          <Badge
                            variant="outline"
                            className="border-emerald-200 bg-emerald-50 text-[9px] text-emerald-700"
                          >
                            Sem alerta
                          </Badge>
                        ) : (
                          alertasUltimoSinalEnf.map((alerta) => (
                            <Badge
                              key={alerta}
                              variant="outline"
                              className="border-rose-200 bg-rose-50 text-[9px] text-rose-700"
                            >
                              {alerta}
                            </Badge>
                          ))
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500">
                      Nenhum sinal vital registrado pela enfermagem.
                    </p>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                      <Droplets className="h-4 w-4 text-sky-500" />
                      Balanço de hoje
                    </h3>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1.5 text-[10px] text-blue-700"
                      onClick={() => setTab("balanco")}
                    >
                      Ver todos
                    </Button>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-1 text-center">
                    <div className="rounded-lg bg-emerald-50 p-1.5">
                      <p className="text-[9px] text-emerald-700">Entradas</p>
                      <p className="text-sm font-bold text-emerald-700">
                        {balancoHojeEnf.entradas}
                      </p>
                    </div>
                    <div className="rounded-lg bg-rose-50 p-1.5">
                      <p className="text-[9px] text-rose-700">Saídas</p>
                      <p className="text-sm font-bold text-rose-700">
                        {balancoHojeEnf.saidas}
                      </p>
                    </div>
                    <div className="rounded-lg bg-slate-100 p-1.5">
                      <p className="text-[9px] text-slate-600">Saldo</p>
                      <p className="text-sm font-bold text-slate-800">
                        {balancoHojeEnf.saldo}
                      </p>
                    </div>
                  </div>
                  <p className="mt-1.5 text-[10px] text-slate-500">
                    Volume em mL · registros da enfermagem
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                      <ClipboardCheck className="h-4 w-4 text-emerald-500" />
                      Cuidados e anotações
                    </h3>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1.5 text-[10px] text-blue-700"
                      onClick={() => setTab("cuidados")}
                    >
                      Ver
                    </Button>
                  </div>
                  <p className="mt-2 text-xs text-slate-700">
                    <strong>{cuidadosEnf.length}</strong> cuidado(s) ativo(s) ·{" "}
                    <strong>{anotacoesEnf.length}</strong> anotação(ões)
                  </p>
                  {anotacoesEnf[0] && (
                    <p className="mt-1 line-clamp-2 text-[10px] text-slate-500">
                      Última: {anotacoesEnf[0].texto}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {!loading && tab === "evolucao" && (
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Evoluções ({evolucoes.length})
                </h3>
                {evolucoes.map((e) => (
                  <div key={e.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-slate-800 dark:text-slate-100">{e.titulo || e.tipo}</p>
                      <span className="text-xs text-slate-400">{fmtDate(e.data_hora)}</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{e.descricao}</p>
                    {e.conduta && (
                      <p className="mt-1 text-xs text-slate-500">Conduta: {e.conduta}</p>
                    )}
                    <p className="mt-1 text-xs text-slate-400">
                      {e.profissional_nome} · CRM {e.profissional_crm || "—"}
                    </p>
                  </div>
                ))}
                {evolucoes.length === 0 && (
                  <p className="text-sm text-slate-500">Nenhuma evolução registrada.</p>
                )}
              </div>

              <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Nova evolução</h3>
                <Input
                  value={evoForm.titulo}
                  onChange={(e) => setEvoForm((p) => ({ ...p, titulo: e.target.value }))}
                  placeholder="Título"
                />
                <Textarea
                  value={evoForm.descricao}
                  onChange={(e) => setEvoForm((p) => ({ ...p, descricao: e.target.value }))}
                  placeholder="Descrição clínica *"
                  rows={4}
                />
                <Textarea
                  value={evoForm.conduta}
                  onChange={(e) => setEvoForm((p) => ({ ...p, conduta: e.target.value }))}
                  placeholder="Conduta"
                  rows={2}
                />
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {[
                    ["pressao_arterial", "PA"],
                    ["frequencia_cardiaca", "FC"],
                    ["temperatura", "Temp"],
                    ["saturacao_o2", "SatO2"],
                    ["glicemia", "Glicemia"],
                  ].map(([key, label]) => (
                    <Input
                      key={key}
                      value={evoForm[key]}
                      onChange={(e) => setEvoForm((p) => ({ ...p, [key]: e.target.value }))}
                      placeholder={label}
                    />
                  ))}
                </div>
                <Button
                  className="w-full bg-blue-600 text-white hover:bg-blue-700"
                  onClick={salvarEvolucao}
                  disabled={saving}
                >
                  {saving ? "Salvando…" : "Registrar evolução"}
                </Button>
              </div>
            </div>
          )}

          {!loading && tab === "prescricoes" && (
            <div className="space-y-6">
              {/* Barra de Receita Unificada (múltiplas medicações, alterações e suspensões em 1 folha A4) */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-black text-slate-800 mr-1">
                    Receita Unificada (A4):
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 rounded-lg text-[11px] font-bold bg-white"
                    onClick={() => setSelectedPrescIds(ativas.map((p) => p.id))}
                    disabled={ativas.length === 0}
                  >
                    Marcar Ativas ({ativas.length})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 rounded-lg text-[11px] font-bold bg-white"
                    onClick={() => setSelectedPrescIds(prescricoesDoPaciente.map((p) => p.id))}
                    disabled={prescricoesDoPaciente.length === 0}
                  >
                    Ativas + Suspensas ({prescricoesDoPaciente.length})
                  </Button>
                  {selectedPrescIds.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 rounded-lg text-[11px] font-bold text-slate-500 hover:text-slate-800"
                      onClick={() => setSelectedPrescIds([])}
                    >
                      Limpar
                    </Button>
                  )}
                </div>

                <Button
                  type="button"
                  size="sm"
                  onClick={() => imprimirReceitaSelecionadas()}
                  disabled={selectedPrescIds.length === 0}
                  className="rounded-xl h-8 text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 gap-1.5 shadow-xs"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir Receita Unificada ({selectedPrescIds.length})
                </Button>
              </div>

              {/* 1. Prescrições Ativas */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5">
                  <span className="text-xs font-bold text-blue-800 flex items-center gap-2">
                    <Pill className="w-4 h-4 text-blue-600 shrink-0" />
                    Prescrições Ativas ({ativas.length}) · Marque as caixas para imprimir várias juntas na mesma receita.
                  </span>
                  <Button
                    size="sm"
                    className="rounded-xl h-8 text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 gap-1.5"
                    onClick={() => onNovaPrescricao?.(patient)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar Medicação
                  </Button>
                </div>

                <TabelaPrescricoesProntuario
                  lista={ativas}
                  onImprimirReceita={(pr) => onImprimirReceita?.([pr], patient)}
                  onAlterarPrescricao={onAlterarPrescricao}
                  onSuspenderPrescricao={onSuspenderPrescricao}
                  selectedIds={selectedPrescIds}
                  onToggleSelect={togglePrescSelection}
                  onToggleSelectAll={toggleSelectAllInList}
                />
              </div>

              {/* 2. Histórico de Medicações Já Tomadas (Suspensas / Substituídas / Concluídas) */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-black text-slate-900">
                    <History className="h-4 w-4 text-slate-600" />
                    Histórico de Prescrições Anteriores ({historicoPrescricoes.length})
                  </h3>
                  <span className="text-[11px] font-medium text-slate-500">
                    Marque medicações suspensas ou substituídas para constarem na mesma receita
                  </span>
                </div>

                <TabelaPrescricoesProntuario
                  lista={historicoPrescricoes}
                  onImprimirReceita={(pr) => onImprimirReceita?.([pr], patient)}
                  onAlterarPrescricao={onAlterarPrescricao}
                  onSuspenderPrescricao={onSuspenderPrescricao}
                  selectedIds={selectedPrescIds}
                  onToggleSelect={togglePrescSelection}
                  onToggleSelectAll={toggleSelectAllInList}
                  mostrarStatus={true}
                />
              </div>

              {/* 3. Histórico de Medicações Entregues / Dispensadas ao Paciente */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-black text-slate-900">
                    <PackageCheck className="h-4 w-4 text-emerald-600" />
                    Medicações Já Entregues pela Farmácia ({saidasPaciente.length})
                  </h3>
                  <span className="text-[11px] font-medium text-slate-500">
                    Histórico real de dispensação para este paciente
                  </span>
                </div>

                {saidasPaciente.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500 font-medium border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                    Nenhuma entrega registrada pela farmácia para este paciente.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                    <Table className="min-w-[680px]">
                      <TableHeader className="bg-slate-50">
                        <TableRow>
                          <TableHead className="text-[11px] font-bold uppercase text-slate-600">Data</TableHead>
                          <TableHead className="text-[11px] font-bold uppercase text-slate-600">Medicamento</TableHead>
                          <TableHead className="text-[11px] font-bold uppercase text-slate-600">Lote</TableHead>
                          <TableHead className="text-[11px] font-bold uppercase text-slate-600 text-center">Qtd Entregue</TableHead>
                          <TableHead className="text-[11px] font-bold uppercase text-slate-600">Cobertura / Motivo</TableHead>
                          <TableHead className="text-[11px] font-bold uppercase text-slate-600">Responsável</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {saidasPaciente.slice(0, 50).map((s) => (
                          <TableRow key={s.id} className="hover:bg-slate-50/80 border-b border-slate-100">
                            <TableCell className="font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                              {fmtDate(s.data_saida || s.created_at)}
                            </TableCell>
                            <TableCell className="text-xs font-bold text-slate-900">
                              {s.medicamento_nome || "—"}
                            </TableCell>
                            <TableCell className="font-mono text-xs text-slate-600 whitespace-nowrap">
                              {s.numero_lote || "—"}
                            </TableCell>
                            <TableCell className="text-center">
                              <Badge
                                variant="outline"
                                className="bg-emerald-50 text-emerald-800 border-emerald-200 font-mono font-bold text-xs"
                              >
                                {s.quantidade || 0} un
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs text-slate-600">
                              {s.data_inicio_cobertura && s.data_fim_cobertura ? (
                                <span className="font-semibold text-sky-700">
                                  {fmtDate(s.data_inicio_cobertura)} a {fmtDate(s.data_fim_cobertura)}
                                  {s.dias_cobertura ? ` (${s.dias_cobertura}d)` : ""}
                                </span>
                              ) : (
                                <span>{s.motivo || s.tipo || "Dispensação"}</span>
                              )}
                            </TableCell>
                            <TableCell className="text-xs text-slate-600">
                              {s.responsavel || s.usuario_nome || "Farmácia"}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            </div>
          )}

          {!loading && tab === "sinais" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                    <HeartPulse className="h-4 w-4 text-rose-500" />
                    Sinais vitais da enfermagem
                  </h3>
                  <p className="text-xs text-slate-500">
                    Registros de {patient?.nome || "paciente"} · somente leitura
                  </p>
                </div>
                <Badge variant="outline">{sinaisEnf.length} registro(s)</Badge>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {sinaisEnf.map((sinal) => {
                  const alertas = alertasDoSinal(sinal);
                  return (
                    <div
                      key={sinal.id}
                      className={cn(
                        "rounded-xl border bg-white p-3",
                        alertas.length > 0
                          ? "border-rose-200"
                          : "border-slate-200"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[10px] text-slate-500">
                          {fmtDateTime(sinal.data_hora)} ·{" "}
                          {sinal.profissional_nome}
                        </p>
                        {alertas.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {alertas.map((alerta) => (
                              <Badge
                                key={alerta}
                                variant="outline"
                                className="border-rose-200 bg-rose-50 text-[9px] text-rose-700"
                              >
                                {alerta}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-1 text-xs text-slate-700">
                        <p>
                          <strong>PA</strong> {sinal.pressao_arterial || "—"}
                        </p>
                        <p>
                          <strong>FC</strong> {sinal.frequencia_cardiaca || "—"}
                        </p>
                        <p>
                          <strong>FR</strong> {sinal.frequencia_respiratoria || "—"}
                        </p>
                        <p>
                          <strong>T</strong> {sinal.temperatura || "—"}
                        </p>
                        <p>
                          <strong>SatO₂</strong> {sinal.saturacao_o2 || "—"}
                        </p>
                        <p>
                          <strong>Glic</strong>{" "}
                          {sinal.glicemia_capilar || "—"}
                        </p>
                        <p>
                          <strong>Dor</strong> {sinal.dor_eva ?? "—"}
                        </p>
                      </div>
                      {sinal.observacao && (
                        <p className="mt-1 text-[10px] text-slate-500">
                          {sinal.observacao}
                        </p>
                      )}
                    </div>
                  );
                })}
                {sinaisEnf.length === 0 && (
                  <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 md:col-span-2">
                    Nenhum sinal vital registrado pela enfermagem.
                  </p>
                )}
              </div>
            </div>
          )}

          {!loading && tab === "balanco" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                    <Droplets className="h-4 w-4 text-sky-500" />
                    Balanço hídrico
                  </h3>
                  <p className="text-xs text-slate-500">
                    Registros da enfermagem · somente leitura
                  </p>
                </div>
                <Badge variant="outline">{balancosEnf.length} registro(s)</Badge>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2">
                  <p className="text-[10px] text-emerald-700">Entradas hoje</p>
                  <p className="text-lg font-bold text-emerald-700">
                    {balancoHojeEnf.entradas} mL
                  </p>
                </div>
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-2">
                  <p className="text-[10px] text-rose-700">Saídas hoje</p>
                  <p className="text-lg font-bold text-rose-700">
                    {balancoHojeEnf.saidas} mL
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
                  <p className="text-[10px] text-slate-600">Saldo hoje</p>
                  <p className="text-lg font-bold text-slate-800">
                    {balancoHojeEnf.saldo} mL
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {balancosEnf.map((balanco) => (
                  <div
                    key={balanco.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2"
                  >
                    <div>
                      <p className="text-xs font-semibold text-slate-800">
                        {balanco.categoria}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {fmtDateTime(balanco.data_hora)} ·{" "}
                        {balanco.profissional_nome}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={
                        balanco.tipo === "entrada"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-rose-200 bg-rose-50 text-rose-700"
                      }
                    >
                      {balanco.tipo === "entrada" ? "+" : "−"}
                      {balanco.volume_ml} mL
                    </Badge>
                  </div>
                ))}
                {balancosEnf.length === 0 && (
                  <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                    Nenhum registro de balanço.
                  </p>
                )}
              </div>
            </div>
          )}

          {!loading && tab === "cuidados" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                    <ClipboardCheck className="h-4 w-4 text-emerald-500" />
                    Cuidados de enfermagem
                  </h3>
                  <p className="text-xs text-slate-500">
                    Prescrição e checagem da equipe de enfermagem
                  </p>
                </div>
                <Badge variant="outline">{cuidadosEnf.length} ativo(s)</Badge>
              </div>

              <div className="space-y-2">
                {cuidadosEnf.map((cuidado) => {
                  const horarios = String(cuidado.horarios || "08:00")
                    .split(",")
                    .map((hora) => hora.trim())
                    .filter(Boolean);
                  return (
                    <div
                      key={cuidado.id}
                      className="rounded-xl border border-slate-200 bg-white p-3"
                    >
                      <p className="text-sm font-semibold text-slate-800">
                        {cuidado.descricao_cuidado}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {cuidado.frequencia} · início{" "}
                        {fmtDate(cuidado.data_inicio)} ·{" "}
                        {cuidado.enfermeiro_nome}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {horarios.map((hora) => {
                          const check = checagensCuidadoEnf.find(
                            (item) =>
                              String(item.cuidado_id) === String(cuidado.id) &&
                              String(item.horario_previsto) === hora &&
                              String(item.data_hora || "").slice(0, 10) ===
                                hojeEnf
                          );
                          return (
                            <Badge
                              key={hora}
                              variant="outline"
                              className={
                                check
                                  ? "border-emerald-200 bg-emerald-50 text-[9px] text-emerald-700"
                                  : "border-amber-200 bg-amber-50 text-[9px] text-amber-700"
                              }
                            >
                              {hora} {check ? "realizado" : "pendente"}
                            </Badge>
                          );
                        })}
                      </div>
                      {cuidado.data_fim && (
                        <p className="mt-1 text-[10px] text-slate-400">
                          Fim: {fmtDate(cuidado.data_fim)}
                        </p>
                      )}
                    </div>
                  );
                })}
                {cuidadosEnf.length === 0 && (
                  <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                    Nenhum cuidado ativo.
                  </p>
                )}
              </div>
            </div>
          )}

          {!loading && tab === "anotacoes" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                    <FileText className="h-4 w-4 text-emerald-500" />
                    Anotações de enfermagem
                  </h3>
                  <p className="text-xs text-slate-500">
                    Evolução, intercorrências e anotações da equipe
                  </p>
                </div>
                <Badge variant="outline">{anotacoesEnf.length} registro(s)</Badge>
              </div>

              <div className="space-y-2">
                {anotacoesEnf.map((anotacao) => (
                  <div
                    key={anotacao.id}
                    className="rounded-xl border border-slate-200 bg-white p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="outline" className="text-[9px]">
                        {anotacao.tipo}
                      </Badge>
                      <span className="text-[10px] text-slate-400">
                        {fmtDateTime(anotacao.data_hora)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-700">
                      {anotacao.texto}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {anotacao.profissional_nome} ·{" "}
                      {anotacao.profissional_cargo || "Enfermagem"}
                    </p>
                  </div>
                ))}
                {anotacoesEnf.length === 0 && (
                  <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                    Nenhuma anotação de enfermagem.
                  </p>
                )}
              </div>
            </div>
          )}

          {!loading && tab === "to" && (
            <div className="space-y-4">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                  <HeartPulse className="h-4 w-4 text-violet-600" />
                  Terapia Ocupacional
                </h3>
                <p className="text-xs text-slate-500">
                  Avaliações, plano, metas, atendimentos e alta · somente leitura
                </p>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <h4 className="mb-2 text-xs font-bold uppercase text-slate-500">
                    Avaliações ({toAvaliacoes.length})
                  </h4>
                  {toAvaliacoes.slice(0, 4).map((avaliacao) => (
                    <div key={avaliacao.id} className="mb-2 rounded-lg border border-slate-100 p-2">
                      <p className="text-xs font-semibold">
                        {avaliacao.tipo} · {fmtDate(avaliacao.data)}
                      </p>
                      <p className="text-[11px] text-slate-600">
                        {avaliacao.queixa || avaliacao.hipoteses || "—"}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {avaliacao.profissional_nome} · CREFITO{" "}
                        {avaliacao.profissional_crefito || "—"}
                      </p>
                    </div>
                  ))}
                  {toAvaliacoes.length === 0 && (
                    <p className="text-xs text-slate-500">Nenhuma avaliação.</p>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <h4 className="mb-2 text-xs font-bold uppercase text-slate-500">
                    Plano e metas
                  </h4>
                  {toPlanos.slice(0, 2).map((plano) => (
                    <div key={plano.id} className="mb-2 rounded-lg border border-slate-100 p-2">
                      <p className="text-xs font-semibold">
                        {fmtDate(plano.data_inicio)} a {fmtDate(plano.data_fim)}
                      </p>
                      <p className="text-[11px] text-slate-600">
                        {plano.objetivos || "Sem objetivos."}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {plano.frequencia || "—"}
                      </p>
                    </div>
                  ))}
                  {toMetas.slice(0, 4).map((meta) => (
                    <div
                      key={meta.id}
                      className="mb-1 flex items-center justify-between gap-2 rounded border border-slate-100 px-2 py-1"
                    >
                      <span className="truncate text-[11px] text-slate-700">
                        {meta.descricao}
                      </span>
                      <Badge variant="outline" className="text-[9px]">
                        {meta.progresso || 0}%
                      </Badge>
                    </div>
                  ))}
                  {toPlanos.length === 0 && toMetas.length === 0 && (
                    <p className="text-xs text-slate-500">Nenhum plano ou meta.</p>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <h4 className="mb-2 text-xs font-bold uppercase text-slate-500">
                    Atendimentos ({toSessoes.length})
                  </h4>
                  {toSessoes.slice(0, 4).map((sessao) => (
                    <div key={sessao.id} className="mb-2 rounded-lg border border-slate-100 p-2">
                      <p className="text-xs font-semibold">
                        {sessao.tipo} · {fmtDate(sessao.data)}
                      </p>
                      <p className="text-[11px] text-slate-600">
                        {sessao.evolucao || sessao.objetivo || "—"}
                      </p>
                    </div>
                  ))}
                  {toSessoes.length === 0 && (
                    <p className="text-xs text-slate-500">Nenhum atendimento.</p>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <h4 className="mb-2 text-xs font-bold uppercase text-slate-500">
                    Adaptações e alta
                  </h4>
                  {toAdaptacoes.slice(0, 4).map((adaptacao) => (
                    <div
                      key={adaptacao.id}
                      className="mb-1 flex items-center justify-between gap-2 rounded border border-slate-100 px-2 py-1"
                    >
                      <span className="truncate text-[11px] text-slate-700">
                        {adaptacao.descricao}
                      </span>
                      <Badge variant="outline" className="text-[9px]">
                        {adaptacao.status}
                      </Badge>
                    </div>
                  ))}
                  {toAltas.slice(0, 2).map((alta) => (
                    <div key={alta.id} className="mt-2 rounded-lg border border-violet-100 bg-violet-50 p-2">
                      <p className="text-[11px] font-semibold text-violet-800">
                        Alta prevista: {fmtDate(alta.data_prevista)}
                      </p>
                      <p className="text-[10px] text-violet-700">
                        {alta.resumo || "Sem resumo."}
                      </p>
                    </div>
                  ))}
                  {toAdaptacoes.length === 0 && toAltas.length === 0 && (
                    <p className="text-xs text-slate-500">Nenhum registro.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {!loading && tab === "exames" && (
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-800">
                    Exames ({exames.length})
                  </h3>
                  {exames.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-xl text-xs font-bold border-blue-200 text-blue-700 hover:bg-blue-50 gap-1.5"
                      onClick={() =>
                        setDocPrintState({
                          open: true,
                          mode: "exames",
                          documento: null,
                          exames,
                        })
                      }
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Imprimir Pedido ({exames.length})
                    </Button>
                  )}
                </div>
                {exames.map((e) => (
                  <div key={e.id} className="rounded-xl border border-slate-200 p-3 bg-white">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-slate-800">{e.nome_exame}</p>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline">{e.status}</Badge>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 w-7 p-0 rounded-lg"
                          title="Imprimir solicitação deste exame (A4)"
                          onClick={() =>
                            setDocPrintState({
                              open: true,
                              mode: "exames",
                              documento: null,
                              exames: [e],
                            })
                          }
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-500">
                      {e.tipo} · Solicitado em {fmtDate(e.data_solicitacao)}
                    </p>
                    {e.resultado && <p className="mt-1 text-sm text-slate-600">{e.resultado}</p>}
                  </div>
                ))}
                {exames.length === 0 && <p className="text-sm text-slate-500">Nenhum exame registrado.</p>}
              </div>

              <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Solicitar exame</h3>
                <Select
                  value={exameForm.tipo}
                  onValueChange={(value) => setExameForm((p) => ({ ...p, tipo: value }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS_EXAME.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  value={exameForm.nome_exame}
                  onChange={(e) => setExameForm((p) => ({ ...p, nome_exame: e.target.value }))}
                  placeholder="Nome do exame *"
                />
                <Textarea
                  value={exameForm.resultado}
                  onChange={(e) => setExameForm((p) => ({ ...p, resultado: e.target.value }))}
                  placeholder="Resultado (opcional)"
                  rows={3}
                />
                <Textarea
                  value={exameForm.laudo_medico}
                  onChange={(e) => setExameForm((p) => ({ ...p, laudo_medico: e.target.value }))}
                  placeholder="Laudo médico (opcional)"
                  rows={3}
                />
                <Button
                  className="w-full bg-blue-600 text-white hover:bg-blue-700"
                  onClick={solicitarExame}
                  disabled={saving}
                >
                  {saving ? "Salvando…" : "Registrar exame"}
                </Button>
              </div>
            </div>
          )}

          {!loading && tab === "alergias" && (
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Alergias ({alergias.length})
                </h3>
                {alergias.map((a) => (
                  <div key={a.id} className="rounded-xl border border-rose-200 bg-rose-50/50 p-3">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-slate-800">{a.agente}</p>
                      <Badge variant="outline" className="border-rose-200 text-rose-700">
                        {a.gravidade}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500">
                      {a.tipo} · {a.reacao || "Sem reação descrita"}
                    </p>
                  </div>
                ))}
                {alergias.length === 0 && <p className="text-sm text-slate-500">Nenhuma alergia registrada.</p>}
              </div>

              <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Registrar alergia</h3>
                <Input
                  value={alergiaForm.agente}
                  onChange={(e) => setAlergiaForm((p) => ({ ...p, agente: e.target.value }))}
                  placeholder="Agente (medicamento, alimento…) *"
                />
                <Select
                  value={alergiaForm.gravidade}
                  onValueChange={(value) => setAlergiaForm((p) => ({ ...p, gravidade: value }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {GRAVIDADES.map((g) => (
                      <SelectItem key={g} value={g}>
                        {g}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Textarea
                  value={alergiaForm.reacao}
                  onChange={(e) => setAlergiaForm((p) => ({ ...p, reacao: e.target.value }))}
                  placeholder="Reação observada"
                  rows={3}
                />
                <Button
                  className="w-full bg-blue-600 text-white hover:bg-blue-700"
                  onClick={registrarAlergia}
                  disabled={saving}
                >
                  {saving ? "Salvando…" : "Registrar alergia"}
                </Button>
              </div>
            </div>
          )}

          {!loading && tab === "documentos" && (
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Documentos ({documentos.length})
                </h3>
                {documentos.map((d) => (
                  <div key={d.id} className="rounded-xl border border-slate-200 p-3 bg-white">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-slate-800">{d.titulo}</p>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline">{d.categoria}</Badge>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 rounded-lg text-[11px] font-bold gap-1 border-blue-200 text-blue-700 hover:bg-blue-50"
                          title="Imprimir documento em A4"
                          onClick={() =>
                            setDocPrintState({
                              open: true,
                              mode: "documento",
                              documento: d,
                              exames: [],
                            })
                          }
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Imprimir
                        </Button>
                      </div>
                    </div>
                    <p className="mt-1 line-clamp-3 text-sm text-slate-600">{d.conteudo}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {d.responsavel_nome} · {fmtDate(d.data_emissao)}
                    </p>
                  </div>
                ))}
                {documentos.length === 0 && <p className="text-sm text-slate-500">Nenhum documento emitido.</p>}
              </div>

              <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Emitir documento</h3>
                <Input
                  value={docForm.titulo}
                  onChange={(e) => setDocForm((p) => ({ ...p, titulo: e.target.value }))}
                  placeholder="Título *"
                />
                <Select
                  value={docForm.categoria}
                  onValueChange={(value) => setDocForm((p) => ({ ...p, categoria: value }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIAS_DOC.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Textarea
                  value={docForm.conteudo}
                  onChange={(e) => setDocForm((p) => ({ ...p, conteudo: e.target.value }))}
                  placeholder="Conteúdo do documento *"
                  rows={6}
                />
                <Button
                  className="w-full bg-blue-600 text-white hover:bg-blue-700"
                  onClick={emitirDocumento}
                  disabled={saving}
                >
                  {saving ? "Salvando…" : "Emitir documento"}
                </Button>
              </div>
            </div>
          )}

          {!loading && tab === "dispensacao" && (
            <div className="space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                <CalendarDays className="h-4 w-4 text-blue-600" />
                Ciclos e dispensação
              </h3>
              <div className="grid gap-3 md:grid-cols-2">
                {ciclos.map((c) => (
                  <div key={c.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <Badge variant="outline">{c.tipo || "ciclo"}</Badge>
                      <Badge
                        variant="outline"
                        className={
                          String(c.status) === "dispensado"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-amber-200 bg-amber-50 text-amber-700"
                        }
                      >
                        {c.status || "planejado"}
                      </Badge>
                    </div>
                    <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {c.dias} dias · {c.quantidade_dispensada || c.quantidade_planejada || 0} un
                    </p>
                    <p className="text-xs text-slate-500">
                      {fmtDate(c.data_inicio)} a {fmtDate(c.data_fim)}
                    </p>
                    <p className="text-xs text-slate-400">
                      Dispensado por {c.dispensado_por_nome || c.criado_por_nome || "—"}
                    </p>
                  </div>
                ))}
                {ciclos.length === 0 && (
                  <p className="text-sm text-slate-500">Nenhum ciclo registrado pela farmácia.</p>
                )}
              </div>
            </div>
          )}
        </div>
      </DialogContent>

      {/* Lightbox da Foto do Paciente */}
      {photoZoomOpen && patient?.foto && (
        <div
          onClick={() => setPhotoZoomOpen(false)}
          className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-6 cursor-pointer"
        >
          <img
            src={patient.foto}
            alt={patient?.nome || "Paciente"}
            className="max-h-[85vh] max-w-[90vw] rounded-2xl shadow-2xl border-4 border-white object-contain"
          />
        </div>
      )}
    </Dialog>

    <DocumentoPrintModal
      open={docPrintState.open}
      onOpenChange={(v) => setDocPrintState((prev) => ({ ...prev, open: v }))}
      mode={docPrintState.mode}
      documento={docPrintState.documento}
      exames={docPrintState.exames}
      patient={patient}
      doctor={doctor}
    />
    </>
  );
}

export default ProntuarioMedicoModal;
