import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/db";
import RestricaoVisitaTab from "@/components/shared/RestricaoVisitaTab";
import CalendarioInternacoesTab from "@/components/shared/CalendarioInternacoesTab";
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
  Activity,
  CalendarDays,
  Check,
  ClipboardList,
  HeartHandshake,
  Home,
  Plus,
  Printer,
  Search,
  Send,
  Settings,
  ShieldCheck,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";

const TABS = [
  { id: "painel", label: "Painel", icon: Activity },
  { id: "calendario", label: "Calendário de Internações", icon: CalendarDays },
  { id: "pacientes", label: "Pacientes", icon: Users },
  { id: "estudo", label: "Estudo Social", icon: ClipboardList },
  { id: "atendimentos", label: "Atendimentos", icon: HeartHandshake },
  { id: "visitas", label: "Visitas", icon: Home },
  { id: "restricoes", label: "Restrição de Visitas", icon: ShieldCheck },
  { id: "encaminhamentos", label: "Encaminhamentos", icon: Send },
  { id: "beneficios", label: "Benefícios", icon: Wallet },
  { id: "relatorios", label: "Relatórios", icon: TrendingUp },
  { id: "alta", label: "Alta / Desligamento", icon: Check },
  { id: "configuracao", label: "Configuração", icon: Settings },
];

const PRIORIDADES = ["Baixa", "Normal", "Alta", "Urgente"];
const TIPOS_ATENDIMENTO = [
  "Individual",
  "Familiar",
  "Casal",
  "Grupo",
  "Orientação de direitos",
  "Visita institucional",
  "Teleatendimento",
];
const MODALIDADES = ["Presencial", "Domiciliar", "Remoto", "Institucional"];
const DEMANDAS = [
  "Vulnerabilidade social",
  "Risco social",
  "Suporte familiar",
  "Orientação de direitos",
  "Benefício social",
  "Violência / negligência",
  "Preparação de alta",
  "Outro",
];
const DESTINOS = [
  "CRAS",
  "CREAS",
  "CAPS",
  "INSS",
  "Ministério Público",
  "Defensoria Pública",
  "Conselho Tutelar",
  "Rede de saúde",
  "Família / rede de apoio",
  "Outro",
];
const BENEFICIOS = [
  "BPC / LOAS",
  "Auxílio-doença",
  "Aposentadoria",
  "Bolsa Família",
  "Auxílio-aluguel",
  "Cesta básica",
  "Passagem / transporte",
  "Outro",
];
const STATUS_ENCAMINHAMENTO = ["Pendente", "Em andamento", "Concluído", "Cancelado"];
const STATUS_BENEFICIO = ["Avaliação", "Solicitado", "Deferido", "Indeferido", "Concluído"];
const STATUS_ALTA = ["Em preparação", "Concluída", "Cancelada"];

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

const FORM_ESTUDO = {
  paciente_id: "",
  data: hojeISO(),
  demanda: "Vulnerabilidade social",
  composicao_familiar: "",
  moradia: "",
  renda: "",
  escolaridade: "",
  trabalho: "",
  saude: "",
  rede_apoio: "",
  vulnerabilidades: "",
  riscos: "",
  analise: "",
  parecer: "",
  status: "Concluído",
};

const FORM_ATENDIMENTO = {
  paciente_id: "",
  tipo: "Individual",
  modalidade: "Presencial",
  demanda: "Suporte familiar",
  data: hojeISO(),
  duracao: 50,
  objetivo: "",
  relato: "",
  analise: "",
  encaminhamentos: "",
  status: "Realizado",
};

const FORM_VISITA = {
  paciente_id: "",
  tipo: "Domiciliar",
  data: hojeISO(),
  contexto: "",
  composicao_familiar: "",
  condicoes_moradia: "",
  renda: "",
  vulnerabilidades: "",
  riscos: "",
  orientacoes: "",
  encaminhamentos: "",
  participantes: "",
  status: "Realizada",
};

const FORM_ENCAMINHAMENTO = {
  paciente_id: "",
  destino: "CRAS",
  motivo: "",
  prioridade: "Normal",
  status: "Pendente",
  data: hojeISO(),
  retorno: "",
};

const FORM_BENEFICIO = {
  paciente_id: "",
  tipo: "BPC / LOAS",
  numero: "",
  status: "Avaliação",
  data_solicitacao: hojeISO(),
  data_concessao: "",
  observacoes: "",
};

const FORM_ALTA = {
  paciente_id: "",
  data_prevista: hojeISO(),
  resumo: "",
  rede_apoio: "",
  orientacoes: "",
  status: "Em preparação",
};

function carregarConfig() {
  try {
    const raw = localStorage.getItem("zorion_ss_config");
    if (raw) return JSON.parse(raw);
  } catch {
    // configuração local inválida
  }
  return { nome: "", cress: "" };
}

export default function ServicoSocial() {
  const queryClient = useQueryClient();
  const usuario = useMemo(() => getActiveUser() || {}, []);
  const [config, setConfig] = useState(carregarConfig);

  const profissional = useMemo(
    () => ({
      nome: config.nome || usuario.nome || "Assistente Social",
      cress: config.cress || usuario.cress || "",
      perfil: usuario.perfil || usuario.cargo || "assistente_social",
    }),
    [config, usuario]
  );

  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const validTab = TABS.some((item) => item.id === tabParam) ? tabParam : "painel";
  const [tab, setTabState] = useState(validTab);
  const setTab = (next) => {
    setTabState(next);
    setSearchParams({ tab: next }, { replace: true });
  };
  useEffect(() => {
    if (tabParam && TABS.some((item) => item.id === tabParam)) {
      setTabState(tabParam);
    }
  }, [tabParam]);

  const [busca, setBusca] = useState("");
  const [modalType, setModalType] = useState(null);
  const [saving, setSaving] = useState(false);
  const [pacienteRelatorioId, setPacienteRelatorioId] = useState("");
  const [relatorioOpen, setRelatorioOpen] = useState(false);

  const [formEstudo, setFormEstudo] = useState(FORM_ESTUDO);
  const [formAtendimento, setFormAtendimento] = useState(FORM_ATENDIMENTO);
  const [formVisita, setFormVisita] = useState(FORM_VISITA);
  const [formEncaminhamento, setFormEncaminhamento] = useState(FORM_ENCAMINHAMENTO);
  const [formBeneficio, setFormBeneficio] = useState(FORM_BENEFICIO);
  const [formAlta, setFormAlta] = useState(FORM_ALTA);

  const { data: pacientes = [] } = useQuery({
    queryKey: ["ss-pacientes"],
    queryFn: () => db.entities.Paciente.list("nome"),
    refetchInterval: 20000,
  });
  const { data: estudos = [] } = useQuery({
    queryKey: ["ss-estudos"],
    queryFn: () => db.entities.SSEstudoSocial.list("-data"),
  });
  const { data: atendimentos = [] } = useQuery({
    queryKey: ["ss-atendimentos"],
    queryFn: () => db.entities.SSAtendimento.list("-data"),
  });
  const { data: visitas = [] } = useQuery({
    queryKey: ["ss-visitas"],
    queryFn: () => db.entities.SSVisita.list("-data"),
  });
  const { data: encaminhamentos = [] } = useQuery({
    queryKey: ["ss-encaminhamentos"],
    queryFn: () => db.entities.SSEncaminhamento.list("-data"),
  });
  const { data: beneficios = [] } = useQuery({
    queryKey: ["ss-beneficios"],
    queryFn: () => db.entities.SSBeneficio.list("-data_solicitacao"),
  });
  const { data: altas = [] } = useQuery({
    queryKey: ["ss-altas"],
    queryFn: () => db.entities.SSAlta.list("-data_prevista"),
  });

  const pacientesAtivos = useMemo(
    () =>
      (Array.isArray(pacientes) ? pacientes : []).filter(
        (paciente) =>
          !paciente.deleted_at &&
          String(paciente.status || "Ativo").trim() !== "Alta"
      ),
    [pacientes]
  );

  const pacientesFiltrados = useMemo(() => {
    const termo = normalizeSearch(busca);
    if (!termo) return pacientesAtivos;
    return pacientesAtivos.filter((paciente) =>
      [paciente.nome, paciente.prontuario, paciente.alaNome, paciente.leito]
        .some((campo) => normalizeSearch(campo).includes(termo))
    );
  }, [pacientesAtivos, busca]);

  const pacientePorId = (id) =>
    pacientesAtivos.find((paciente) => String(paciente.id) === String(id)) || null;

  const doPaciente = (lista, pacienteId) =>
    (Array.isArray(lista) ? lista : []).filter(
      (item) =>
        !item.deleted_at && String(item.paciente_id) === String(pacienteId)
    );

  const hoje = hojeISO();
  const mesAtual = hoje.slice(0, 7);
  const atendimentosMes = atendimentos.filter(
    (item) => !item.deleted_at && String(item.data || "").slice(0, 7) === mesAtual
  );
  const visitasMes = visitas.filter(
    (item) => !item.deleted_at && String(item.data || "").slice(0, 7) === mesAtual
  );
  const encaminhamentosPendentes = encaminhamentos.filter(
    (item) =>
      !item.deleted_at &&
      ["Pendente", "Em andamento"].includes(String(item.status || ""))
  );
  const beneficiosAtivos = beneficios.filter(
    (item) =>
      !item.deleted_at &&
      ["Avaliação", "Solicitado", "Deferido"].includes(String(item.status || ""))
  );
  const altasEmPreparacao = altas.filter(
    (item) => !item.deleted_at && item.status === "Em preparação"
  );

  const pacienteRelatorio = useMemo(
    () => pacientePorId(pacienteRelatorioId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pacienteRelatorioId, pacientesAtivos]
  );

  const invalidateAll = async () => {
    const keys = [
      "ss-estudos",
      "ss-atendimentos",
      "ss-visitas",
      "ss-encaminhamentos",
      "ss-beneficios",
      "ss-altas",
    ];
    await Promise.all(
      keys.map((key) => queryClient.invalidateQueries({ queryKey: [key] }))
    );
  };

  const abrirModal = (tipo) => {
    const pacienteId = pacienteRelatorioId || pacientesAtivos[0]?.id || "";
    if (tipo === "estudo") {
      setFormEstudo({ ...FORM_ESTUDO, paciente_id: pacienteId });
    } else if (tipo === "atendimento") {
      setFormAtendimento({ ...FORM_ATENDIMENTO, paciente_id: pacienteId });
    } else if (tipo === "visita") {
      setFormVisita({ ...FORM_VISITA, paciente_id: pacienteId });
    } else if (tipo === "encaminhamento") {
      setFormEncaminhamento({ ...FORM_ENCAMINHAMENTO, paciente_id: pacienteId });
    } else if (tipo === "beneficio") {
      setFormBeneficio({ ...FORM_BENEFICIO, paciente_id: pacienteId });
    } else if (tipo === "alta") {
      setFormAlta({ ...FORM_ALTA, paciente_id: pacienteId });
    }
    setModalType(tipo);
  };

  const salvar = async (event) => {
    event.preventDefault();
    const pacienteId =
      formEstudo.paciente_id ||
      formAtendimento.paciente_id ||
      formVisita.paciente_id ||
      formEncaminhamento.paciente_id ||
      formBeneficio.paciente_id ||
      formAlta.paciente_id;
    if (!pacienteId) {
      toast.error("Selecione o paciente.");
      return;
    }
    const paciente = pacientePorId(pacienteId);
    const base = {
      paciente_nome: paciente?.nome || "",
      prontuario: paciente?.prontuario || "",
      profissional: profissional.nome,
      profissional_cress: profissional.cress,
      created_at: new Date().toISOString(),
    };
    setSaving(true);
    try {
      if (modalType === "estudo") {
        if (!formEstudo.parecer.trim()) {
          toast.error("Informe o parecer social.");
          setSaving(false);
          return;
        }
        await db.entities.SSEstudoSocial.create({ ...formEstudo, ...base });
        toast.success("Estudo social registrado.");
      } else if (modalType === "atendimento") {
        if (!formAtendimento.relato.trim()) {
          toast.error("Descreva o relato do atendimento.");
          setSaving(false);
          return;
        }
        await db.entities.SSAtendimento.create({
          ...formAtendimento,
          duracao: Number(formAtendimento.duracao) || 50,
          ...base,
        });
        toast.success("Atendimento registrado.");
      } else if (modalType === "visita") {
        await db.entities.SSVisita.create({ ...formVisita, ...base });
        toast.success("Visita registrada.");
      } else if (modalType === "encaminhamento") {
        if (!formEncaminhamento.motivo.trim()) {
          toast.error("Informe o motivo do encaminhamento.");
          setSaving(false);
          return;
        }
        await db.entities.SSEncaminhamento.create({ ...formEncaminhamento, ...base });
        toast.success("Encaminhamento registrado.");
      } else if (modalType === "beneficio") {
        await db.entities.SSBeneficio.create({ ...formBeneficio, ...base });
        toast.success("Benefício registrado.");
      } else if (modalType === "alta") {
        await db.entities.SSAlta.create({ ...formAlta, ...base });
        toast.success("Plano de alta registrado.");
      }
      await invalidateAll();
      setModalType(null);
    } catch (error) {
      toast.error(`Erro ao salvar: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const atualizarStatus = async (entity, id, data, mensagem) => {
    try {
      await db.entities[entity].update(id, data);
      await invalidateAll();
      toast.success(mensagem);
    } catch (error) {
      toast.error(`Erro ao atualizar: ${error?.message || error}`);
    }
  };

  const excluirRegistro = async (entity, id, mensagem) => {
    if (!window.confirm("Confirmar exclusão deste registro?")) return;
    try {
      await db.entities[entity].delete(id);
      await invalidateAll();
      toast.success(mensagem);
    } catch (error) {
      toast.error(`Erro ao excluir: ${error?.message || error}`);
    }
  };

  const abrirRelatorio = () => {
    if (!pacienteRelatorio) {
      toast.error("Selecione um paciente para gerar o relatório.");
      return;
    }
    setRelatorioOpen(true);
  };

  const salvarConfig = (event) => {
    event.preventDefault();
    try {
      localStorage.setItem("zorion_ss_config", JSON.stringify(config));
      toast.success("Configuração salva neste terminal.");
    } catch {
      toast.error("Não foi possível salvar a configuração.");
    }
  };

  const estudoDoPaciente = (pacienteId) =>
    doPaciente(estudos, pacienteId).sort((a, b) =>
      String(b.data || "").localeCompare(String(a.data || ""))
    )[0] || null;

  const modalComPaciente = [
    "estudo",
    "atendimento",
    "visita",
    "encaminhamento",
    "beneficio",
    "alta",
  ].includes(modalType);

  return (
    <div className="min-h-screen bg-[#f6f8fb] px-4 py-6 dark:bg-slate-950 md:px-8">
      <div className="mx-auto max-w-[1400px] space-y-5">
        <header className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
              <HeartHandshake className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Serviço Social
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {profissional.nome} ·{" "}
                {profissional.cress
                  ? `CRESS ${profissional.cress}`
                  : "CRESS não informado"}
              </p>
            </div>
          </div>
          {tab === "pacientes" && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar paciente"
                className="h-9 w-full pl-8 text-xs sm:w-64"
              />
            </div>
          )}
        </header>

        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900">
          {TABS.map((item) => {
            const Icon = item.icon;
            const ativo = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={
                  ativo
                    ? "flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-[11px] font-bold text-white"
                    : "flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                }
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {tab === "painel" && (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {[
                { label: "Pacientes ativos", value: pacientesAtivos.length, icon: Users },
                { label: "Atendimentos no mês", value: atendimentosMes.length, icon: HeartHandshake },
                { label: "Visitas no mês", value: visitasMes.length, icon: Home },
                { label: "Encaminhamentos abertos", value: encaminhamentosPendentes.length, icon: Send },
                { label: "Benefícios em andamento", value: beneficiosAtivos.length, icon: Wallet },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <Card
                    key={card.label}
                    className="flex items-center justify-between rounded-2xl border-slate-200/80 p-4 dark:border-slate-800"
                  >
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {card.label}
                      </p>
                      <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                        {card.value}
                      </p>
                    </div>
                    <Icon className="h-6 w-6 text-blue-600" />
                  </Card>
                );
              })}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
                <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <HeartHandshake className="h-4 w-4 text-blue-600" />
                  Últimos atendimentos
                </h2>
                <div className="space-y-2">
                  {atendimentos.slice(0, 8).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {item.paciente_nome || pacientePorId(item.paciente_id)?.nome || "Paciente"}
                        </p>
                        <p className="truncate text-[10px] text-slate-500">
                          {fmtDate(item.data)} · {item.tipo} · {item.demanda || "Atendimento"}
                        </p>
                      </div>
                      <Badge variant="outline">{item.status}</Badge>
                    </div>
                  ))}
                  {atendimentos.length === 0 && (
                    <p className="py-6 text-center text-xs text-slate-500">
                      Nenhum atendimento registrado.
                    </p>
                  )}
                </div>
              </Card>

              <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
                <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Send className="h-4 w-4 text-blue-600" />
                  Encaminhamentos pendentes
                </h2>
                <div className="space-y-2">
                  {encaminhamentosPendentes.slice(0, 8).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {item.paciente_nome || pacientePorId(item.paciente_id)?.nome || "Paciente"}
                        </p>
                        <p className="truncate text-[10px] text-slate-500">
                          {item.destino} · {fmtDate(item.data)}
                        </p>
                      </div>
                      <Badge variant="outline">{item.prioridade}</Badge>
                    </div>
                  ))}
                  {encaminhamentosPendentes.length === 0 && (
                    <p className="py-6 text-center text-xs text-slate-500">
                      Nenhum encaminhamento pendente.
                    </p>
                  )}
                </div>
              </Card>
            </div>

            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Altas sociais em preparação
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Acompanhe as famílias e a rede de apoio antes da saída.
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => abrirModal("alta")}
                  className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" /> Nova alta
                </Button>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {altasEmPreparacao.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 p-3"
                  >
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {item.paciente_nome || pacientePorId(item.paciente_id)?.nome || "Paciente"}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      Previsão: {fmtDate(item.data_prevista)}
                    </p>
                    <p className="mt-1 line-clamp-2 text-[11px] text-slate-600 dark:text-slate-400">
                      {item.resumo || "Sem resumo."}
                    </p>
                  </div>
                ))}
                {altasEmPreparacao.length === 0 && (
                  <p className="py-4 text-center text-xs text-slate-500 sm:col-span-2">
                    Nenhuma alta em preparação.
                  </p>
                )}
              </div>
            </Card>
          </div>
        )}

        {tab === "pacientes" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Pacientes em acompanhamento
              </h2>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => abrirModal("atendimento")}
                  className="gap-1.5"
                >
                  <HeartHandshake className="h-4 w-4" /> Atendimento
                </Button>
                <Button
                  size="sm"
                  onClick={() => abrirModal("estudo")}
                  className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" /> Estudo social
                </Button>
              </div>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Paciente</TableHead>
                  <TableHead>Prontuário</TableHead>
                  <TableHead>Ala / Leito</TableHead>
                  <TableHead>Último estudo</TableHead>
                  <TableHead>Risco</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pacientesFiltrados.map((paciente) => {
                  const estudo = estudoDoPaciente(paciente.id);
                  return (
                    <TableRow key={paciente.id}>
                      <TableCell className="text-xs font-semibold">
                        {paciente.nome}
                      </TableCell>
                      <TableCell className="text-xs font-mono">
                        {paciente.prontuario || "—"}
                      </TableCell>
                      <TableCell className="text-xs">
                        {paciente.alaNome || "—"} / {paciente.leito || "—"}
                      </TableCell>
                      <TableCell className="text-xs">
                        {estudo ? fmtDate(estudo.data) : "Sem estudo"}
                      </TableCell>
                      <TableCell className="max-w-[260px] truncate text-xs">
                        {estudo?.riscos || "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setPacienteRelatorioId(paciente.id);
                              setFormEstudo({ ...FORM_ESTUDO, paciente_id: paciente.id });
                              setModalType("estudo");
                            }}
                          >
                            Estudo
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setPacienteRelatorioId(paciente.id);
                              setFormAtendimento({
                                ...FORM_ATENDIMENTO,
                                paciente_id: paciente.id,
                              });
                              setModalType("atendimento");
                            }}
                          >
                            Atender
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {pacientesFiltrados.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-6 text-center text-xs text-slate-500">
                      Nenhum paciente encontrado.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </Card>
        )}

        {tab === "estudo" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Estudo Social
                </h2>
                <p className="text-[11px] text-slate-500">
                  Histórico de vida, composição familiar, moradia, renda, rede e parecer.
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => abrirModal("estudo")}
                className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" /> Novo estudo
              </Button>
            </div>
            <div className="space-y-2">
              {estudos.map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {item.paciente_nome || pacientePorId(item.paciente_id)?.nome || "Paciente"} ·{" "}
                      {fmtDate(item.data)}
                    </p>
                    <div className="flex items-center gap-1">
                      <Badge variant="outline">{item.demanda}</Badge>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 border-rose-200 px-2 text-[10px] text-rose-600"
                        onClick={() =>
                          excluirRegistro("SSEstudoSocial", item.id, "Estudo excluído.")
                        }
                      >
                        Excluir
                      </Button>
                    </div>
                  </div>
                  <div className="mt-2 grid gap-1 text-[11px] text-slate-600 dark:text-slate-400 sm:grid-cols-2">
                    <p><strong>Moradia:</strong> {item.moradia || "—"}</p>
                    <p><strong>Renda:</strong> {item.renda || "—"}</p>
                    <p><strong>Família:</strong> {item.composicao_familiar || "—"}</p>
                    <p><strong>Rede de apoio:</strong> {item.rede_apoio || "—"}</p>
                  </div>
                  <p className="mt-2 line-clamp-3 text-xs text-slate-700 dark:text-slate-300">
                    <strong>Parecer:</strong> {item.parecer || "—"}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {item.profissional || "—"} · CRESS {item.profissional_cress || "—"}
                  </p>
                </div>
              ))}
              {estudos.length === 0 && (
                <p className="py-8 text-center text-xs text-slate-500">
                  Nenhum estudo social registrado.
                </p>
              )}
            </div>
          </Card>
        )}

        {tab === "atendimentos" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Atendimentos sociais
              </h2>
              <Button
                size="sm"
                onClick={() => abrirModal("atendimento")}
                className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" /> Novo atendimento
              </Button>
            </div>
            <div className="space-y-2">
              {atendimentos.map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {item.paciente_nome || pacientePorId(item.paciente_id)?.nome || "Paciente"} ·{" "}
                      {fmtDate(item.data)} · {item.tipo}
                    </p>
                    <div className="flex items-center gap-1">
                      <Badge variant="outline">{item.modalidade}</Badge>
                      <Badge variant="outline">{item.status}</Badge>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 border-rose-200 px-2 text-[10px] text-rose-600"
                        onClick={() =>
                          excluirRegistro("SSAtendimento", item.id, "Atendimento excluído.")
                        }
                      >
                        Excluir
                      </Button>
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                    <strong>Demanda:</strong> {item.demanda || "—"} · <strong>Duração:</strong>{" "}
                    {item.duracao || 0} min
                  </p>
                  <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                    <strong>Relato:</strong> {item.relato || "—"}
                  </p>
                  {item.analise && (
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      <strong>Análise:</strong> {item.analise}
                    </p>
                  )}
                  <p className="mt-1 text-[10px] text-slate-400">
                    {item.profissional || "—"} · CRESS {item.profissional_cress || "—"}
                  </p>
                </div>
              ))}
              {atendimentos.length === 0 && (
                <p className="py-8 text-center text-xs text-slate-500">
                  Nenhum atendimento registrado.
                </p>
              )}
            </div>
          </Card>
        )}

        {tab === "visitas" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Visitas domiciliares e institucionais
              </h2>
              <Button
                size="sm"
                onClick={() => abrirModal("visita")}
                className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" /> Nova visita
              </Button>
            </div>
            <div className="space-y-2">
              {visitas.map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {item.paciente_nome || pacientePorId(item.paciente_id)?.nome || "Paciente"} ·{" "}
                      {fmtDate(item.data)} · {item.tipo}
                    </p>
                    <div className="flex items-center gap-1">
                      <Badge variant="outline">{item.status}</Badge>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 border-rose-200 px-2 text-[10px] text-rose-600"
                        onClick={() => excluirRegistro("SSVisita", item.id, "Visita excluída.")}
                      >
                        Excluir
                      </Button>
                    </div>
                  </div>
                  <div className="mt-2 grid gap-1 text-[11px] text-slate-600 dark:text-slate-400 sm:grid-cols-2">
                    <p><strong>Contexto:</strong> {item.contexto || "—"}</p>
                    <p><strong>Moradia:</strong> {item.condicoes_moradia || "—"}</p>
                    <p><strong>Família:</strong> {item.composicao_familiar || "—"}</p>
                    <p><strong>Renda:</strong> {item.renda || "—"}</p>
                    <p><strong>Riscos:</strong> {item.riscos || "—"}</p>
                    <p><strong>Participantes:</strong> {item.participantes || "—"}</p>
                  </div>
                  {item.orientacoes && (
                    <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                      <strong>Orientações:</strong> {item.orientacoes}
                    </p>
                  )}
                </div>
              ))}
              {visitas.length === 0 && (
                <p className="py-8 text-center text-xs text-slate-500">
                  Nenhuma visita registrada.
                </p>
              )}
            </div>
          </Card>
        )}

        {tab === "encaminhamentos" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Encaminhamentos para a rede
              </h2>
              <Button
                size="sm"
                onClick={() => abrirModal("encaminhamento")}
                className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" /> Novo encaminhamento
              </Button>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Paciente</TableHead>
                  <TableHead>Destino</TableHead>
                  <TableHead>Motivo</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Prioridade</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {encaminhamentos.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-xs font-semibold">
                      {item.paciente_nome || pacientePorId(item.paciente_id)?.nome || "—"}
                    </TableCell>
                    <TableCell className="text-xs">{item.destino}</TableCell>
                    <TableCell className="max-w-[320px] truncate text-xs">
                      {item.motivo}
                    </TableCell>
                    <TableCell className="text-xs">{fmtDate(item.data)}</TableCell>
                    <TableCell><Badge variant="outline">{item.prioridade}</Badge></TableCell>
                    <TableCell><Badge variant="outline">{item.status}</Badge></TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {item.status !== "Concluído" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              atualizarStatus(
                                "SSEncaminhamento",
                                item.id,
                                { status: "Concluído" },
                                "Encaminhamento concluído."
                              )
                            }
                          >
                            <Check className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-rose-200 text-rose-600"
                          onClick={() =>
                            excluirRegistro(
                              "SSEncaminhamento",
                              item.id,
                              "Encaminhamento excluído."
                            )
                          }
                        >
                          Excluir
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {encaminhamentos.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-6 text-center text-xs text-slate-500">
                      Nenhum encaminhamento registrado.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </Card>
        )}

        {tab === "beneficios" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Benefícios e direitos sociais
              </h2>
              <Button
                size="sm"
                onClick={() => abrirModal("beneficio")}
                className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" /> Novo benefício
              </Button>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Paciente</TableHead>
                  <TableHead>Benefício</TableHead>
                  <TableHead>Número</TableHead>
                  <TableHead>Solicitação</TableHead>
                  <TableHead>Concessão</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {beneficios.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-xs font-semibold">
                      {item.paciente_nome || pacientePorId(item.paciente_id)?.nome || "—"}
                    </TableCell>
                    <TableCell className="text-xs">{item.tipo}</TableCell>
                    <TableCell className="text-xs font-mono">{item.numero || "—"}</TableCell>
                    <TableCell className="text-xs">{fmtDate(item.data_solicitacao)}</TableCell>
                    <TableCell className="text-xs">{fmtDate(item.data_concessao)}</TableCell>
                    <TableCell><Badge variant="outline">{item.status}</Badge></TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {item.status !== "Concluído" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              atualizarStatus(
                                "SSBeneficio",
                                item.id,
                                { status: "Concluído" },
                                "Benefício concluído."
                              )
                            }
                          >
                            <Check className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-rose-200 text-rose-600"
                          onClick={() =>
                            excluirRegistro("SSBeneficio", item.id, "Benefício excluído.")
                          }
                        >
                          Excluir
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {beneficios.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-6 text-center text-xs text-slate-500">
                      Nenhum benefício registrado.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </Card>
        )}

        {tab === "relatorios" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Relatório Social
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Selecione o paciente para consolidar estudos, atendimentos, visitas,
              encaminhamentos e benefícios em um relatório A4.
            </p>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="w-full space-y-1.5 sm:w-96">
                <Label className="text-xs font-semibold">Paciente</Label>
                <Select
                  value={pacienteRelatorioId}
                  onValueChange={setPacienteRelatorioId}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Selecione o paciente" />
                  </SelectTrigger>
                  <SelectContent>
                    {pacientesAtivos.map((paciente) => (
                      <SelectItem key={paciente.id} value={String(paciente.id)}>
                        {paciente.nome} · {paciente.prontuario || "sem prontuário"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                onClick={abrirRelatorio}
                className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
              >
                <Printer className="h-4 w-4" /> Gerar relatório A4
              </Button>
            </div>

            {pacienteRelatorio && (
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                {[
                  {
                    label: "Estudos sociais",
                    value: doPaciente(estudos, pacienteRelatorio.id).length,
                  },
                  {
                    label: "Atendimentos",
                    value: doPaciente(atendimentos, pacienteRelatorio.id).length,
                  },
                  {
                    label: "Visitas",
                    value: doPaciente(visitas, pacienteRelatorio.id).length,
                  },
                  {
                    label: "Encaminhamentos",
                    value: doPaciente(encaminhamentos, pacienteRelatorio.id).length,
                  },
                  {
                    label: "Benefícios",
                    value: doPaciente(beneficios, pacienteRelatorio.id).length,
                  },
                  {
                    label: "Altas",
                    value: doPaciente(altas, pacienteRelatorio.id).length,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-slate-200 p-3"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {item.label}
                    </p>
                    <p className="text-xl font-black text-slate-900 dark:text-white">
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {tab === "alta" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Alta e desligamento
              </h2>
              <Button
                size="sm"
                onClick={() => abrirModal("alta")}
                className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" /> Nova alta
              </Button>
            </div>
            <div className="space-y-2">
              {altas.map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {item.paciente_nome || pacientePorId(item.paciente_id)?.nome || "Paciente"} ·{" "}
                      previsão {fmtDate(item.data_prevista)}
                    </p>
                    <div className="flex items-center gap-1">
                      <Badge variant="outline">{item.status}</Badge>
                      {item.status !== "Concluída" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            atualizarStatus(
                              "SSAlta",
                              item.id,
                              { status: "Concluída" },
                              "Alta concluída."
                            )
                          }
                        >
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-rose-200 text-rose-600"
                        onClick={() => excluirRegistro("SSAlta", item.id, "Alta excluída.")}
                      >
                        Excluir
                      </Button>
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                    <strong>Resumo:</strong> {item.resumo || "—"}
                  </p>
                  <div className="mt-1 grid gap-1 text-[11px] text-slate-600 dark:text-slate-400 sm:grid-cols-2">
                    <p><strong>Rede de apoio:</strong> {item.rede_apoio || "—"}</p>
                    <p><strong>Orientações:</strong> {item.orientacoes || "—"}</p>
                  </div>
                </div>
              ))}
              {altas.length === 0 && (
                <p className="py-8 text-center text-xs text-slate-500">
                  Nenhuma alta registrada.
                </p>
              )}
            </div>
          </Card>
        )}

        {tab === "restricoes" && <RestricaoVisitaTab origem="Serviço Social" />}
        {tab === "calendario" && (
          <CalendarioInternacoesTab mode="editor" pacientes={pacientes} />
        )}

        {tab === "configuracao" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-blue-600" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Configuração do Serviço Social
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              O nome e o CRESS vêm do cadastro do funcionário no RH. Se necessário,
              ajuste apenas neste terminal.
            </p>
            <form onSubmit={salvarConfig} className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Nome do profissional</Label>
                <Input
                  value={config.nome}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, nome: e.target.value }))
                  }
                  placeholder={usuario.nome || "Assistente Social"}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">CRESS</Label>
                <Input
                  value={config.cress}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, cress: e.target.value }))
                  }
                  placeholder={usuario.cress || "Número do CRESS"}
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" className="bg-blue-600 text-white hover:bg-blue-700">
                  Salvar configuração
                </Button>
              </div>
            </form>

            <div className="mt-6 rounded-xl border border-slate-200 p-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
              <p className="font-bold text-slate-800 dark:text-slate-100">
                Sobre o módulo
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                <li>Estudo social com histórico familiar, moradia, renda, rede e parecer.</li>
                <li>Atendimentos individuais, familiares, grupos e orientação de direitos.</li>
                <li>Visitas domiciliares e institucionais com registro de riscos.</li>
                <li>Encaminhamentos para CRAS, CREAS, CAPS, INSS, Conselho Tutelar e rede.</li>
                <li>Controle de benefícios, direitos sociais e preparação de alta.</li>
                <li>Relatório social A4 com cabeçalho institucional e assinatura CRESS.</li>
              </ul>
            </div>
          </Card>
        )}

        <Dialog open={Boolean(modalType)} onOpenChange={(open) => !open && setModalType(null)}>
          <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
            <DialogHeader>
              <DialogTitle className="text-base">
                {modalType === "estudo" && "Novo estudo social"}
                {modalType === "atendimento" && "Novo atendimento social"}
                {modalType === "visita" && "Nova visita"}
                {modalType === "encaminhamento" && "Novo encaminhamento"}
                {modalType === "beneficio" && "Novo benefício"}
                {modalType === "alta" && "Nova alta / desligamento"}
              </DialogTitle>
              <DialogDescription className="text-xs">
                O registro será vinculado ao paciente selecionado e ao profissional logado.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={salvar} className="space-y-4">
              {modalComPaciente && (
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Paciente</Label>
                  <Select
                    value={
                      formEstudo.paciente_id ||
                      formAtendimento.paciente_id ||
                      formVisita.paciente_id ||
                      formEncaminhamento.paciente_id ||
                      formBeneficio.paciente_id ||
                      formAlta.paciente_id
                    }
                    onValueChange={(value) => {
                      setFormEstudo((prev) => ({ ...prev, paciente_id: value }));
                      setFormAtendimento((prev) => ({ ...prev, paciente_id: value }));
                      setFormVisita((prev) => ({ ...prev, paciente_id: value }));
                      setFormEncaminhamento((prev) => ({ ...prev, paciente_id: value }));
                      setFormBeneficio((prev) => ({ ...prev, paciente_id: value }));
                      setFormAlta((prev) => ({ ...prev, paciente_id: value }));
                    }}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Selecione o paciente" />
                    </SelectTrigger>
                    <SelectContent>
                      {pacientesAtivos.map((paciente) => (
                        <SelectItem key={paciente.id} value={String(paciente.id)}>
                          {paciente.nome} · {paciente.alaNome || "sem ala"} /{" "}
                          {paciente.leito || "s/leito"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {modalType === "estudo" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Data</Label>
                    <Input
                      type="date"
                      value={formEstudo.data}
                      onChange={(e) =>
                        setFormEstudo((prev) => ({ ...prev, data: e.target.value }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Demanda</Label>
                    <Select
                      value={formEstudo.demanda}
                      onValueChange={(value) =>
                        setFormEstudo((prev) => ({ ...prev, demanda: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DEMANDAS.map((item) => (
                          <SelectItem key={item} value={item}>{item}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {[
                    ["composicao_familiar", "Composição familiar"],
                    ["moradia", "Moradia"],
                    ["renda", "Renda familiar"],
                    ["escolaridade", "Escolaridade"],
                    ["trabalho", "Trabalho / ocupação"],
                    ["saude", "Saúde e cuidados"],
                    ["rede_apoio", "Rede de apoio"],
                    ["vulnerabilidades", "Vulnerabilidades"],
                    ["riscos", "Riscos identificados"],
                    ["analise", "Análise social"],
                    ["parecer", "Parecer social *"],
                  ].map(([campo, label]) => (
                    <div key={campo} className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">{label}</Label>
                      <Textarea
                        value={formEstudo[campo]}
                        onChange={(e) =>
                          setFormEstudo((prev) => ({ ...prev, [campo]: e.target.value }))
                        }
                        rows={2}
                        className="text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}

              {modalType === "atendimento" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Tipo</Label>
                    <Select
                      value={formAtendimento.tipo}
                      onValueChange={(value) =>
                        setFormAtendimento((prev) => ({ ...prev, tipo: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TIPOS_ATENDIMENTO.map((item) => (
                          <SelectItem key={item} value={item}>{item}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Modalidade</Label>
                    <Select
                      value={formAtendimento.modalidade}
                      onValueChange={(value) =>
                        setFormAtendimento((prev) => ({ ...prev, modalidade: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {MODALIDADES.map((item) => (
                          <SelectItem key={item} value={item}>{item}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Demanda</Label>
                    <Select
                      value={formAtendimento.demanda}
                      onValueChange={(value) =>
                        setFormAtendimento((prev) => ({ ...prev, demanda: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DEMANDAS.map((item) => (
                          <SelectItem key={item} value={item}>{item}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Data</Label>
                    <Input
                      type="date"
                      value={formAtendimento.data}
                      onChange={(e) =>
                        setFormAtendimento((prev) => ({ ...prev, data: e.target.value }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Duração (min)</Label>
                    <Input
                      type="number"
                      value={formAtendimento.duracao}
                      onChange={(e) =>
                        setFormAtendimento((prev) => ({ ...prev, duracao: e.target.value }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Status</Label>
                    <Select
                      value={formAtendimento.status}
                      onValueChange={(value) =>
                        setFormAtendimento((prev) => ({ ...prev, status: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Realizado">Realizado</SelectItem>
                        <SelectItem value="Agendado">Agendado</SelectItem>
                        <SelectItem value="Faltou">Faltou</SelectItem>
                        <SelectItem value="Cancelado">Cancelado</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {[
                    ["objetivo", "Objetivo do atendimento"],
                    ["relato", "Relato *"],
                    ["analise", "Análise / avaliação"],
                    ["encaminhamentos", "Encaminhamentos e orientações"],
                  ].map(([campo, label]) => (
                    <div key={campo} className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">{label}</Label>
                      <Textarea
                        value={formAtendimento[campo]}
                        onChange={(e) =>
                          setFormAtendimento((prev) => ({ ...prev, [campo]: e.target.value }))
                        }
                        rows={2}
                        className="text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}

              {modalType === "visita" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Tipo</Label>
                    <Select
                      value={formVisita.tipo}
                      onValueChange={(value) =>
                        setFormVisita((prev) => ({ ...prev, tipo: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Domiciliar">Domiciliar</SelectItem>
                        <SelectItem value="Institucional">Institucional</SelectItem>
                        <SelectItem value="Hospitalar">Hospitalar</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Data</Label>
                    <Input
                      type="date"
                      value={formVisita.data}
                      onChange={(e) =>
                        setFormVisita((prev) => ({ ...prev, data: e.target.value }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Participantes</Label>
                    <Input
                      value={formVisita.participantes}
                      onChange={(e) =>
                        setFormVisita((prev) => ({ ...prev, participantes: e.target.value }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  {[
                    ["contexto", "Contexto da visita"],
                    ["composicao_familiar", "Composição familiar"],
                    ["condicoes_moradia", "Condições de moradia"],
                    ["renda", "Renda familiar"],
                    ["vulnerabilidades", "Vulnerabilidades"],
                    ["riscos", "Riscos"],
                    ["orientacoes", "Orientações realizadas"],
                    ["encaminhamentos", "Encaminhamentos"],
                  ].map(([campo, label]) => (
                    <div key={campo} className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">{label}</Label>
                      <Textarea
                        value={formVisita[campo]}
                        onChange={(e) =>
                          setFormVisita((prev) => ({ ...prev, [campo]: e.target.value }))
                        }
                        rows={2}
                        className="text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}

              {modalType === "encaminhamento" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Destino</Label>
                    <Select
                      value={formEncaminhamento.destino}
                      onValueChange={(value) =>
                        setFormEncaminhamento((prev) => ({ ...prev, destino: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DESTINOS.map((item) => (
                          <SelectItem key={item} value={item}>{item}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Data</Label>
                    <Input
                      type="date"
                      value={formEncaminhamento.data}
                      onChange={(e) =>
                        setFormEncaminhamento((prev) => ({ ...prev, data: e.target.value }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Prioridade</Label>
                    <Select
                      value={formEncaminhamento.prioridade}
                      onValueChange={(value) =>
                        setFormEncaminhamento((prev) => ({ ...prev, prioridade: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PRIORIDADES.map((item) => (
                          <SelectItem key={item} value={item}>{item}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Status</Label>
                    <Select
                      value={formEncaminhamento.status}
                      onValueChange={(value) =>
                        setFormEncaminhamento((prev) => ({ ...prev, status: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_ENCAMINHAMENTO.map((item) => (
                          <SelectItem key={item} value={item}>{item}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Motivo *</Label>
                    <Textarea
                      value={formEncaminhamento.motivo}
                      onChange={(e) =>
                        setFormEncaminhamento((prev) => ({ ...prev, motivo: e.target.value }))
                      }
                      rows={3}
                      className="text-xs"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Retorno / contrarreferência</Label>
                    <Textarea
                      value={formEncaminhamento.retorno}
                      onChange={(e) =>
                        setFormEncaminhamento((prev) => ({ ...prev, retorno: e.target.value }))
                      }
                      rows={2}
                      className="text-xs"
                    />
                  </div>
                </div>
              )}

              {modalType === "beneficio" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Benefício</Label>
                    <Select
                      value={formBeneficio.tipo}
                      onValueChange={(value) =>
                        setFormBeneficio((prev) => ({ ...prev, tipo: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {BENEFICIOS.map((item) => (
                          <SelectItem key={item} value={item}>{item}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Número do processo</Label>
                    <Input
                      value={formBeneficio.numero}
                      onChange={(e) =>
                        setFormBeneficio((prev) => ({ ...prev, numero: e.target.value }))
                      }
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Data da solicitação</Label>
                    <Input
                      type="date"
                      value={formBeneficio.data_solicitacao}
                      onChange={(e) =>
                        setFormBeneficio((prev) => ({
                          ...prev,
                          data_solicitacao: e.target.value,
                        }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Data da concessão</Label>
                    <Input
                      type="date"
                      value={formBeneficio.data_concessao}
                      onChange={(e) =>
                        setFormBeneficio((prev) => ({
                          ...prev,
                          data_concessao: e.target.value,
                        }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Status</Label>
                    <Select
                      value={formBeneficio.status}
                      onValueChange={(value) =>
                        setFormBeneficio((prev) => ({ ...prev, status: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_BENEFICIO.map((item) => (
                          <SelectItem key={item} value={item}>{item}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Observações</Label>
                    <Textarea
                      value={formBeneficio.observacoes}
                      onChange={(e) =>
                        setFormBeneficio((prev) => ({ ...prev, observacoes: e.target.value }))
                      }
                      rows={3}
                      className="text-xs"
                    />
                  </div>
                </div>
              )}

              {modalType === "alta" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Data prevista</Label>
                    <Input
                      type="date"
                      value={formAlta.data_prevista}
                      onChange={(e) =>
                        setFormAlta((prev) => ({ ...prev, data_prevista: e.target.value }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Status</Label>
                    <Select
                      value={formAlta.status}
                      onValueChange={(value) =>
                        setFormAlta((prev) => ({ ...prev, status: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_ALTA.map((item) => (
                          <SelectItem key={item} value={item}>{item}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {[
                    ["resumo", "Resumo do acompanhamento"],
                    ["rede_apoio", "Rede de apoio e contrarreferência"],
                    ["orientacoes", "Orientações à família"],
                  ].map(([campo, label]) => (
                    <div key={campo} className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">{label}</Label>
                      <Textarea
                        value={formAlta[campo]}
                        onChange={(e) =>
                          setFormAlta((prev) => ({ ...prev, [campo]: e.target.value }))
                        }
                        rows={3}
                        className="text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalType(null)}
                  disabled={saving}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                  className="bg-blue-600 text-white hover:bg-blue-700"
                >
                  {saving ? "Salvando..." : "Salvar"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        <Dialog open={relatorioOpen} onOpenChange={setRelatorioOpen}>
          <DialogContent className="flex max-h-[92vh] w-[96vw] max-w-4xl flex-col overflow-hidden rounded-2xl bg-slate-100 p-0">
            <style>{`
              @media print {
                @page { size: A4 portrait; margin: 12mm 14mm; }
                body * { visibility: hidden !important; }
                #ss-relatorio-print, #ss-relatorio-print * { visibility: visible !important; }
                #ss-relatorio-print {
                  position: fixed !important; inset: 0 !important; width: 100% !important;
                  max-width: none !important; margin: 0 !important; padding: 0 !important;
                  background: #ffffff !important; box-shadow: none !important; border: none !important;
                  -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
                }
              }
            `}</style>
            <DialogHeader className="flex shrink-0 flex-row items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3.5">
              <div>
                <DialogTitle className="text-base font-black text-slate-900">
                  Relatório Social (A4)
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Documento pronto para impressão com cabeçalho institucional e assinatura CRESS.
                </DialogDescription>
              </div>
              <div className="flex items-center gap-2 pr-6">
                <Button
                  type="button"
                  onClick={() => window.print()}
                  className="h-9 gap-1.5 rounded-xl bg-blue-600 text-xs font-bold text-white hover:bg-blue-700"
                >
                  <Printer className="h-4 w-4" /> Imprimir (A4)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setRelatorioOpen(false)}
                  className="h-9 rounded-xl text-xs font-bold"
                >
                  Fechar
                </Button>
              </div>
            </DialogHeader>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              {(() => {
                const cfg = getReceitaHeaderConfig();
                const logo = getReceitaLogoSrc(cfg);
                const estudosPac = doPaciente(estudos, pacienteRelatorio?.id);
                const atendimentosPac = doPaciente(atendimentos, pacienteRelatorio?.id);
                const visitasPac = doPaciente(visitas, pacienteRelatorio?.id);
                const encaminhamentosPac = doPaciente(
                  encaminhamentos,
                  pacienteRelatorio?.id
                );
                const beneficiosPac = doPaciente(beneficios, pacienteRelatorio?.id);
                const altasPac = doPaciente(altas, pacienteRelatorio?.id);
                const ultimoEstudo = estudosPac[0] || null;

                return (
                  <div
                    id="ss-relatorio-print"
                    className="mx-auto max-w-[794px] space-y-5 rounded-2xl border border-slate-200 bg-white p-7 text-slate-900 shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-3.5">
                      <div className="flex items-center gap-3.5">
                        <img
                          src={logo}
                          alt="Brasão Oficial"
                          className="h-14 w-auto max-w-[130px] shrink-0 object-contain"
                        />
                        <div className="space-y-0.5">
                          <p className="text-[11px] font-black uppercase text-slate-900">
                            {cfg.governo}
                          </p>
                          <p className="text-[10px] font-bold uppercase text-slate-700">
                            {cfg.secretaria}
                          </p>
                          <p className="text-sm font-black uppercase text-slate-950">
                            {cfg.unidade}
                          </p>
                          {(cfg.cnes || cfg.endereco) && (
                            <p className="text-[9.5px] text-slate-600">
                              {[
                                cfg.cnes ? `CNES: ${cfg.cnes}` : "",
                                cfg.endereco,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0 border-l border-slate-300 pl-3 text-right">
                        <span className="inline-block rounded border-2 border-slate-900 px-2 py-1 text-[9.5px] font-black uppercase">
                          Serviço Social
                        </span>
                        <p className="mt-1.5 text-xs font-mono font-bold">
                          {new Date().toLocaleDateString("pt-BR")}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs sm:grid-cols-4">
                      <div className="col-span-2">
                        <span className="block text-[9.5px] font-bold uppercase text-slate-500">
                          Paciente
                        </span>
                        <strong className="text-sm font-black uppercase">
                          {pacienteRelatorio?.nome || "—"}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[9.5px] font-bold uppercase text-slate-500">
                          Prontuário
                        </span>
                        <strong className="font-mono font-bold">
                          {pacienteRelatorio?.prontuario || "—"}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[9.5px] font-bold uppercase text-slate-500">
                          Ala / Leito
                        </span>
                        <strong className="font-bold">
                          {pacienteRelatorio?.alaNome || "—"} /{" "}
                          {pacienteRelatorio?.leito || "—"}
                        </strong>
                      </div>
                    </div>

                    <div className="space-y-3 text-xs">
                      <div className="space-y-1.5 rounded-lg border border-slate-300 p-3">
                        <h3 className="border-b border-slate-200 pb-1 text-[11px] font-black uppercase">
                          Estudo Social
                        </h3>
                        {ultimoEstudo ? (
                          <div className="space-y-1">
                            <p>
                              <strong>Data:</strong> {fmtDate(ultimoEstudo.data)} ·{" "}
                              <strong>Demanda:</strong> {ultimoEstudo.demanda || "—"}
                            </p>
                            <p><strong>Composição familiar:</strong> {ultimoEstudo.composicao_familiar || "—"}</p>
                            <p><strong>Moradia:</strong> {ultimoEstudo.moradia || "—"}</p>
                            <p><strong>Renda:</strong> {ultimoEstudo.renda || "—"}</p>
                            <p><strong>Rede de apoio:</strong> {ultimoEstudo.rede_apoio || "—"}</p>
                            <p><strong>Vulnerabilidades:</strong> {ultimoEstudo.vulnerabilidades || "—"}</p>
                            <p><strong>Riscos:</strong> {ultimoEstudo.riscos || "—"}</p>
                            <p><strong>Parecer:</strong> {ultimoEstudo.parecer || "—"}</p>
                          </div>
                        ) : (
                          <p className="italic text-slate-500">
                            Nenhum estudo social registrado.
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5 rounded-lg border border-slate-300 p-3">
                        <h3 className="border-b border-slate-200 pb-1 text-[11px] font-black uppercase">
                          Atendimentos ({atendimentosPac.length})
                        </h3>
                        {atendimentosPac.length === 0 ? (
                          <p className="italic text-slate-500">Nenhum atendimento.</p>
                        ) : (
                          <ul className="list-disc space-y-1 pl-4">
                            {atendimentosPac.slice(0, 10).map((item) => (
                              <li key={item.id}>
                                <strong>{fmtDate(item.data)} · {item.tipo}:</strong>{" "}
                                {item.relato || item.objetivo || "—"}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="space-y-1.5 rounded-lg border border-slate-300 p-3">
                        <h3 className="border-b border-slate-200 pb-1 text-[11px] font-black uppercase">
                          Visitas ({visitasPac.length})
                        </h3>
                        {visitasPac.length === 0 ? (
                          <p className="italic text-slate-500">Nenhuma visita.</p>
                        ) : (
                          <ul className="list-disc space-y-1 pl-4">
                            {visitasPac.slice(0, 8).map((item) => (
                              <li key={item.id}>
                                <strong>{fmtDate(item.data)} · {item.tipo}:</strong>{" "}
                                {item.contexto || item.orientacoes || "—"}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="space-y-1.5 rounded-lg border border-slate-300 p-3">
                        <h3 className="border-b border-slate-200 pb-1 text-[11px] font-black uppercase">
                          Encaminhamentos e benefícios
                        </h3>
                        <ul className="list-disc space-y-1 pl-4">
                          {encaminhamentosPac.map((item) => (
                            <li key={item.id}>
                              <strong>{item.destino}:</strong> {item.motivo} —{" "}
                              {item.status}
                            </li>
                          ))}
                          {beneficiosPac.map((item) => (
                            <li key={item.id}>
                              <strong>{item.tipo}:</strong> {item.status}
                              {item.numero ? ` · processo ${item.numero}` : ""}
                            </li>
                          ))}
                          {encaminhamentosPac.length === 0 &&
                            beneficiosPac.length === 0 && (
                              <li className="italic text-slate-500">
                                Nenhum encaminhamento ou benefício.
                              </li>
                            )}
                        </ul>
                      </div>

                      {altasPac.length > 0 && (
                        <div className="space-y-1.5 rounded-lg border border-slate-300 p-3">
                          <h3 className="border-b border-slate-200 pb-1 text-[11px] font-black uppercase">
                            Alta / desligamento
                          </h3>
                          {altasPac.map((item) => (
                            <p key={item.id}>
                              <strong>{fmtDate(item.data_prevista)}:</strong>{" "}
                              {item.resumo || "—"} · {item.status}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col items-center pt-10 text-center">
                      <div className="w-72 border-t-2 border-slate-900 pt-2">
                        <p className="text-xs font-black uppercase text-slate-950">
                          {profissional.nome}
                        </p>
                        <p className="text-[11px] font-mono font-bold text-slate-700">
                          CRESS {profissional.cress || "________________"}
                        </p>
                        <p className="mt-1 text-[9.5px] uppercase text-slate-500">
                          Assinatura e Carimbo — Serviço Social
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
    </div>
  );
}
