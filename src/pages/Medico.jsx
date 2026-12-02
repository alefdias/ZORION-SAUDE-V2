import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { db } from "@/api/db";
import StatsCard from "@/components/dashboard/StatsCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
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
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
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
  Ban,
  Bell,
  CalendarDays,
  ClipboardList,
  Droplets,
  DoorOpen,
  FileSignature,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Stethoscope,
  Upload,
  UserCheck,
  Users,
} from "lucide-react";
import { normalizeSearch } from "@/utils/searchUtils";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  Prontuario,
  alterarPrescricao,
  criarPrescricao,
  reativarPrescricao,
  suspenderPrescricao as suspenderPrescricaoService,
} from "@/api/medicoService";
import {
  converterGotasParaMl,
  extrairVolumeMl,
  isLiquido,
} from "@/utils/liquidUtils";
import { ProntuarioMedicoModal } from "@/components/medico/ProntuarioMedicoModal";
import { ReceitaUnificadaModal } from "@/components/medico/ReceitaUnificadaModal";
import { MemorandoCompraPanel } from "@/components/medico/MemorandoCompraPanel";
import SentinelaGestaoTab from "@/components/shared/SentinelaGestaoTab";
import ProtocoloContencaoTab from "@/components/shared/ProtocoloContencaoTab";
import RestricaoVisitaTab from "@/components/shared/RestricaoVisitaTab";
import AltasMedicasTab from "@/components/medico/AltasMedicasTab";
import { avaliarSegurancaPrescricao } from "@/utils/prescricaoSegurancaUtils";
import {
  getReceitaHeaderConfig,
  saveReceitaHeaderConfig,
  resetReceitaHeaderConfig,
  getReceitaLogoSrc,
} from "@/utils/receitaConfig";
import {
  classeDoTipo,
  normalizarNotificacao,
  notificacaoPendente,
  STATUS_RESOLVIDA,
} from "@/utils/notificacaoUtils";
import { classificarCobertura } from "@/utils/medicoUtils";
import {
  calcularDataFim,
  calcularDiasEntre,
  isMedicamentoAntibiotico,
  isPrescricaoAtiva,
  isPrescricaoDoPaciente,
} from "@/utils/prescricaoUtils";

const TABS = [
  { id: "painel", label: "Visão Geral", subtitle: "Indicadores clínicos, cobertura e alertas", icon: Activity },
  { id: "pacientes", label: "Pacientes Internados", subtitle: "Prontuário eletrônico e prescrição por leito", icon: Users },
  { id: "prescricoes", label: "Prescrições", subtitle: "Ativas, histórico, alterações e receitas A4", icon: ClipboardList },
  { id: "altas", label: "Altas & Programadas", subtitle: "Contagem regressiva, Alta Médica, A Pedido e Judicial", icon: DoorOpen },
  { id: "memorandos", label: "Memorandos", subtitle: "Solicitação explicativa de compra de medicamentos não padronizados / em falta", icon: FileSignature },
  { id: "notificacoes", label: "Notificações", subtitle: "Alertas e retornos da Farmácia Satélite", icon: Bell },
  { id: "configuracao", label: "Configuração", subtitle: "Perfil médico (CRM/RQE) e cabeçalho oficial da receita A4", icon: Settings },
];

const VIAS = [
  "Oral",
  "Endovenosa",
  "Intramuscular",
  "Subcutânea",
  "Sublingual",
  "Retal",
  "Tópica",
  "Inalatória",
  "Nasal",
  "Oftálmica",
];

const FREQUENCIAS = [
  { value: "diaria", label: "Diária" },
  { value: "dias_alternados", label: "Dias alternados" },
  { value: "semanal", label: "Semanal" },
  { value: "sos", label: "SOS" },
];

const HORARIOS = [
  { key: "dose08", hora: "08:00", turno: "Manhã" },
  { key: "dose14", hora: "14:00", turno: "Tarde" },
  { key: "dose22", hora: "22:00", turno: "Noite" },
  { key: "dose06", hora: "06:00", turno: "Madrugada" },
];

const DIAS_SEMANA_OPCOES = [
  { key: "Seg", label: "Seg" },
  { key: "Ter", label: "Ter" },
  { key: "Qua", label: "Qua" },
  { key: "Qui", label: "Qui" },
  { key: "Sex", label: "Sex" },
  { key: "Sab", label: "Sáb" },
  { key: "Dom", label: "Dom" },
];

function hoje() {
  return new Date().toISOString().slice(0, 10);
}

function fmtDate(value) {
  if (!value) return "—";
  const iso = String(value).slice(0, 10);
  const [ano, mes, dia] = iso.split("-");
  if (!ano || !mes || !dia) return String(value);
  return `${dia}/${mes}/${ano}`;
}

function toNumber(value) {
  const n = Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function statusColor(status) {
  const s = String(status || "").toLowerCase();
  if (s === "ativa") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (s === "suspensa") return "bg-amber-50 text-amber-700 border-amber-200";
  if (s === "substituida") return "bg-slate-100 text-slate-600 border-slate-200";
  if (s === "concluida" || s === "concluída") return "bg-sky-50 text-sky-700 border-sky-200";
  return "bg-slate-100 text-slate-600 border-slate-200";
}

function coverageTone(dataCobertura) {
  if (!dataCobertura) return "text-rose-600";
  const dias = Math.ceil(
    (new Date(`${String(dataCobertura).slice(0, 10)}T00:00:00`) - new Date(`${hoje()}T00:00:00`)) /
      86400000
  );
  if (dias <= 0) return "text-rose-600";
  if (dias <= 7) return "text-amber-600";
  return "text-emerald-600";
}

function getDoctor() {
  try {
    const raw =
      sessionStorage.getItem("zorion_active_user") ||
      localStorage.getItem("pharma_user");
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function dailyDose(prescricao) {
  return ["dose06", "dose08", "dose14", "dose22"].reduce(
    (total, key) => total + toNumber(prescricao?.[key]),
    0
  );
}

export default function Medico() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [doctor, setDoctor] = useState(() => getDoctor());
  const tabParam = searchParams.get("tab");
  const validTab = TABS.some((t) => t.id === tabParam) ? tabParam : "painel";
  const [tab, setTabState] = useState(validTab);

  useEffect(() => {
    if (tabParam && TABS.some((t) => t.id === tabParam)) {
      setTabState(tabParam);
    }
  }, [tabParam]);

  const setTab = (nextTab) => {
    setTabState(nextTab);
    setSearchParams({ tab: nextTab }, { replace: true });
  };
  const [busca, setBusca] = useState("");
  const [alaFiltro, setAlaFiltro] = useState("todas");
  const [mostrarHistorico, setMostrarHistorico] = useState(false);
  const [filtroNotificacao, setFiltroNotificacao] = useState("pendentes");
  const [buscaNotificacao, setBuscaNotificacao] = useState("");
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [prescOpen, setPrescOpen] = useState(false);
  const [editingPresc, setEditingPresc] = useState(null);
  const [alterReason, setAlterReason] = useState("");
  const [suspendTarget, setSuspendTarget] = useState(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [altaTarget, setAltaTarget] = useState(null);
  const [altaTipo, setAltaTipo] = useState("Hospitalar");
  const [altaObs, setAltaObs] = useState("");
  const [salvandoAlta, setSalvandoAlta] = useState(false);
  const [saving, setSaving] = useState(false);
  const [medSearch, setMedSearch] = useState("");
  const [alergiasPacienteForm, setAlergiasPacienteForm] = useState([]);
  const [receitaPrintData, setReceitaPrintData] = useState({
    open: false,
    patient: null,
    prescricoes: [],
  });
  const [configReceita, setConfigReceita] = useState(() => getReceitaHeaderConfig());
  const [perfilForm, setPerfilForm] = useState(() => {
    const d = getDoctor();
    return {
      nome: d.nome || "",
      crm: d.crm || "",
      especialidade: d.especialidade || "",
      rqe: d.rqe || "",
      novaSenha: "",
      confirmaSenha: "",
    };
  });
  const [savingPerfil, setSavingPerfil] = useState(false);
  const [form, setForm] = useState(() => ({
    pacienteId: "",
    medicamentoId: "",
    dose06: "",
    dose08: "",
    dose14: "",
    dose22: "",
    isLiquido: false,
    unidadeDose: "comp",
    volumeFrascoMl: "",
    horarioInicio: "08:00",
    diasSemana: [],
    viaAdministracao: "Oral",
    tipoFrequencia: "diaria",
    dataInicio: hoje(),
    dataFim: "",
    diasTratamento: "",
    observacoes: "",
  }));

  const { data: pacientesRaw = [] } = useQuery({
    queryKey: ["medico-pacientes"],
    queryFn: () => db.entities.Paciente.list(),
  });

  const { data: prescricoesRaw = [] } = useQuery({
    queryKey: ["medico-prescricoes"],
    queryFn: () => db.entities.PrescricaoPaciente.list(),
    refetchInterval: 10000,
  });

  const { data: medicamentosRaw = [] } = useQuery({
    queryKey: ["medico-medicamentos"],
    queryFn: () => db.entities.Medicamento.list(),
  });

  const { data: notificacoesRaw = [] } = useQuery({
    queryKey: ["medico-notificacoes"],
    queryFn: () => db.entities.NotificacaoFarmacia.list(),
    refetchInterval: 5000,
  });

  const pacientes = useMemo(
    () =>
      [...(Array.isArray(pacientesRaw) ? pacientesRaw : [])].sort((a, b) =>
        String(a?.nome || "").localeCompare(String(b?.nome || ""))
      ),
    [pacientesRaw]
  );

  const prescricoes = useMemo(
    () =>
      [...(Array.isArray(prescricoesRaw) ? prescricoesRaw : [])].sort((a, b) =>
        String(b?.created_at || b?.dataInicio || "").localeCompare(
          String(a?.created_at || a?.dataInicio || "")
        )
      ),
    [prescricoesRaw]
  );

  const medicamentos = useMemo(
    () =>
      [...(Array.isArray(medicamentosRaw) ? medicamentosRaw : [])].sort((a, b) =>
        String(a?.nome || "").localeCompare(String(b?.nome || ""))
      ),
    [medicamentosRaw]
  );

  const notificacoes = useMemo(
    () =>
      [...(Array.isArray(notificacoesRaw) ? notificacoesRaw : [])].sort((a, b) =>
        String(b?.created_at || b?.createdAt || "").localeCompare(
          String(a?.created_at || a?.createdAt || "")
        )
      ),
    [notificacoesRaw]
  );

  const pacientesAtivos = useMemo(
    () =>
      pacientes.filter(
        (p) => !p.deleted_at && String(p.status || "Ativo") !== "Alta"
      ),
    [pacientes]
  );

  const prescricoesAtivas = useMemo(
    () =>
      prescricoes.filter(
        (p) => !p.deleted_at && isPrescricaoAtiva(p)
      ),
    [prescricoes]
  );

  const alasDisponiveis = useMemo(() => {
    const set = new Set();
    pacientesAtivos.forEach((p) => {
      const ala = String(p.alaNome || "").trim();
      if (ala) set.add(ala);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [pacientesAtivos]);

  const prescricoesVisiveis = useMemo(
    () =>
      prescricoes.filter((p) => {
        if (p.deleted_at) return false;
        if (!mostrarHistorico && !isPrescricaoAtiva(p)) return false;
        if (alaFiltro !== "todas") {
          const ala = String(p.alaNome || "").trim();
          if (ala !== alaFiltro) return false;
        }
        return true;
      }),
    [prescricoes, mostrarHistorico, alaFiltro]
  );

  const notificacoesNormalizadas = useMemo(
    () =>
      (Array.isArray(notificacoes) ? notificacoes : [])
        .filter((n) => !n.deleted_at)
        .map(normalizarNotificacao),
    [notificacoes]
  );

  const notificacoesPendentes = useMemo(
    () => notificacoesNormalizadas.filter(notificacaoPendente),
    [notificacoesNormalizadas]
  );

  const notificacoesFiltradas = useMemo(() => {
    const termo = normalizeSearch(buscaNotificacao);
    return notificacoesNormalizadas.filter((n) => {
      if (filtroNotificacao === "pendentes" && !notificacaoPendente(n)) return false;
      if (filtroNotificacao === "resolvidas" && n.status !== STATUS_RESOLVIDA) return false;
      if (!termo) return true;
      return [n.pacienteNome, n.medicamentoNome, n.tipo, n.motivo]
        .some((campo) => normalizeSearch(campo).includes(termo));
    });
  }, [notificacoesNormalizadas, filtroNotificacao, buscaNotificacao]);

  const semCobertura = useMemo(() => {
    const cobertura = new Map(
      pacientesAtivos.map((p) => [p.id, String(p.ciclo_coberto_ate || "").slice(0, 10)])
    );
    return prescricoesAtivas.filter((p) => {
      const fim = cobertura.get(p.pacienteId || p.paciente_id);
      return !fim || fim < hoje();
    });
  }, [pacientesAtivos, prescricoesAtivas]);

  const pacientesFiltrados = useMemo(() => {
    const termo = normalizeSearch(busca);
    return pacientesAtivos.filter((p) => {
      if (alaFiltro !== "todas" && String(p.alaNome || "").trim() !== alaFiltro) {
        return false;
      }
      if (!termo) return true;
      return [p.nome, p.prontuario, p.alaNome, p.leito].some((campo) =>
        normalizeSearch(campo).includes(termo)
      );
    });
  }, [pacientesAtivos, busca, alaFiltro]);

  const patientById = useMemo(() => {
    const map = new Map();
    pacientesAtivos.forEach((p) => map.set(p.id, p));
    return map;
  }, [pacientesAtivos]);

  const coberturaVencendo = useMemo(
    () =>
      prescricoesAtivas.filter((prescricao) => {
        const paciente = patientById.get(
          prescricao.pacienteId || prescricao.paciente_id
        );
        return ["vencida", "critica"].includes(classificarCobertura(paciente).nivel);
      }),
    [prescricoesAtivas, patientById]
  );

  const prescricoesDoPaciente = (pacienteOrId) => {
    const pacObj =
      typeof pacienteOrId === "object"
        ? pacienteOrId
        : patientById.get(pacienteOrId) || { id: pacienteOrId };
    return prescricoes.filter(
      (p) => !p.deleted_at && isPrescricaoDoPaciente(p, pacObj)
    );
  };

  const medicamentosFiltradosForm = useMemo(() => {
    const q = normalizeSearch(medSearch);
    if (!q) return medicamentos.slice(0, 60);
    return medicamentos
      .filter((m) =>
        [m.nome, m.principio_ativo, m.codigo, m.concentracao, m.apresentacao].some(
          (campo) => normalizeSearch(campo).includes(q)
        )
      )
      .slice(0, 60);
  }, [medicamentos, medSearch]);

  const selectedMedObj = useMemo(
    () => medicamentos.find((m) => String(m.id) === String(form.medicamentoId)),
    [medicamentos, form.medicamentoId]
  );

  // Carrega alergias do paciente selecionado no modal de prescrição para segurança clínica
  useEffect(() => {
    if (!prescOpen || !form.pacienteId) {
      setAlergiasPacienteForm([]);
      return;
    }
    let cancelled = false;
    Prontuario.listAlergias(form.pacienteId)
      .then((lista) => {
        if (!cancelled) setAlergiasPacienteForm(Array.isArray(lista) ? lista : []);
      })
      .catch(() => {
        if (!cancelled) setAlergiasPacienteForm([]);
      });
    return () => {
      cancelled = true;
    };
  }, [prescOpen, form.pacienteId]);

  // Verifica duplicidade (paciente já possui este medicamento ativo)
  const duplicidadeAtiva = useMemo(() => {
    if (!form.pacienteId || !selectedMedObj) return null;
    const pac = patientById.get(form.pacienteId) || { id: form.pacienteId };
    const medNomeNorm = normalizeSearch(selectedMedObj.nome);
    return (
      prescricoesAtivas.find((p) => {
        if (editingPresc && String(p.id) === String(editingPresc.id)) return false;
        if (!isPrescricaoDoPaciente(p, pac)) return false;
        const mesmoId =
          p.medicamentoId && String(p.medicamentoId) === String(selectedMedObj.id);
        const mesmoNome =
          medNomeNorm && normalizeSearch(p.medicamentoNome) === medNomeNorm;
        return mesmoId || mesmoNome;
      }) || null
    );
  }, [form.pacienteId, selectedMedObj, prescricoesAtivas, patientById, editingPresc]);

  // Verifica se alguma alergia do paciente coincide com o medicamento selecionado
  const alergiaConflito = useMemo(() => {
    if (!selectedMedObj || alergiasPacienteForm.length === 0) return null;
    const medTxt = normalizeSearch(`${selectedMedObj.nome} ${selectedMedObj.principio_ativo || ""}`);
    return (
      alergiasPacienteForm.find((a) => {
        const ag = normalizeSearch(a.agente);
        return ag && ag.length >= 3 && (medTxt.includes(ag) || ag.includes(medTxt));
      }) || null
    );
  }, [selectedMedObj, alergiasPacienteForm]);

  // Verifica interações psiquiátricas / duplicidade de classe de alto risco
  const alertasInteracaoForm = useMemo(() => {
    if (!form.pacienteId || !selectedMedObj) return [];
    const pac = patientById.get(form.pacienteId) || { id: form.pacienteId };
    const prescsPac = prescricoesAtivas.filter((p) =>
      isPrescricaoDoPaciente(p, pac)
    );
    return avaliarSegurancaPrescricao({
      medicamentoNome: `${selectedMedObj.nome || ""} ${selectedMedObj.principio_ativo || ""}`,
      paciente: pac,
      prescricoesAtivasPaciente: prescsPac,
      editingPrescricaoId: editingPresc?.id || null,
    }).filter((al) => al.tipo !== "DUPLICIDADE"); // duplicidade exata já exibida acima
  }, [form.pacienteId, selectedMedObj, prescricoesAtivas, patientById, editingPresc]);

  const formResumoPosologia = useMemo(() => {
    const dosesAtivas = HORARIOS.map((h) => ({
      ...h,
      dose: toNumber(form[h.key]),
    })).filter((d) => d.dose > 0);
    const total = dosesAtivas.reduce((acc, d) => acc + d.dose, 0);
    const unidade = form.isLiquido
      ? form.unidadeDose === "gotas"
        ? "gotas"
        : "mL"
      : "comp";
    const consumoMlDia = form.isLiquido
      ? form.unidadeDose === "gotas"
        ? converterGotasParaMl(total)
        : total
      : 0;
    const volMl = toNumber(form.volumeFrascoMl);
    const duracaoFrascoDias =
      form.isLiquido && volMl > 0 && consumoMlDia > 0
        ? Math.max(1, Math.floor(volMl / consumoMlDia))
        : null;
    return {
      dosesAtivas,
      total,
      unidade,
      consumoMlDia,
      duracaoFrascoDias,
      esquema: dosesAtivas.map((d) => `${d.dose} ${unidade} (${d.hora})`).join(" · "),
    };
  }, [form]);

  const abrirNovaPrescricao = (paciente = null) => {
    setEditingPresc(null);
    setAlterReason("");
    setMedSearch("");
    setForm({
      pacienteId: paciente?.id || "",
      medicamentoId: "",
      dose06: "",
      dose08: "",
      dose14: "",
      dose22: "",
      isLiquido: false,
      unidadeDose: "comp",
      volumeFrascoMl: "",
      horarioInicio: "08:00",
      diasSemana: [],
      viaAdministracao: "Oral",
      tipoFrequencia: "diaria",
      dataInicio: hoje(),
      dataFim: "",
      diasTratamento: "",
      observacoes: "",
    });
    setPrescOpen(true);
  };

  const abrirAlterarPrescricao = (prescricao) => {
    const pacienteId = prescricao.pacienteId || prescricao.paciente_id;
    setEditingPresc(prescricao);
    setAlterReason("");
    setMedSearch("");
    const parsedDias = Array.isArray(prescricao.diasSemana)
      ? prescricao.diasSemana
      : typeof prescricao.diasSemana === "string" && prescricao.diasSemana.trim()
      ? prescricao.diasSemana.split(",").map((s) => s.trim()).filter(Boolean)
      : [];
    const iniStr = String(prescricao.dataInicio || prescricao.data_inicio || hoje()).slice(0, 10);
    const fimStr = String(prescricao.dataFim || prescricao.data_fim || "").slice(0, 10);
    const horaIni = prescricao.horarioInicio || "08:00";
    const diasCalc = fimStr && iniStr ? calcularDiasEntre(iniStr, fimStr, horaIni) : "";
    const unRaw = String(prescricao.unidade_dose || "").toLowerCase();
    const ehLiq = Boolean(prescricao.is_liquido) || unRaw === "gotas" || unRaw === "ml";
    setForm({
      pacienteId: pacienteId || "",
      medicamentoId: prescricao.medicamentoId || prescricao.medicamento_id || "",
      dose06: prescricao.dose06 ?? "",
      dose08: prescricao.dose08 ?? "",
      dose14: prescricao.dose14 ?? "",
      dose22: prescricao.dose22 ?? "",
      isLiquido: ehLiq,
      unidadeDose: ehLiq ? (unRaw === "gotas" ? "gotas" : "ml") : "comp",
      volumeFrascoMl: prescricao.volume_frasco_ml ? String(prescricao.volume_frasco_ml) : "",
      horarioInicio: horaIni,
      diasSemana: parsedDias,
      viaAdministracao: prescricao.viaAdministracao || "Oral",
      tipoFrequencia: prescricao.tipoFrequencia || "diaria",
      dataInicio: iniStr,
      dataFim: fimStr,
      diasTratamento: diasCalc ? String(diasCalc) : "",
      observacoes: prescricao.observacoes || "",
    });
    setPrescOpen(true);
  };

  const salvarPrescricao = async (event, { manterAberto = false } = {}) => {
    event?.preventDefault?.();
    const paciente = patientById.get(form.pacienteId);
    const medicamento = medicamentos.find((m) => m.id === form.medicamentoId);
    const doses = HORARIOS.map((h) => ({
      hora: h.hora,
      dose: toNumber(form[h.key]),
      key: h.key,
    })).filter((d) => d.dose > 0);

    if (!paciente) {
      toast.error("Selecione o paciente.");
      return;
    }
    if (!medicamento) {
      toast.error("Selecione o medicamento.");
      return;
    }
    if (doses.length === 0) {
      toast.error("Informe ao menos um horário com dose maior que zero.");
      return;
    }
    if (!form.dataInicio) {
      toast.error("Informe a data de início.");
      return;
    }
    if (form.dataFim && form.dataFim < form.dataInicio) {
      toast.error("A data final não pode ser anterior à data de início.");
      return;
    }

    const totalDiario = doses.reduce((total, d) => total + d.dose, 0);
    const unidade = form.isLiquido
      ? form.unidadeDose === "gotas"
        ? "gotas"
        : "mL"
      : String(medicamento.apresentacao || "").toLowerCase().includes("ml")
      ? "mL"
      : "comp";
    const esquema = doses
      .map((d) => `${d.dose} ${unidade} às ${d.hora}`)
      .join(" | ");
    const volFrascoNum = form.isLiquido ? toNumber(form.volumeFrascoMl) || extrairVolumeMl(medicamento) : null;
    const consumoMl = form.isLiquido
      ? unidade === "gotas"
        ? converterGotasParaMl(totalDiario)
        : totalDiario
      : 0;
    const duracaoFrasco =
      form.isLiquido && volFrascoNum > 0 && consumoMl > 0
        ? Math.max(1, Math.floor(volFrascoNum / consumoMl))
        : null;

    if (editingPresc && !alterReason.trim()) {
      toast.error("Informe o motivo da alteração.");
      return;
    }

    const payload = {
      pacienteId: paciente.id,
      pacienteNome: paciente.nome,
      prontuario: paciente.prontuario || "",
      alaNome: paciente.alaNome || "",
      leito: paciente.leito || "",
      medicamentoId: medicamento.id,
      medicamentoNome: medicamento.nome,
      medicamentoCodigo: medicamento.codigo || "",
      apresentacao: medicamento.apresentacao || "",
      concentracao: medicamento.concentracao || "",
      dose06: doses.find((d) => d.hora === "06:00")?.dose || null,
      dose08: doses.find((d) => d.hora === "08:00")?.dose || null,
      dose14: doses.find((d) => d.hora === "14:00")?.dose || null,
      dose22: doses.find((d) => d.hora === "22:00")?.dose || null,
      horarioInicio: form.horarioInicio || "08:00",
      diasSemana:
        form.tipoFrequencia === "semanal" && Array.isArray(form.diasSemana) && form.diasSemana.length > 0
          ? form.diasSemana.join(",")
          : "",
      dose_por_horario: JSON.stringify(
        doses.map((d) => ({ hora: d.hora, dose: d.dose, unidade }))
      ),
      totalDiario,
      esquemaPosologico: esquema,
      horarios: doses.map((d) => d.hora).join(","),
      unidade_dose: unidade,
      is_liquido: Boolean(form.isLiquido),
      volume_frasco_ml: volFrascoNum,
      duracao_frasco_dias: duracaoFrasco,
      observacoes: form.observacoes,
      dataInicio: form.dataInicio,
      dataFim: form.dataFim || null,
      status: "Ativa",
      viaAdministracao: form.viaAdministracao,
      tipoFrequencia: form.tipoFrequencia,
      medico_nome: doctor.nome || "",
      medico_crm: doctor.crm || "",
    };

    setSaving(true);
    try {
      if (editingPresc) {
        await alterarPrescricao({
          original: editingPresc,
          payload,
          paciente,
          usuario: doctor,
          motivo: alterReason,
        });
        toast.success("Prescrição alterada. A farmácia foi notificada.");
      } else {
        await criarPrescricao({ payload, paciente, usuario: doctor });
        toast.success(
          manterAberto
            ? "Prescrição salva! Selecione o próximo medicamento."
            : "Prescrição criada e enviada para a Farmácia Satélite."
        );
      }

      if (!manterAberto || editingPresc) {
        setPrescOpen(false);
      }
      setEditingPresc(null);
      setAlterReason("");
      setMedSearch("");
      setForm((prev) => ({
        ...prev,
        medicamentoId: "",
        dose06: "",
        dose08: "",
        dose14: "",
        dose22: "",
        isLiquido: false,
        unidadeDose: "comp",
        volumeFrascoMl: "",
        observacoes: "",
        dataFim: "",
        diasTratamento: "",
      }));
      queryClient.invalidateQueries({ queryKey: ["medico-prescricoes"] });
      queryClient.invalidateQueries({ queryKey: ["medico-notificacoes"] });
      queryClient.invalidateQueries({ queryKey: ["medico-ciclos"] });
    } catch (error) {
      toast.error(`Erro ao salvar prescrição: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const suspenderPrescricao = async () => {
    if (!suspendTarget) return;
    if (!suspendReason.trim()) {
      toast.error("Informe o motivo da suspensão.");
      return;
    }
    try {
      const pacienteId = suspendTarget.pacienteId || suspendTarget.paciente_id;
      const paciente =
        patientById.get(pacienteId) || {
          id: pacienteId,
          nome: suspendTarget.pacienteNome,
          prontuario: suspendTarget.prontuario,
          alaNome: suspendTarget.alaNome,
          leito: suspendTarget.leito,
        };

      await suspenderPrescricaoService({
        prescricao: suspendTarget,
        paciente,
        usuario: doctor,
        motivo: suspendReason,
      });
      toast.success("Prescrição suspensa. A farmácia foi notificada.");
      setSuspendTarget(null);
      setSuspendReason("");
      queryClient.invalidateQueries({ queryKey: ["medico-prescricoes"] });
      queryClient.invalidateQueries({ queryKey: ["medico-notificacoes"] });
      queryClient.invalidateQueries({ queryKey: ["medico-ciclos"] });
    } catch (error) {
      toast.error(`Erro ao suspender: ${error?.message || error}`);
    }
  };

  const reativar = async (prescricao) => {
    const motivo = window.prompt("Motivo da reativação da prescrição:");
    if (motivo === null) return;
    try {
      const pacienteId = prescricao.pacienteId || prescricao.paciente_id;
      const paciente =
        patientById.get(pacienteId) || {
          id: pacienteId,
          nome: prescricao.pacienteNome,
          prontuario: prescricao.prontuario,
          alaNome: prescricao.alaNome,
          leito: prescricao.leito,
        };
      await reativarPrescricao({
        prescricao,
        paciente,
        usuario: doctor,
        motivo,
      });
      toast.success("Prescrição reativada. A farmácia foi notificada.");
      queryClient.invalidateQueries({ queryKey: ["medico-prescricoes"] });
    } catch (error) {
      toast.error(`Erro ao reativar: ${error?.message || error}`);
    }
  };

  const resolverNotificacao = async (notificacao) => {
    try {
      await db.entities.NotificacaoFarmacia.update(notificacao.id, {
        status: STATUS_RESOLVIDA,
      });
      toast.success("Notificação marcada como resolvida.");
      queryClient.invalidateQueries({ queryKey: ["medico-notificacoes"] });
    } catch (error) {
      toast.error(`Erro ao atualizar notificação: ${error?.message || error}`);
    }
  };

  const imprimirReceita = (prescricaoOuLista, patientOverride = null) => {
    const lista = Array.isArray(prescricaoOuLista)
      ? prescricaoOuLista.filter(Boolean)
      : prescricaoOuLista
      ? [prescricaoOuLista]
      : [];
    if (lista.length === 0) {
      toast.error("Selecione ao menos uma prescrição para imprimir.");
      return;
    }
    const primeira = lista[0];
    const pacId = primeira?.pacienteId || primeira?.paciente_id;
    const paciente =
      patientOverride ||
      patientById.get(pacId) || {
        id: pacId,
        nome: primeira?.pacienteNome || "Paciente",
        prontuario: primeira?.prontuario || "",
        alaNome: primeira?.alaNome || "",
        leito: primeira?.leito || "",
      };
    setReceitaPrintData({
      open: true,
      patient: paciente,
      prescricoes: lista,
    });
  };

  const handleUploadLogoReceita = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("A imagem deve ter no máximo 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      setConfigReceita((prev) => ({ ...prev, logoDataUrl: dataUrl }));
      toast.success("Novo símbolo carregado! Clique em Salvar Configurações para aplicar.");
    };
    reader.onerror = () => {
      toast.error("Não foi possível ler o arquivo de imagem.");
    };
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const handleSalvarConfigReceita = (e) => {
    e?.preventDefault?.();
    const saved = saveReceitaHeaderConfig(configReceita);
    setConfigReceita(saved);
    toast.success("Configurações do cabeçalho da receita salvas!");
  };

  const handleRestaurarConfigReceita = () => {
    const restored = resetReceitaHeaderConfig();
    setConfigReceita(restored);
    toast.success("Cabeçalho restaurado para o padrão oficial do CAIS Clemente Ferreira.");
  };

  const handleSalvarPerfilMedico = async (e) => {
    e?.preventDefault?.();
    if (perfilForm.novaSenha && perfilForm.novaSenha !== perfilForm.confirmaSenha) {
      toast.error("A nova senha e a confirmação não coincidem.");
      return;
    }
    setSavingPerfil(true);
    try {
      const updateData = {
        nome: perfilForm.nome.trim() || doctor.nome || "",
        crm: perfilForm.crm.trim(),
        especialidade: perfilForm.especialidade.trim(),
        rqe: perfilForm.rqe.trim(),
      };
      if (perfilForm.novaSenha) {
        updateData.senha = perfilForm.novaSenha;
      }
      if (doctor?.id) {
        await db.entities.Usuario.update(doctor.id, updateData).catch(() => {});
      }
      const updatedDoctor = {
        ...doctor,
        nome: updateData.nome,
        crm: updateData.crm,
        especialidade: updateData.especialidade,
        rqe: updateData.rqe,
      };
      try {
        sessionStorage.setItem("zorion_active_user", JSON.stringify(updatedDoctor));
        localStorage.setItem("pharma_user", JSON.stringify(updatedDoctor));
      } catch {
        // ignore
      }
      setDoctor(updatedDoctor);
      setPerfilForm((prev) => ({ ...prev, novaSenha: "", confirmaSenha: "" }));
      toast.success("Perfil médico (CRM / Especialidade) atualizado!");
    } catch (err) {
      toast.error(`Erro ao salvar perfil: ${err?.message || err}`);
    } finally {
      setSavingPerfil(false);
    }
  };

  const activeTabInfo = useMemo(
    () => TABS.find((t) => t.id === tab) || TABS[0],
    [tab]
  );

  return (
    <div className="space-y-5">
      {/* Header v2 Médico (contextual por tela individual da sidebar) */}
      <header className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200/80 text-blue-700 text-[11px] font-bold mb-1.5">
            <Stethoscope className="w-3.5 h-3.5" />
            ZORION Médico · {activeTabInfo.label}
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
            {activeTabInfo.label}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {activeTabInfo.subtitle} ·{" "}
            <span className="capitalize">
              {doctor.nome ? `${doctor.nome} · CRM ${doctor.crm || "—"}` : "Atendimento clínico"} ·{" "}
              {format(new Date(), "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <Button
            variant="outline"
            onClick={() => {
              queryClient.invalidateQueries({ queryKey: ["medico-pacientes"] });
              queryClient.invalidateQueries({ queryKey: ["medico-prescricoes"] });
              queryClient.invalidateQueries({ queryKey: ["medico-notificacoes"] });
              toast.success("Dados clínicos atualizados.");
            }}
            className="rounded-xl h-9 text-xs font-bold bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
            Atualizar
          </Button>
          <Button
            onClick={() => abrirNovaPrescricao()}
            className="rounded-xl h-9 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-xs gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Nova prescrição
          </Button>
        </div>
      </header>

      {tab === "painel" && (
        <div className="space-y-5">
          {/* KPIs v2 clicáveis */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <button type="button" onClick={() => setTab("pacientes")} className="text-left cursor-pointer">
              <StatsCard
                title="Pacientes ativos"
                value={pacientesAtivos.length}
                subtitle="Internados em acompanhamento"
                icon={Users}
                color="green"
              />
            </button>
            <button type="button" onClick={() => setTab("prescricoes")} className="text-left cursor-pointer">
              <StatsCard
                title="Prescrições ativas"
                value={prescricoesAtivas.length}
                subtitle="Esquemas vigentes"
                icon={ClipboardList}
                color="blue"
              />
            </button>
            <button type="button" onClick={() => setTab("prescricoes")} className="text-left cursor-pointer">
              <StatsCard
                title="Sem cobertura"
                value={semCobertura.length}
                subtitle="Aguardando dispensação"
                icon={AlertTriangle}
                color="red"
                badge={semCobertura.length > 0 ? "Atenção" : undefined}
              />
            </button>
            <button type="button" onClick={() => setTab("notificacoes")} className="text-left cursor-pointer">
              <StatsCard
                title="Notificações pendentes"
                value={notificacoesPendentes.length}
                subtitle="Retornos da farmácia"
                icon={Bell}
                color="amber"
                badge={notificacoesPendentes.length > 0 ? "Pendente" : undefined}
              />
            </button>
          </div>

          {coberturaVencendo.length > 0 && (
            <div className="flex flex-col gap-2 rounded-2xl border border-amber-200/90 bg-amber-50/90 px-4 py-3 text-xs sm:text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
              <span className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                {coberturaVencendo.length} prescrição(ões) com cobertura vencida ou vencendo em até 48h.
              </span>
              <Button
                size="sm"
                variant="outline"
                className="rounded-xl border-amber-300 bg-white text-amber-800 hover:bg-amber-100 text-xs font-bold h-8"
                onClick={() => setTab("notificacoes")}
              >
                Ver notificações
              </Button>
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="rounded-2xl border-slate-200/80 bg-white p-5 shadow-2xs">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <AlertTriangle className="h-4 w-4 text-rose-500" />
                  Prescrições sem cobertura
                </h2>
                <span className="text-xs font-bold text-slate-500">
                  {semCobertura.length} item(ns)
                </span>
              </div>
              {semCobertura.length === 0 ? (
                <p className="text-sm text-slate-500">Todas as prescrições ativas estão cobertas.</p>
              ) : (
                <div className="space-y-2">
                  {semCobertura.slice(0, 8).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-rose-100 bg-rose-50/60 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-800">
                          {p.pacienteNome || "Paciente"}
                        </p>
                        <p className="truncate text-xs text-slate-600">{p.medicamentoNome}</p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="rounded-lg h-8 text-xs font-bold bg-white"
                        onClick={() => setTab("prescricoes")}
                      >
                        Ver
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="rounded-2xl border-slate-200/80 bg-white p-5 shadow-2xs">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Bell className="h-4 w-4 text-amber-500" />
                  Últimas notificações da farmácia
                </h2>
                {notificacoesPendentes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTab("notificacoes")}
                    className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                  >
                    Ver todas →
                  </button>
                )}
              </div>
              {notificacoesPendentes.length === 0 ? (
                <p className="text-sm text-slate-500">Nenhuma notificação pendente.</p>
              ) : (
                <div className="space-y-2">
                  {notificacoesPendentes.slice(0, 6).map((n) => (
                    <div key={n.id} className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
                      <p className="text-sm font-bold text-slate-800">
                        {n.tipo || "Notificação"} · {n.pacienteNome || "Paciente"}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">{n.motivo || n.medicamentoNome || "—"}</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {tab === "pacientes" && (
        <Card className="rounded-2xl border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Pacientes internados
              </h2>
              <p className="text-xs text-slate-500">
                {pacientesFiltrados.length} paciente(s) encontrado(s)
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              {alasDisponiveis.length > 0 && (
                <Select value={alaFiltro} onValueChange={setAlaFiltro}>
                  <SelectTrigger className="w-full sm:w-48 h-9 rounded-xl bg-slate-50 border-slate-200 text-xs font-bold">
                    <SelectValue placeholder="Filtrar por Ala" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todas">Todas as Alas</SelectItem>
                    {alasDisponiveis.map((ala) => (
                      <SelectItem key={ala} value={ala}>
                        {ala}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <Input
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar por nome, prontuário ou leito..."
                  className="pl-9 h-9 rounded-xl bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-500"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="text-xs font-bold uppercase text-slate-600">Paciente</TableHead>
                  <TableHead className="text-xs font-bold uppercase text-slate-600">Prontuário</TableHead>
                  <TableHead className="text-xs font-bold uppercase text-slate-600">Ala / Leito</TableHead>
                  <TableHead className="text-xs font-bold uppercase text-slate-600">Cobertura</TableHead>
                  <TableHead className="text-xs font-bold uppercase text-slate-600 text-center">Prescrições</TableHead>
                  <TableHead className="text-xs font-bold uppercase text-slate-600 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pacientesFiltrados.map((p) => {
                  const presc = prescricoesDoPaciente(p).filter((item) =>
                    isPrescricaoAtiva(item)
                  );
                  const cobertura = p.ciclo_coberto_ate;
                  return (
                    <TableRow key={p.id} className="hover:bg-slate-50/70">
                      <TableCell className="font-bold text-slate-900">
                        {p.nome}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-slate-700">{p.prontuario || "—"}</TableCell>
                      <TableCell className="text-sm text-slate-700">
                        {p.alaNome || "—"} / {p.leito || "—"}
                      </TableCell>
                      <TableCell className={cn("font-bold text-xs font-mono", coverageTone(cobertura))}>
                        {fmtDate(cobertura)}
                      </TableCell>
                      <TableCell className="text-center font-bold text-slate-800">{presc.length}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="outline" className="rounded-lg h-8 text-xs font-bold" onClick={() => setSelectedPatient(p)}>
                            Prontuário
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="rounded-lg h-8 text-xs font-bold border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                            onClick={() => {
                              setAltaTarget(p);
                              setAltaTipo("Hospitalar");
                              setAltaObs("");
                            }}
                          >
                            Dar Alta
                          </Button>
                          <Button
                            size="sm"
                            className="rounded-lg h-8 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white"
                            onClick={() => abrirNovaPrescricao(p)}
                          >
                            Prescrever
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {pacientesFiltrados.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-sm text-slate-500">
                      Nenhum paciente encontrado.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {tab === "prescricoes" && (
        <Card className="rounded-2xl border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Prescrições
              </h2>
              <p className="text-xs text-slate-500">
                {prescricoesVisiveis.length} prescrição(ões) exibida(s)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {alasDisponiveis.length > 0 && (
                <Select value={alaFiltro} onValueChange={setAlaFiltro}>
                  <SelectTrigger className="w-44 h-9 rounded-xl bg-slate-50 border-slate-200 text-xs font-bold">
                    <SelectValue placeholder="Filtrar por Ala" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todas">Todas as Alas</SelectItem>
                    {alasDisponiveis.map((ala) => (
                      <SelectItem key={ala} value={ala}>
                        {ala}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Button
                variant="outline"
                className="rounded-xl h-9 text-xs font-bold bg-slate-50 border-slate-200"
                onClick={() => setMostrarHistorico((valor) => !valor)}
              >
                {mostrarHistorico ? "Mostrar só ativas" : "Mostrar histórico"}
              </Button>
              <Button
                onClick={() => abrirNovaPrescricao()}
                className="rounded-xl h-9 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white"
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Nova
              </Button>
            </div>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="text-xs font-bold uppercase text-slate-600">Paciente</TableHead>
                  <TableHead className="text-xs font-bold uppercase text-slate-600">Medicamento</TableHead>
                  <TableHead className="text-xs font-bold uppercase text-slate-600">Esquema</TableHead>
                  <TableHead className="text-xs font-bold uppercase text-slate-600">Período</TableHead>
                  <TableHead className="text-xs font-bold uppercase text-slate-600">Status</TableHead>
                  <TableHead className="text-xs font-bold uppercase text-slate-600 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {prescricoesVisiveis.map((p) => (
                  <TableRow key={p.id} className="hover:bg-slate-50/70">
                    <TableCell className="font-bold text-slate-900">
                      {p.pacienteNome || "—"}
                    </TableCell>
                    <TableCell>
                      <p className="font-semibold text-slate-800">{p.medicamentoNome || "—"}</p>
                      <p className="text-xs text-slate-500">
                        {p.concentracao || p.apresentacao || ""}
                      </p>
                    </TableCell>
                    <TableCell>
                      <p className="text-sm font-medium text-slate-800">{p.esquemaPosologico || "—"}</p>
                      <p className="text-xs text-slate-500">
                        Dose diária: {dailyDose(p) || p.totalDiario || "—"}
                      </p>
                    </TableCell>
                    <TableCell className="text-xs font-mono text-slate-700">
                      {fmtDate(p.dataInicio || p.data_inicio)} —{" "}
                      {fmtDate(p.dataFim || p.data_fim)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={statusColor(p.status)}>
                        {p.status || "Ativa"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1.5">
                        {String(p.status || "Ativa") === "Ativa" ? (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              className="rounded-lg h-8 w-8 p-0"
                              onClick={() => abrirAlterarPrescricao(p)}
                              title="Alterar prescrição"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="rounded-lg h-8 w-8 p-0"
                              onClick={() => imprimirReceita(p)}
                              title="Imprimir receita"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="rounded-lg h-8 w-8 p-0 border-rose-200 text-rose-600 hover:bg-rose-50"
                              onClick={() => setSuspendTarget(p)}
                              title="Suspender prescrição"
                            >
                              <Ban className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              className="rounded-lg h-8 w-8 p-0"
                              onClick={() => imprimirReceita(p)}
                              title="Imprimir receita"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </Button>
                            {String(p.status) === "Suspensa" && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="rounded-lg h-8 w-8 p-0 border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                onClick={() => reativar(p)}
                                title="Reativar prescrição"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {prescricoesVisiveis.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-sm text-slate-500">
                      Nenhuma prescrição encontrada.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {tab === "memorandos" && (
        <MemorandoCompraPanel
          pacientes={pacientesAtivos}
          doctor={doctor}
          medicamentos={medicamentos}
        />
      )}

      {tab === "sentinela" && <SentinelaGestaoTab origem="Médico" />}

      {tab === "contencao" && <ProtocoloContencaoTab origem="Médico" />}

      {tab === "restricoes" && <RestricaoVisitaTab origem="Médico" />}
      {tab === "altas" && <AltasMedicasTab pacientes={pacientes} />}

      {tab === "notificacoes" && (
        <Card className="rounded-2xl border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Central de Notificações
              </h2>
              <p className="text-xs text-slate-500">
                {notificacoesPendentes.length} pendente(s) de {notificacoesNormalizadas.length} no total
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="flex rounded-xl border border-slate-200 bg-slate-100 p-0.5">
                {[
                  { id: "pendentes", label: "Pendentes" },
                  { id: "todas", label: "Todas" },
                  { id: "resolvidas", label: "Resolvidas" },
                ].map((filtro) => (
                  <button
                    key={filtro.id}
                    type="button"
                    onClick={() => setFiltroNotificacao(filtro.id)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer",
                      filtroNotificacao === filtro.id
                        ? "bg-white text-blue-700 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    {filtro.label}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <Input
                  value={buscaNotificacao}
                  onChange={(e) => setBuscaNotificacao(e.target.value)}
                  placeholder="Buscar notificação..."
                  className="h-9 w-full pl-9 text-xs sm:w-60 rounded-xl bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-500"
                />
              </div>
            </div>
          </div>

            <div className="space-y-3">
              {notificacoesFiltradas.map((n) => {
                const classe = classeDoTipo(n.tipo);
                const pendente = notificacaoPendente(n);
                const paciente = patientById.get(n.pacienteId);
                return (
                  <div
                    key={n.id}
                    className={cn(
                      "flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between",
                      classe === "suspensao"
                        ? "border-rose-200 bg-rose-50/40"
                        : classe === "alteracao"
                        ? "border-amber-200 bg-amber-50/40"
                        : "border-slate-200"
                    )}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">{n.tipo || "Notificação"}</Badge>
                        <Badge
                          variant="outline"
                          className={
                            pendente
                              ? "border-amber-200 bg-amber-50 text-amber-700"
                              : n.status === STATUS_RESOLVIDA
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-slate-200 bg-slate-100 text-slate-600"
                          }
                        >
                          {n.status}
                        </Badge>
                        {n.prioridade !== "Normal" && (
                          <Badge variant="outline" className="border-rose-200 text-rose-700">
                            {n.prioridade}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-2 font-semibold text-slate-800 dark:text-slate-100">
                        {n.pacienteNome || "Paciente"} · {n.medicamentoNome || "—"}
                      </p>
                      <p className="text-sm text-slate-500">{n.motivo || "Sem detalhes."}</p>
                      <p className="mt-1 text-xs text-slate-400">
                        {n.medicoNome || "—"} · {fmtDate(n.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setSelectedPatient(
                            paciente || {
                              id: n.pacienteId,
                              nome: n.pacienteNome,
                              prontuario: n.prontuario,
                              alaNome: n.alaNome,
                              leito: n.leito,
                            }
                          )
                        }
                      >
                        Abrir prontuário
                      </Button>
                      {pendente && (
                        <Button size="sm" variant="outline" onClick={() => resolverNotificacao(n)}>
                          Resolver
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
              {notificacoesFiltradas.length === 0 && (
                <p className="py-6 text-center text-sm text-slate-500">
                  Nenhuma notificação encontrada para este filtro.
                </p>
              )}
            </div>
          </Card>
        )}

      {tab === "configuracao" && (
        <div className="space-y-5">
          {/* Card 1: Perfil do Médico (CRM, Especialidade, RQE e Senha) */}
          <Card className="rounded-2xl border-slate-200/80 bg-white p-5 shadow-2xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-blue-600" />
                  Meu Perfil Médico (Carimbo & Credenciais)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Estes dados saem automaticamente no carimbo de receitas, atestados, relatórios e pedidos de exames.
                </p>
              </div>
            </div>

            <form onSubmit={handleSalvarPerfilMedico} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-bold text-slate-700">Nome Completo</Label>
                  <Input
                    value={perfilForm.nome}
                    onChange={(e) => setPerfilForm((p) => ({ ...p, nome: e.target.value }))}
                    placeholder="Dr(a). Nome Completo"
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">CRM (com UF)</Label>
                  <Input
                    value={perfilForm.crm}
                    onChange={(e) => setPerfilForm((p) => ({ ...p, crm: e.target.value }))}
                    placeholder="Ex: 123456-SP"
                    className="rounded-xl font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">RQE (Opcional)</Label>
                  <Input
                    value={perfilForm.rqe}
                    onChange={(e) => setPerfilForm((p) => ({ ...p, rqe: e.target.value }))}
                    placeholder="Ex: 45678"
                    className="rounded-xl font-mono"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-bold text-slate-700">Especialidade</Label>
                  <Input
                    value={perfilForm.especialidade}
                    onChange={(e) => setPerfilForm((p) => ({ ...p, especialidade: e.target.value }))}
                    placeholder="Ex: Psiquiatria / Clínica Médica"
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Nova Senha (Opcional)</Label>
                  <Input
                    type="password"
                    value={perfilForm.novaSenha}
                    onChange={(e) => setPerfilForm((p) => ({ ...p, novaSenha: e.target.value }))}
                    placeholder="Deixe vazio para manter"
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Confirmar Nova Senha</Label>
                  <Input
                    type="password"
                    value={perfilForm.confirmaSenha}
                    onChange={(e) => setPerfilForm((p) => ({ ...p, confirmaSenha: e.target.value }))}
                    placeholder="Repita a nova senha"
                    className="rounded-xl"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={savingPerfil}
                  className="rounded-xl h-9 px-5 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white"
                >
                  {savingPerfil ? "Salvando..." : "Salvar Meu Perfil Médico"}
                </Button>
              </div>
            </form>
          </Card>

          <div className="grid gap-5 lg:grid-cols-12">
          {/* Formulário de Configuração do Cabeçalho Oficial da Receita */}
          <Card className="lg:col-span-7 rounded-2xl border-slate-200/80 bg-white p-5 shadow-2xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Settings className="w-4 h-4 text-blue-600" />
                  Configuração da Receita Médica (A4)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Atualize o brasão/símbolo oficial do Estado, nome do governador e dados da unidade sempre que houver troca de gestão.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRestaurarConfigReceita}
                className="rounded-xl h-8 text-xs font-bold gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restaurar Padrão SP
              </Button>
            </div>

            <form onSubmit={handleSalvarConfigReceita} className="space-y-4">
              {/* Upload do Símbolo / Brasão do Estado */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="h-20 w-36 shrink-0 rounded-xl border border-slate-200 bg-white flex items-center justify-center p-2 overflow-hidden">
                  <img
                    src={getReceitaLogoSrc(configReceita)}
                    alt="Símbolo oficial do Estado"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="flex-1 space-y-2">
                  <p className="text-xs font-bold text-slate-800">
                    Símbolo / Brasão Oficial do Estado de São Paulo
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Por padrão utiliza o brasão oficial do Estado de São Paulo (gestão atual). Envie uma nova imagem (PNG, JPG ou SVG até 2 MB) quando mudar o governador ou identidade visual.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      Trocar Símbolo / Logo
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/svg+xml,image/webp"
                        onChange={handleUploadLogoReceita}
                        className="hidden"
                      />
                    </label>
                    {configReceita.logoDataUrl && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-xl h-8 text-xs font-bold"
                        onClick={() =>
                          setConfigReceita((prev) => ({ ...prev, logoDataUrl: "" }))
                        }
                      >
                        Usar Brasão SP Padrão
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-bold text-slate-700">Governo / Órgão</Label>
                  <Input
                    value={configReceita.governo}
                    onChange={(e) =>
                      setConfigReceita((prev) => ({ ...prev, governo: e.target.value }))
                    }
                    placeholder="GOVERNO DO ESTADO DE SÃO PAULO"
                    className="rounded-xl"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Secretaria</Label>
                  <Input
                    value={configReceita.secretaria}
                    onChange={(e) =>
                      setConfigReceita((prev) => ({ ...prev, secretaria: e.target.value }))
                    }
                    placeholder="Secretaria de Estado da Saúde"
                    className="rounded-xl"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Governador Atual</Label>
                  <Input
                    value={configReceita.governador}
                    onChange={(e) =>
                      setConfigReceita((prev) => ({ ...prev, governador: e.target.value }))
                    }
                    placeholder="Governador Tarcísio de Freitas"
                    className="rounded-xl"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Nome da Unidade / Hospital</Label>
                  <Input
                    value={configReceita.unidade}
                    onChange={(e) =>
                      setConfigReceita((prev) => ({ ...prev, unidade: e.target.value }))
                    }
                    placeholder="Unidade Hospitalar · ZORION Saúde"
                    className="rounded-xl"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">CNES (Opcional)</Label>
                  <Input
                    value={configReceita.cnes}
                    onChange={(e) =>
                      setConfigReceita((prev) => ({ ...prev, cnes: e.target.value }))
                    }
                    placeholder="Ex: 2077485"
                    className="rounded-xl"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-bold text-slate-700">Endereço / Telefone da Unidade (Opcional)</Label>
                  <Input
                    value={configReceita.endereco}
                    onChange={(e) =>
                      setConfigReceita((prev) => ({ ...prev, endereco: e.target.value }))
                    }
                    placeholder="Rua..., nº — Cidade/SP · Tel: (11)..."
                    className="rounded-xl"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-bold text-slate-700">Texto do Rodapé da Receita</Label>
                  <Input
                    value={configReceita.rodape}
                    onChange={(e) =>
                      setConfigReceita((prev) => ({ ...prev, rodape: e.target.value }))
                    }
                    placeholder="Documento emitido pelo sistema ZORION Médico — válido mediante assinatura e carimbo do prescritor."
                    className="rounded-xl"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button
                  type="submit"
                  className="rounded-xl h-10 px-5 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white"
                >
                  Salvar Configurações da Receita
                </Button>
              </div>
            </form>
          </Card>

          {/* Pré-visualização ao vivo do Cabeçalho Oficial A4 */}
          <Card className="lg:col-span-5 rounded-2xl border-slate-200/80 bg-white p-5 shadow-2xs flex flex-col justify-between gap-4">
            <div>
              <h3 className="text-sm font-black text-slate-900 mb-1">
                Pré-visualização do Cabeçalho Impresso (A4)
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                É exatamente assim que o topo da receita sairá na folha A4 pronta para assinatura e carimbo.
              </p>

              <div className="rounded-xl border-2 border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center gap-3.5 border-b-2 border-slate-900 pb-3">
                  <div className="h-14 w-24 shrink-0 flex items-center justify-center">
                    <img
                      src={getReceitaLogoSrc(configReceita)}
                      alt="Prévia Brasão SP"
                      className="max-h-14 max-w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-black uppercase tracking-tight text-slate-900 leading-tight">
                      {configReceita.governo || "GOVERNO DO ESTADO DE SÃO PAULO"}
                    </p>
                    {configReceita.secretaria && (
                      <p className="text-[11px] font-bold text-slate-700 leading-tight mt-0.5">
                        {configReceita.secretaria}
                      </p>
                    )}
                    {configReceita.unidade && (
                      <p className="text-[11px] font-semibold text-slate-600 leading-tight">
                        {configReceita.unidade}
                        {configReceita.cnes ? ` · CNES ${configReceita.cnes}` : ""}
                      </p>
                    )}
                    {configReceita.governador && (
                      <p className="text-[10px] font-medium text-slate-500 mt-0.5">
                        Gestão: {configReceita.governador}
                      </p>
                    )}
                    {configReceita.endereco && (
                      <p className="text-[10px] text-slate-500">{configReceita.endereco}</p>
                    )}
                  </div>
                </div>

                <div className="mt-3 space-y-2 text-[11px] text-slate-500">
                  <div className="h-3 w-3/4 rounded bg-slate-100" />
                  <div className="h-3 w-1/2 rounded bg-slate-100" />
                  <div className="mt-3 pt-2 border-t border-dashed border-slate-200 text-center text-[10px] text-slate-400">
                    {configReceita.rodape}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-blue-50 border border-blue-200/80 p-3 text-xs text-blue-800">
              <strong>Dica:</strong> Para imprimir várias medicações, alterações ou suspensões juntas em uma só folha A4, abra o <strong>Prontuário</strong> do paciente, vá na aba <strong>Prescrições</strong>, marque as caixas desejadas e clique em <strong>Imprimir Receita Unificada</strong>.
            </div>
          </Card>
          </div>
        </div>
      )}

      <ReceitaUnificadaModal
        open={receitaPrintData.open}
        onOpenChange={(open) =>
          setReceitaPrintData((prev) => ({ ...prev, open }))
        }
        patient={receitaPrintData.patient}
        prescricoes={receitaPrintData.prescricoes}
        todasPrescricoes={prescricoes}
        doctor={doctor}
      />

      <ProntuarioMedicoModal
        open={!!selectedPatient}
        onOpenChange={(open) => !open && setSelectedPatient(null)}
        patient={selectedPatient}
        prescricoes={prescricoes}
        doctor={doctor}
        onNovaPrescricao={(paciente) => {
          setSelectedPatient(null);
          abrirNovaPrescricao(paciente);
        }}
        onAlterarPrescricao={(prescricao) => {
          setSelectedPatient(null);
          abrirAlterarPrescricao(prescricao);
        }}
        onSuspenderPrescricao={(prescricao) => {
          setSelectedPatient(null);
          setSuspendTarget(prescricao);
        }}
        onImprimirReceita={imprimirReceita}
        onRefresh={() => {
          queryClient.invalidateQueries({ queryKey: ["medico-prescricoes"] });
          queryClient.invalidateQueries({ queryKey: ["medico-ciclos"] });
        }}
      />


      {/* Nova prescrição */}
      <Dialog
        open={prescOpen}
        onOpenChange={(open) => {
          setPrescOpen(open);
          if (!open) {
            setEditingPresc(null);
            setAlterReason("");
          }
        }}
      >
        <DialogContent className="max-w-2xl max-h-[86vh] overflow-y-auto p-5">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Stethoscope className="h-5 w-5 text-blue-600" />
              {editingPresc ? "Alterar prescrição" : "Nova prescrição"}
            </DialogTitle>
            <DialogDescription>
              {editingPresc
                ? "A prescrição atual será substituída e a farmácia será notificada."
                : "A prescrição é enviada para a Farmácia Satélite, que define o ciclo de entrega."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={salvarPrescricao} className="space-y-4">
            {editingPresc && (
              <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
                <p className="text-xs font-semibold text-amber-800">
                  Prescrição atual: {editingPresc.medicamentoNome} ·{" "}
                  {editingPresc.esquemaPosologico || "—"}
                </p>
                <Label>Motivo da alteração *</Label>
                <Textarea
                  value={alterReason}
                  onChange={(e) => setAlterReason(e.target.value)}
                  placeholder="Descreva o motivo clínico da alteração"
                  rows={2}
                />
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Paciente *</Label>
                <Select
                  value={form.pacienteId}
                  onValueChange={(value) => setForm((prev) => ({ ...prev, pacienteId: value }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o paciente" />
                  </SelectTrigger>
                  <SelectContent>
                    {pacientesAtivos.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.nome} · {p.prontuario || "sem prontuário"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs font-bold text-slate-700">Medicamento *</Label>
                {selectedMedObj ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-blue-900 truncate">
                        {selectedMedObj.nome}
                      </p>
                      <p className="text-[11px] text-blue-700 truncate">
                        {[selectedMedObj.concentracao, selectedMedObj.apresentacao, selectedMedObj.codigo]
                          .filter(Boolean)
                          .join(" · ") || "Selecionado"}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="rounded-lg h-7 text-xs font-bold bg-white"
                      onClick={() => {
                        setForm((prev) => ({ ...prev, medicamentoId: "" }));
                        setMedSearch("");
                      }}
                    >
                      Trocar
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <Input
                        value={medSearch}
                        onChange={(e) => setMedSearch(e.target.value)}
                        placeholder="Digite para buscar medicamento, princípio ativo ou código..."
                        className="pl-9 rounded-xl bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-500"
                      />
                    </div>
                    <div className="max-h-40 overflow-y-auto zorion-scrollbar rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                      {medicamentosFiltradosForm.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            const isAnti = isMedicamentoAntibiotico(m);
                            const ehLiq = isLiquido(m);
                            const volMl = ehLiq ? extrairVolumeMl(m) : "";
                            const ehGotas = `${m.nome || ""} ${m.apresentacao || ""}`
                              .toLowerCase()
                              .includes("gota");
                            setForm((prev) => {
                              const next = {
                                ...prev,
                                medicamentoId: m.id,
                                isLiquido: ehLiq,
                                unidadeDose: ehLiq ? (ehGotas ? "gotas" : "ml") : "comp",
                                volumeFrascoMl: ehLiq ? String(volMl || 20) : "",
                              };
                              if (isAnti && !prev.dataFim) {
                                const inicio = prev.dataInicio || hoje();
                                const hora = prev.horarioInicio || "08:00";
                                next.diasTratamento = "7";
                                next.dataFim = calcularDataFim(inicio, 7, hora);
                              }
                              return next;
                            });
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-blue-50/70 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">
                              {m.nome}
                            </p>
                            {(m.concentracao || m.apresentacao) && (
                              <p className="text-[11px] text-slate-500 truncate">
                                {[m.concentracao, m.apresentacao].filter(Boolean).join(" · ")}
                              </p>
                            )}
                          </div>
                          {m.codigo && (
                            <span className="text-[10px] font-mono font-semibold text-slate-500 shrink-0">
                              {m.codigo}
                            </span>
                          )}
                        </button>
                      ))}
                      {medicamentosFiltradosForm.length === 0 && (
                        <p className="py-4 text-center text-xs text-slate-500">
                          Nenhum medicamento encontrado.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* ALERTAS DE SEGURANÇA CLÍNICA: ALERGIAS E DUPLICIDADE */}
            {alergiasPacienteForm.length > 0 && (
              <div
                className={cn(
                  "rounded-xl border p-3 text-xs space-y-1",
                  alergiaConflito
                    ? "border-rose-400 bg-rose-50 text-rose-900 ring-1 ring-rose-300"
                    : "border-rose-200 bg-rose-50/60 text-rose-800"
                )}
              >
                <div className="flex items-center gap-1.5 font-black uppercase text-[11px]">
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                  {alergiaConflito
                    ? `ATENÇÃO CRÍTICA: Alergia registrada para "${alergiaConflito.agente}"!`
                    : `Alergias registradas no prontuário (${alergiasPacienteForm.length}):`}
                </div>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {alergiasPacienteForm.map((a) => (
                    <Badge
                      key={a.id}
                      variant="outline"
                      className="bg-white border-rose-300 text-rose-800 text-[10px] font-bold"
                    >
                      {a.agente} {a.gravidade ? `(${a.gravidade})` : ""}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {duplicidadeAtiva && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-black">
                    Duplicidade detectada: este paciente já possui prescrição ativa de{" "}
                    {duplicidadeAtiva.medicamentoNome}!
                  </p>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    Esquema atual: {duplicidadeAtiva.esquemaPosologico || "—"}. Caso deseje mudar a dose, use <strong>Alterar prescrição</strong> no prontuário.
                  </p>
                </div>
              </div>
            )}

            {alertasInteracaoForm.length > 0 && (
              <div className="space-y-2">
                {alertasInteracaoForm.map((al, idx) => (
                  <div
                    key={`${al.tipo}-${idx}`}
                    className={
                      al.nivel === "critico"
                        ? "rounded-xl border-2 border-rose-400 bg-rose-50 p-3 text-xs text-rose-950 flex items-start gap-2"
                        : "rounded-xl border border-amber-300 bg-amber-50/90 p-3 text-xs text-amber-950 flex items-start gap-2"
                    }
                  >
                    <AlertTriangle
                      className={
                        al.nivel === "critico"
                          ? "w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                          : "w-4 h-4 text-amber-600 shrink-0 mt-0.5"
                      }
                    />
                    <div>
                      <p className="font-black">{al.titulo}</p>
                      <p className="text-[11px] mt-0.5 opacity-90">{al.detalhe}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* PAINEL DE GOTAS / MEDICAMENTO LÍQUIDO / FRASCO */}
            <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-sky-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.isLiquido)}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setForm((prev) => ({
                        ...prev,
                        isLiquido: checked,
                        unidadeDose: checked
                          ? prev.unidadeDose === "ml"
                            ? "ml"
                            : "gotas"
                          : "comp",
                        volumeFrascoMl:
                          checked && !prev.volumeFrascoMl
                            ? String(extrairVolumeMl(selectedMedObj) || 20)
                            : prev.volumeFrascoMl,
                      }));
                    }}
                    className="h-4 w-4 rounded border-sky-400 text-blue-600 accent-blue-600 cursor-pointer"
                  />
                  <Droplets className="w-4 h-4 text-sky-600" />
                  Prescrição em Gotas ou Líquido (mL / Frasco)
                </label>
                {form.isLiquido && (
                  <div className="inline-flex rounded-lg border border-sky-200 bg-white p-0.5">
                    {[
                      { id: "gotas", label: "Gotas" },
                      { id: "ml", label: "mL" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({ ...prev, unidadeDose: opt.id }))
                        }
                        className={cn(
                          "px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer",
                          form.unidadeDose === opt.id
                            ? "bg-blue-600 text-white"
                            : "text-slate-600 hover:bg-slate-100"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {form.isLiquido && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-sky-200/70">
                  <div className="flex items-center gap-2">
                    <Label className="text-[11px] font-bold text-slate-700 whitespace-nowrap">
                      Volume do Frasco (mL):
                    </Label>
                    <Input
                      type="number"
                      min="1"
                      step="1"
                      value={form.volumeFrascoMl}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, volumeFrascoMl: e.target.value }))
                      }
                      placeholder="Ex: 20"
                      className="h-8 w-24 text-xs font-bold bg-white rounded-lg"
                    />
                  </div>
                  <div className="text-[11px] font-semibold text-sky-900">
                    {form.unidadeDose === "gotas" && formResumoPosologia.total > 0 && (
                      <span>
                        {formResumoPosologia.total} gotas/dia ≈{" "}
                        <strong>{formResumoPosologia.consumoMlDia} mL/dia</strong> (20 gotas = 1 mL)
                      </span>
                    )}
                    {formResumoPosologia.duracaoFrascoDias && (
                      <span className="ml-2 px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-bold">
                        1 frasco dura ~{formResumoPosologia.duracaoFrascoDias} dia(s)
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* APRAZAMENTO 24H (08h · 14h · 22h · 06h) */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Aprazamento 24h ({form.isLiquido ? (form.unidadeDose === "gotas" ? "em Gotas" : "em mL") : "em Comprimidos / Un."})
                </Label>
                <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-xs font-bold font-mono">
                  Total: {formResumoPosologia.total} {formResumoPosologia.unidade}/dia
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {HORARIOS.map((h) => {
                  const ativo = toNumber(form[h.key]) > 0;
                  return (
                    <div
                      key={h.key}
                      className={cn(
                        "rounded-xl border p-2.5 bg-white space-y-2 transition-colors",
                        ativo ? "border-blue-400 ring-1 ring-blue-200" : "border-slate-200"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-slate-800 font-mono">
                          {h.hora}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500">
                          {h.turno}
                        </span>
                      </div>
                      <Input
                        type="number"
                        min="0"
                        step="1"
                        value={form[h.key]}
                        onChange={(e) => {
                          setForm((prev) => ({
                            ...prev,
                            [h.key]: e.target.value,
                          }));
                        }}
                        placeholder="0"
                        className="h-9 text-center font-mono font-bold text-sm rounded-lg"
                      />
                    </div>
                  );
                })}
              </div>

              {formResumoPosologia.esquema && (
                <p className="text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200/70 rounded-xl px-3 py-1.5 font-mono">
                  Esquema: {formResumoPosologia.esquema}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Horário de início</Label>
                <Select
                  value={form.horarioInicio}
                  onValueChange={(value) =>
                    setForm((prev) => {
                      const fim = prev.diasTratamento
                        ? calcularDataFim(prev.dataInicio || hoje(), prev.diasTratamento, value)
                        : prev.dataFim;
                      return { ...prev, horarioInicio: value, dataFim: fim };
                    })
                  }
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="08:00">08:00 (Manhã)</SelectItem>
                    <SelectItem value="14:00">14:00 (Tarde)</SelectItem>
                    <SelectItem value="22:00">22:00 (Noite)</SelectItem>
                    <SelectItem value="06:00">06:00 (Madrugada)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Via de administração *</Label>
                <Select
                  value={form.viaAdministracao}
                  onValueChange={(value) =>
                    setForm((prev) => ({ ...prev, viaAdministracao: value }))
                  }
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {VIAS.map((via) => (
                      <SelectItem key={via} value={via}>
                        {via}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Frequência</Label>
                <Select
                  value={form.tipoFrequencia}
                  onValueChange={(value) =>
                    setForm((prev) => ({ ...prev, tipoFrequencia: value }))
                  }
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FREQUENCIAS.map((f) => (
                      <SelectItem key={f.value} value={f.value}>
                        {f.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {form.tipoFrequencia === "semanal" && (
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Dias da semana</Label>
                <div className="flex flex-wrap gap-1.5">
                  {DIAS_SEMANA_OPCOES.map((dia) => {
                    const checked = (form.diasSemana || []).includes(dia.key);
                    return (
                      <button
                        key={dia.key}
                        type="button"
                        onClick={() =>
                          setForm((prev) => {
                            const list = prev.diasSemana || [];
                            return {
                              ...prev,
                              diasSemana: list.includes(dia.key)
                                ? list.filter((d) => d !== dia.key)
                                : [...list, dia.key],
                            };
                          })
                        }
                        className={cn(
                          "px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer",
                          checked
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50"
                        )}
                      >
                        {dia.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Período / Duração do Tratamento (idêntico ao modelo Satélite: antibióticos, nimesulida x dias, ou uso contínuo) */}
            {(() => {
              const isAnti = isMedicamentoAntibiotico(selectedMedObj);
              const horaIni = form.horarioInicio || "08:00";
              return (
                <div
                  className={cn(
                    "rounded-2xl border p-4 space-y-3",
                    isAnti
                      ? "border-purple-200 bg-purple-50/60"
                      : "border-slate-200 bg-slate-50/70"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Período / Duração do Tratamento
                    </Label>
                    {isAnti && (
                      <Badge className="bg-purple-600 text-white text-[10px] font-bold">
                        Antibiótico · Duração Programada
                      </Badge>
                    )}
                  </div>

                  {isAnti && (
                    <p className="text-xs text-purple-800 bg-purple-100/80 p-2.5 rounded-xl border border-purple-200">
                      Para antibióticos, defina a quantidade de dias ou a data de término. Ao alcançar o fim do período,{" "}
                      <strong>o sistema suspenderá a prescrição automaticamente</strong>.
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold text-slate-700">
                        Data de Início *
                      </Label>
                      <Input
                        type="date"
                        className="bg-white text-xs font-medium h-9 rounded-xl"
                        value={form.dataInicio}
                        onChange={(e) => {
                          const newInicio = e.target.value;
                          setForm((prev) => {
                            const newFim = prev.diasTratamento
                              ? calcularDataFim(newInicio, prev.diasTratamento, prev.horarioInicio || "08:00")
                              : prev.dataFim;
                            return { ...prev, dataInicio: newInicio, dataFim: newFim };
                          });
                        }}
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold text-slate-700">
                        Duração (Dias)
                      </Label>
                      <Input
                        type="number"
                        min="1"
                        step="1"
                        placeholder="Ex: 5 ou 7"
                        className="bg-white text-xs font-bold h-9 rounded-xl"
                        value={form.diasTratamento}
                        onChange={(e) => {
                          const dias = e.target.value;
                          setForm((prev) => {
                            const newFim = dias
                              ? calcularDataFim(prev.dataInicio || hoje(), dias, prev.horarioInicio || "08:00")
                              : "";
                            return { ...prev, diasTratamento: dias, dataFim: newFim };
                          });
                        }}
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold text-slate-700">
                        Data de Término
                      </Label>
                      <Input
                        type="date"
                        className="bg-white text-xs font-medium h-9 rounded-xl"
                        value={form.dataFim || ""}
                        onChange={(e) => {
                          const newFim = e.target.value;
                          setForm((prev) => {
                            const dias =
                              newFim && prev.dataInicio
                                ? calcularDiasEntre(prev.dataInicio, newFim, prev.horarioInicio || "08:00")
                                : "";
                            return { ...prev, dataFim: newFim, diasTratamento: dias ? String(dias) : "" };
                          });
                        }}
                      />
                    </div>
                  </div>

                  {/* Atalhos rápidos de duração */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] text-slate-500 font-semibold mr-0.5">
                      Duração rápida:
                    </span>
                    {[3, 5, 7, 10, 14, 21].map((dias) => (
                      <button
                        type="button"
                        key={dias}
                        onClick={() => {
                          setForm((prev) => {
                            const inicio = prev.dataInicio || hoje();
                            const fim = calcularDataFim(inicio, dias, prev.horarioInicio || "08:00");
                            return {
                              ...prev,
                              dataInicio: inicio,
                              diasTratamento: String(dias),
                              dataFim: fim,
                            };
                          });
                        }}
                        className={cn(
                          "px-2.5 py-1 rounded-lg border text-xs font-bold transition-colors cursor-pointer",
                          String(form.diasTratamento) === String(dias)
                            ? "bg-blue-600 text-white border-blue-600"
                            : "border-slate-200 bg-white hover:bg-blue-50 text-slate-700"
                        )}
                      >
                        {dias} Dias
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, diasTratamento: "", dataFim: "" }))
                      }
                      className={cn(
                        "px-2.5 py-1 rounded-lg border text-xs font-bold transition-colors cursor-pointer ml-auto",
                        !form.dataFim
                          ? "bg-slate-800 text-white border-slate-800"
                          : "border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
                      )}
                      title="Medicamento de uso contínuo sem previsão de suspensão automática"
                    >
                      Uso Contínuo (Sem término)
                    </button>
                  </div>

                  {/* Prévia do tratamento */}
                  <div className="text-[11px] pt-0.5">
                    {form.dataFim ? (
                      <span className="text-emerald-700 font-semibold">
                        ✓ Tratamento de{" "}
                        <strong>
                          {form.diasTratamento || calcularDiasEntre(form.dataInicio, form.dataFim, horaIni)} dias
                        </strong>
                        : de {fmtDate(form.dataInicio)} (início às {horaIni}) até {fmtDate(form.dataFim)}
                        {horaIni === "22:00" || horaIni === "14:00" ? " (encerra de dia)" : ""}.
                        Suspensão automática programada.
                      </span>
                    ) : (
                      <span className="text-slate-500 italic">
                        Uso Contínuo selecionado. A medicação permanecerá ativa até suspensão manual.
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}

            <div className="space-y-1.5">
              <Label>Observações</Label>
              <Textarea
                value={form.observacoes}
                onChange={(e) => setForm((prev) => ({ ...prev, observacoes: e.target.value }))}
                placeholder="Informações adicionais para a farmácia"
                rows={3}
              />
            </div>

            <div className="flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">
              <CalendarDays className="h-4 w-4" />
              O ciclo de 8, 15 ou personalizado é definido pela Farmácia Satélite.
            </div>

            <DialogFooter className="gap-2 sm:gap-2">
              <Button type="button" variant="outline" onClick={() => setPrescOpen(false)} disabled={saving}>
                Cancelar
              </Button>
              {!editingPresc && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={(e) => salvarPrescricao(e, { manterAberto: true })}
                  className="border-blue-300 text-blue-700 hover:bg-blue-50 font-semibold"
                >
                  {saving ? "Salvando..." : "Salvar e adicionar outro"}
                </Button>
              )}
              <Button
                type="submit"
                disabled={saving}
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold"
              >
                {saving
                  ? "Salvando..."
                  : editingPresc
                  ? "Salvar alteração"
                  : "Salvar prescrição"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Alta Médica -> libera Memorando de Alta na Enfermagem e notifica Farmácia/NIR */}
      <Dialog open={!!altaTarget} onOpenChange={(v) => !v && setAltaTarget(null)}>
        <DialogContent className="max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-black text-emerald-800">
              Conceder Alta Médica
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              {altaTarget?.nome} · Prontuário {altaTarget?.prontuario || "S/N"} ·{" "}
              {altaTarget?.alaNome || "Sem ala"} / Leito {altaTarget?.leito || "S/L"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Tipo de alta</Label>
              <Select value={altaTipo} onValueChange={setAltaTipo}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Hospitalar">Alta Hospitalar</SelectItem>
                  <SelectItem value="Transferência">Alta por Transferência</SelectItem>
                  <SelectItem value="Administrativa">Alta Administrativa</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">
                Orientações de alta / medicações para a Enfermagem e Farmácia
              </Label>
              <Textarea
                value={altaObs}
                onChange={(e) => setAltaObs(e.target.value)}
                placeholder="Ex: Entregar medicação de uso contínuo para 7 dias, orientar retorno ambulatorial..."
                rows={4}
                className="text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setAltaTarget(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={salvandoAlta}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={async () => {
                if (!altaTarget) return;
                setSalvandoAlta(true);
                try {
                  const agora = new Date().toISOString();
                  await db.entities.NIRAlta.create({
                    paciente_id: String(altaTarget.id),
                    paciente_nome: altaTarget.nome,
                    prontuario: altaTarget.prontuario || "",
                    tipo: altaTipo,
                    data_prevista: new Date().toISOString().slice(0, 10),
                    status: "Confirmada",
                    observacoes: altaObs.trim() || "Alta médica autorizada.",
                    profissional: `${doctor.nome || "Médico"}${doctor.crm ? ` (CRM ${doctor.crm})` : ""}`,
                    created_at: agora,
                  });
                  await db.entities.NotificacaoFarmacia.create({
                    tipo: "Alta médica",
                    pacienteId: String(altaTarget.id),
                    pacienteNome: altaTarget.nome,
                    prontuario: altaTarget.prontuario || "",
                    alaNome: altaTarget.alaNome || "",
                    leito: altaTarget.leito || "",
                    medicamentoNome: `Alta ${altaTipo}`,
                    motivo:
                      altaObs.trim() ||
                      "Alta médica concedida — Enfermagem emitirá Memorando de Alta para Farmácia.",
                    medicoNome: doctor.nome || "Médico",
                    crm: doctor.crm || "",
                    status: "Pendente",
                    prioridade: "Alta",
                    created_at: agora,
                  });
                  queryClient.invalidateQueries({ queryKey: ["nir-altas"] });
                  queryClient.invalidateQueries({ queryKey: ["enf-altas-medicas"] });
                  queryClient.invalidateQueries({ queryKey: ["medico-notificacoes"] });
                  setAltaTarget(null);
                  toast.success(
                    `Alta médica registrada para ${altaTarget.nome}! A Enfermagem já pode gerar o Memorando de Alta para a Farmácia.`
                  );
                } catch (err) {
                  toast.error(`Erro ao registrar alta: ${err?.message || err}`);
                } finally {
                  setSalvandoAlta(false);
                }
              }}
            >
              {salvandoAlta ? "Registrando..." : "Confirmar Alta Médica"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Suspender prescrição */}
      <Dialog open={!!suspendTarget} onOpenChange={() => setSuspendTarget(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-700">
              <Ban className="h-5 w-5" />
              Suspender prescrição
            </DialogTitle>
            <DialogDescription>
              {suspendTarget?.medicamentoNome} — {suspendTarget?.pacienteNome}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Motivo da suspensão *</Label>
            <Textarea
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="Descreva o motivo clínico da suspensão"
              rows={4}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSuspendTarget(null)}>
              Cancelar
            </Button>
            <Button className="bg-rose-600 hover:bg-rose-700 text-white" onClick={suspenderPrescricao}>
              Confirmar suspensão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
