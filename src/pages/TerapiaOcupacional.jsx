import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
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
  Building2,
  Calendar,
  Check,
  ClipboardList,
  FileText,
  HeartPulse,
  Package,
  Plus,
  Printer,
  Search,
  Settings,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const TABS = [
  { id: "painel", label: "Painel", icon: Activity },
  { id: "agenda", label: "Agenda", icon: Calendar },
  { id: "pacientes", label: "Pacientes", icon: Users },
  { id: "avaliacoes", label: "Avaliações", icon: ClipboardList },
  { id: "plano", label: "Plano Terapêutico", icon: FileText },
  { id: "atendimentos", label: "Atendimentos", icon: HeartPulse },
  { id: "grupos", label: "Grupos", icon: Users },
  { id: "visitas", label: "Visitas", icon: Building2 },
  { id: "adaptacoes", label: "Adaptações", icon: Package },
  { id: "anexos", label: "Anexos", icon: FileText },
  { id: "alta", label: "Alta", icon: Activity },
  { id: "relatorios", label: "Relatórios", icon: TrendingUp },
  { id: "configuracao", label: "Configuração", icon: Settings },
];

const PRIORIDADES = ["Baixa", "Normal", "Alta", "Urgente"];
const STATUS_META = ["Não iniciada", "Em andamento", "Atingida", "Parcialmente atingida", "Não atingida", "Cancelada"];
const STATUS_ADAPTACAO = ["Avaliada", "Solicitada", "Aprovada", "Em execução", "Entregue", "Cancelada"];
const STATUS_ALTA = ["Em preparação", "Concluída", "Cancelada"];
const TIPOS_ATENDIMENTO = ["Individual", "Família", "Grupo", "Visita domiciliar", "Teleatendimento"];
const ORIGENS = ["Médico", "Enfermagem", "Psicologia", "Serviço Social", "Recepção", "Equipe técnica", "Demanda espontânea"];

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

function hojeInput() {
  return new Date().toISOString().slice(0, 16);
}

const FORM_ENCAMINHAMENTO = {
  paciente_id: "",
  origem: "Médico",
  destino: "Terapia Ocupacional",
  motivo: "",
  prioridade: "Normal",
  status: "Pendente",
  data: hojeISO(),
  retorno: "",
};

const FORM_AVALIACAO = {
  paciente_id: "",
  tipo: "Inicial",
  data: hojeISO(),
  queixa: "",
  historia_ocupacional: "",
  contexto_familiar: "",
  moradia: "",
  renda: "",
  trabalho: "",
  estudo: "",
  lazer: "",
  espiritualidade: "",
  avd: "",
  aivd: "",
  cognicao: "",
  sensorial: "",
  motor: "",
  social: "",
  riscos: "",
  hipoteses: "",
  encaminhamentos: "",
};

const FORM_ESCALA = {
  paciente_id: "",
  instrumento: "COPM",
  versao: "",
  data: hojeISO(),
  escore: "",
  interpretacao: "",
  conduta: "",
};

const FORM_PLANO = {
  paciente_id: "",
  data_inicio: hojeISO(),
  data_fim: "",
  frequencia: "",
  objetivos: "",
  status: "Ativo",
};

const FORM_META = {
  plano_id: "",
  paciente_id: "",
  descricao: "",
  indicador: "",
  linha_base: "",
  meta: "",
  prazo: "",
  progresso: 0,
  status: "Não iniciada",
};

const FORM_AGENDAMENTO = {
  paciente_id: "",
  tipo: "Individual",
  data_hora: hojeInput(),
  duracao: 50,
  status: "Agendado",
  observacoes: "",
};

const FORM_SESSAO = {
  paciente_id: "",
  plano_id: "",
  tipo: "Individual",
  modalidade: "Presencial",
  data: hojeISO(),
  duracao: 50,
  objetivo: "",
  atividade: "",
  resposta: "",
  evolucao: "",
  proximos_passos: "",
  status: "Realizado",
};

const FORM_GRUPO = {
  nome: "",
  tema: "",
  publico: "",
  vagas: 12,
  frequencia: "",
  facilitadores: "",
  status: "Ativo",
};

const FORM_GRUPO_SESSAO = {
  grupo_id: "",
  data: hojeISO(),
  tema: "",
  evolucao: "",
  profissional: "",
};

const FORM_VISITA = {
  paciente_id: "",
  data: hojeISO(),
  contexto: "",
  barreiras: "",
  riscos: "",
  adaptacoes: "",
  orientacoes: "",
  participantes: "",
};

const FORM_ADAPTACAO = {
  paciente_id: "",
  tipo: "",
  ambiente: "",
  descricao: "",
  prioridade: "Normal",
  status: "Avaliada",
  custo: "",
  fornecedor: "",
  previsao: "",
  entrega: "",
  responsavel: "",
};

const FORM_ANEXO = {
  paciente_id: "",
  tipo: "Documento",
  nome: "",
  caminho: "",
  consentimento: false,
};

const FORM_ALTA = {
  paciente_id: "",
  data_prevista: hojeISO(),
  resumo: "",
  metas_alcancadas: "",
  metas_pendentes: "",
  rede: "",
  orientacoes: "",
  plano_crise: "",
  status: "Em preparação",
};

export default function TerapiaOcupacional() {
  const queryClient = useQueryClient();
  const usuario = useMemo(() => getActiveUser() || {}, []);
  const profissional = {
    nome: usuario.nome || "Terapeuta Ocupacional",
    crefito: usuario.crefito || "",
    perfil: usuario.perfil || usuario.cargo || "terapeuta_ocupacional",
  };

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
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [modalType, setModalType] = useState(null);
  const [saving, setSaving] = useState(false);

  const [formEncaminhamento, setFormEncaminhamento] = useState(FORM_ENCAMINHAMENTO);
  const [formAvaliacao, setFormAvaliacao] = useState(FORM_AVALIACAO);
  const [formEscala, setFormEscala] = useState(FORM_ESCALA);
  const [formPlano, setFormPlano] = useState(FORM_PLANO);
  const [formMeta, setFormMeta] = useState(FORM_META);
  const [formAgendamento, setFormAgendamento] = useState(FORM_AGENDAMENTO);
  const [formSessao, setFormSessao] = useState(FORM_SESSAO);
  const [formGrupo, setFormGrupo] = useState(FORM_GRUPO);
  const [formGrupoSessao, setFormGrupoSessao] = useState(FORM_GRUPO_SESSAO);
  const [presencaIds, setPresencaIds] = useState([]);
  const [formVisita, setFormVisita] = useState(FORM_VISITA);
  const [formAdaptacao, setFormAdaptacao] = useState(FORM_ADAPTACAO);
  const [formAnexo, setFormAnexo] = useState(FORM_ANEXO);
  const [formAlta, setFormAlta] = useState(FORM_ALTA);

  const { data: pacientes = [] } = useQuery({
    queryKey: ["to-pacientes"],
    queryFn: () => db.entities.Paciente.list("nome"),
    refetchInterval: 20000,
  });
  const { data: encaminhamentos = [] } = useQuery({
    queryKey: ["to-encaminhamentos"],
    queryFn: () => db.entities.TOEncaminhamento.list("-data"),
  });
  const { data: avaliacoes = [] } = useQuery({
    queryKey: ["to-avaliacoes"],
    queryFn: () => db.entities.TOAvaliacao.list("-data"),
  });
  const { data: resultados = [] } = useQuery({
    queryKey: ["to-escala-resultados"],
    queryFn: () => db.entities.TOEscalaResultado.list("-data"),
  });
  const { data: planos = [] } = useQuery({
    queryKey: ["to-planos"],
    queryFn: () => db.entities.TOPlanoTerapeutico.list("-data_inicio"),
  });
  const { data: metas = [] } = useQuery({
    queryKey: ["to-metas"],
    queryFn: () => db.entities.TOMeta.list("prazo"),
  });
  const { data: agendamentos = [] } = useQuery({
    queryKey: ["to-agendamentos"],
    queryFn: () => db.entities.TOAgendamento.list("data_hora"),
    refetchInterval: 15000,
  });
  const { data: sessoes = [] } = useQuery({
    queryKey: ["to-sessoes"],
    queryFn: () => db.entities.TOSessao.list("-data"),
  });
  const { data: grupos = [] } = useQuery({
    queryKey: ["to-grupos"],
    queryFn: () => db.entities.TOGrupo.list("nome"),
  });
  const { data: grupoSessoes = [] } = useQuery({
    queryKey: ["to-grupo-sessoes"],
    queryFn: () => db.entities.TOGrupoSessao.list("-data"),
  });
  const { data: presencas = [] } = useQuery({
    queryKey: ["to-presencas"],
    queryFn: () => db.entities.TOPrescencaGrupo.list("-created_at"),
  });
  const { data: visitas = [] } = useQuery({
    queryKey: ["to-visitas"],
    queryFn: () => db.entities.TOVisitaDomiciliar.list("-data"),
  });
  const { data: adaptacoes = [] } = useQuery({
    queryKey: ["to-adaptacoes"],
    queryFn: () => db.entities.TOAdaptacao.list("-created_at"),
  });
  const { data: anexos = [] } = useQuery({
    queryKey: ["to-anexos"],
    queryFn: () => db.entities.TOAnexo.list("-created_at"),
  });
  const { data: altas = [] } = useQuery({
    queryKey: ["to-altas"],
    queryFn: () => db.entities.TOPlanoAlta.list("-data_prevista"),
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

  const pacienteSelecionado = useMemo(
    () =>
      pacientesAtivos.find(
        (paciente) => String(paciente.id) === String(selectedPatientId)
      ) ||
      pacientesAtivos[0] ||
      null,
    [pacientesAtivos, selectedPatientId]
  );

  const pacientesFiltrados = useMemo(() => {
    const termo = normalizeSearch(busca);
    if (!termo) return pacientesAtivos;
    return pacientesAtivos.filter((paciente) =>
      [paciente.nome, paciente.prontuario, paciente.alaNome, paciente.leito]
        .some((campo) => normalizeSearch(campo).includes(termo))
    );
  }, [pacientesAtivos, busca]);

  const doPaciente = (lista, pacienteId = pacienteSelecionado?.id) =>
    (Array.isArray(lista) ? lista : []).filter(
      (item) =>
        !item.deleted_at &&
        String(item.paciente_id) === String(pacienteId)
    );

  const avaliacoesPaciente = useMemo(
    () => doPaciente(avaliacoes),
    [avaliacoes, pacienteSelecionado]
  );
  const resultadosPaciente = useMemo(
    () => doPaciente(resultados),
    [resultados, pacienteSelecionado]
  );
  const planosPaciente = useMemo(
    () => doPaciente(planos),
    [planos, pacienteSelecionado]
  );
  const metasPaciente = useMemo(
    () => doPaciente(metas),
    [metas, pacienteSelecionado]
  );
  const sessoesPaciente = useMemo(
    () => doPaciente(sessoes),
    [sessoes, pacienteSelecionado]
  );
  const visitasPaciente = useMemo(
    () => doPaciente(visitas),
    [visitas, pacienteSelecionado]
  );
  const adaptacoesPaciente = useMemo(
    () => doPaciente(adaptacoes),
    [adaptacoes, pacienteSelecionado]
  );
  const altasPaciente = useMemo(
    () => doPaciente(altas),
    [altas, pacienteSelecionado]
  );
  const anexosPaciente = useMemo(
    () => doPaciente(anexos),
    [anexos, pacienteSelecionado]
  );

  const metasAbertas = metas.filter(
    (meta) =>
      !meta.deleted_at &&
      ["Não iniciada", "Em andamento", "Parcialmente atingida"].includes(
        meta.status
      )
  );

  const agendaHoje = agendamentos.filter(
    (item) =>
      !item.deleted_at &&
      String(item.data_hora || "").slice(0, 10) === hojeISO() &&
      item.status === "Agendado"
  );

  const invalidateAll = async () => {
    const keys = [
      "to-encaminhamentos",
      "to-avaliacoes",
      "to-escala-resultados",
      "to-planos",
      "to-metas",
      "to-agendamentos",
      "to-sessoes",
      "to-grupos",
      "to-grupo-sessoes",
      "to-presencas",
      "to-visitas",
      "to-adaptacoes",
      "to-anexos",
      "to-altas",
    ];
    await Promise.all(
      keys.map((key) => queryClient.invalidateQueries({ queryKey: [key] }))
    );
  };

  const salvar = async (event) => {
    event.preventDefault();
    if (
      !["grupo", "grupo_sessao"].includes(modalType) &&
      !pacienteSelecionado
    ) {
      toast.error("Selecione um paciente no cabeçalho.");
      return;
    }
    if (modalType === "meta" && !formMeta.plano_id) {
      toast.error("Selecione o plano terapêutico.");
      return;
    }
    if (modalType === "grupo" && !formGrupo.nome.trim()) {
      toast.error("Informe o nome do grupo.");
      return;
    }
    if (modalType === "anexo" && !formAnexo.nome.trim()) {
      toast.error("Informe o nome do anexo.");
      return;
    }
    if (modalType === "grupo_sessao" && !formGrupoSessao.grupo_id) {
      toast.error("Selecione o grupo.");
      return;
    }
    setSaving(true);
    try {
      if (modalType === "encaminhamento") {
        await db.entities.TOEncaminhamento.create({
          ...formEncaminhamento,
          paciente_nome: pacienteSelecionado?.nome || "",
          prontuario: pacienteSelecionado?.prontuario || "",
          ala_nome: pacienteSelecionado?.alaNome || "",
          leito: pacienteSelecionado?.leito || "",
          profissional: profissional.nome,
          created_at: new Date().toISOString(),
        });
        toast.success("Encaminhamento registrado.");
      } else if (modalType === "avaliacao") {
        await db.entities.TOAvaliacao.create({
          ...formAvaliacao,
          profissional_id: usuario.id,
          profissional_nome: profissional.nome,
          profissional_crefito: profissional.crefito,
          created_at: new Date().toISOString(),
        });
        toast.success("Avaliação registrada.");
      } else if (modalType === "escala") {
        await db.entities.TOEscalaResultado.create({
          ...formEscala,
          profissional: profissional.nome,
          created_at: new Date().toISOString(),
        });
        toast.success("Resultado de escala registrado.");
      } else if (modalType === "plano") {
        await db.entities.TOPlanoTerapeutico.create({
          ...formPlano,
          profissional: profissional.nome,
          created_at: new Date().toISOString(),
        });
        toast.success("Plano terapêutico criado.");
      } else if (modalType === "meta") {
        await db.entities.TOMeta.create({
          ...formMeta,
          progresso: Number(formMeta.progresso) || 0,
          created_at: new Date().toISOString(),
        });
        toast.success("Meta criada.");
      } else if (modalType === "agendamento") {
        await db.entities.TOAgendamento.create({
          ...formAgendamento,
          duracao: Number(formAgendamento.duracao) || 50,
          profissional: profissional.nome,
          created_at: new Date().toISOString(),
        });
        toast.success("Agendamento criado.");
      } else if (modalType === "sessao") {
        await db.entities.TOSessao.create({
          ...formSessao,
          duracao: Number(formSessao.duracao) || 50,
          profissional: profissional.nome,
          created_at: new Date().toISOString(),
        });
        toast.success("Atendimento registrado.");
      } else if (modalType === "grupo") {
        await db.entities.TOGrupo.create({
          ...formGrupo,
          vagas: Number(formGrupo.vagas) || null,
          created_at: new Date().toISOString(),
        });
        toast.success("Grupo criado.");
      } else if (modalType === "grupo_sessao") {
        const sessao = await db.entities.TOGrupoSessao.create({
          ...formGrupoSessao,
          profissional: profissional.nome,
          created_at: new Date().toISOString(),
        });
        for (const pacienteId of presencaIds) {
          const paciente = pacientesAtivos.find(
            (item) => String(item.id) === String(pacienteId)
          );
          await db.entities.TOPrescencaGrupo.create({
            grupo_sessao_id: sessao.id,
            paciente_id: pacienteId,
            paciente_nome: paciente?.nome || "",
            presente: true,
            created_at: new Date().toISOString(),
          });
        }
        toast.success("Sessão de grupo registrada.");
      } else if (modalType === "visita") {
        await db.entities.TOVisitaDomiciliar.create({
          ...formVisita,
          profissional: profissional.nome,
          created_at: new Date().toISOString(),
        });
        toast.success("Visita domiciliar registrada.");
      } else if (modalType === "adaptacao") {
        await db.entities.TOAdaptacao.create({
          ...formAdaptacao,
          custo: formAdaptacao.custo ? Number(formAdaptacao.custo) : null,
          created_at: new Date().toISOString(),
        });
        toast.success("Adaptação registrada.");
      } else if (modalType === "anexo") {
        await db.entities.TOAnexo.create({
          ...formAnexo,
          consentimento: Boolean(formAnexo.consentimento),
          profissional: profissional.nome,
          created_at: new Date().toISOString(),
        });
        toast.success("Anexo registrado.");
      } else if (modalType === "alta") {
        await db.entities.TOPlanoAlta.create({
          ...formAlta,
          paciente_id: formAlta.paciente_id || pacienteSelecionado?.id || "",
          created_at: new Date().toISOString(),
        });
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

  const abrirModal = (tipo) => {
    const pacienteId = pacienteSelecionado?.id || "";
    if (tipo === "encaminhamento") {
      setFormEncaminhamento({ ...FORM_ENCAMINHAMENTO, paciente_id: pacienteId });
    } else if (tipo === "avaliacao") {
      setFormAvaliacao({ ...FORM_AVALIACAO, paciente_id: pacienteId });
    } else if (tipo === "escala") {
      setFormEscala({ ...FORM_ESCALA, paciente_id: pacienteId });
    } else if (tipo === "plano") {
      setFormPlano({ ...FORM_PLANO, paciente_id: pacienteId });
    } else if (tipo === "meta") {
      setFormMeta({
        ...FORM_META,
        paciente_id: pacienteId,
        plano_id: planosPaciente[0]?.id || "",
      });
    } else if (tipo === "agendamento") {
      setFormAgendamento({ ...FORM_AGENDAMENTO, paciente_id: pacienteId });
    } else if (tipo === "sessao") {
      setFormSessao({
        ...FORM_SESSAO,
        paciente_id: pacienteId,
        plano_id: planosPaciente[0]?.id || "",
      });
    } else if (tipo === "grupo") {
      setFormGrupo(FORM_GRUPO);
    } else if (tipo === "grupo_sessao") {
      setFormGrupoSessao({
        ...FORM_GRUPO_SESSAO,
        grupo_id: grupos[0]?.id || "",
      });
      setPresencaIds([]);
    } else if (tipo === "visita") {
      setFormVisita({ ...FORM_VISITA, paciente_id: pacienteId });
    } else if (tipo === "adaptacao") {
      setFormAdaptacao({ ...FORM_ADAPTACAO, paciente_id: pacienteId });
    } else if (tipo === "anexo") {
      setFormAnexo({ ...FORM_ANEXO, paciente_id: pacienteId });
    } else if (tipo === "alta") {
      setFormAlta({ ...FORM_ALTA, paciente_id: pacienteId });
    }
    setModalType(tipo);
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

  const togglePresenca = (id) => {
    setPresencaIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const [resumoPrintOpen, setResumoPrintOpen] = useState(false);
  const [modalPacSearch, setModalPacSearch] = useState("");
  const [trocandoPacModal, setTrocandoPacModal] = useState(false);

  const pacientesFiltradosModal = useMemo(() => {
    const q = normalizeSearch(modalPacSearch);
    if (!q) return pacientesAtivos.slice(0, 40);
    return pacientesAtivos
      .filter((p) =>
        [p.nome, p.prontuario, p.alaNome, p.leito].some((campo) =>
          normalizeSearch(campo).includes(q)
        )
      )
      .slice(0, 40);
  }, [pacientesAtivos, modalPacSearch]);

  const selecionarPacienteNoModal = (pacId) => {
    setSelectedPatientId(pacId);
    setFormEncaminhamento((p) => ({ ...p, paciente_id: pacId }));
    setFormAvaliacao((p) => ({ ...p, paciente_id: pacId }));
    setFormEscala((p) => ({ ...p, paciente_id: pacId }));
    setFormPlano((p) => ({ ...p, paciente_id: pacId }));
    setFormMeta((p) => ({ ...p, paciente_id: pacId }));
    setFormAgendamento((p) => ({ ...p, paciente_id: pacId }));
    setFormSessao((p) => ({ ...p, paciente_id: pacId }));
    setFormVisita((p) => ({ ...p, paciente_id: pacId }));
    setFormAdaptacao((p) => ({ ...p, paciente_id: pacId }));
    setFormAnexo((p) => ({ ...p, paciente_id: pacId }));
    setFormAlta((p) => ({ ...p, paciente_id: pacId }));
    setModalPacSearch("");
    setTrocandoPacModal(false);
  };

  const imprimirResumo = () => {
    if (!pacienteSelecionado) {
      toast.error("Selecione um paciente.");
      return;
    }
    setResumoPrintOpen(true);
  };

  const modalPaciente = ["encaminhamento", "avaliacao", "escala", "plano", "meta", "agendamento", "sessao", "visita", "adaptacao", "anexo", "alta"].includes(modalType);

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

  return (
    <div className="min-h-screen bg-[#f6f8fb] px-4 py-6 dark:bg-slate-950 md:px-8">
      <div className="mx-auto max-w-[1400px] space-y-5">
        <header className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
              <HeartPulse className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Terapia Ocupacional
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {profissional.nome} ·{" "}
                {profissional.crefito
                  ? `CREFITO ${profissional.crefito}`
                  : "CREFITO não informado"}
              </p>
            </div>
          </div>
          {!["painel", "pacientes", "grupos", "relatorios", "configuracao"].includes(tab) && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={imprimirResumo}
                className="gap-1.5"
              >
                <Printer className="h-4 w-4" /> Imprimir resumo
              </Button>
              <Select
                value={pacienteSelecionado ? String(pacienteSelecionado.id) : ""}
                onValueChange={setSelectedPatientId}
              >
                <SelectTrigger className="h-9 w-[280px] text-xs">
                  <SelectValue placeholder="Selecionar paciente" />
                </SelectTrigger>
                <SelectContent>
                  {pacientesAtivos.map((paciente) => (
                    <SelectItem key={paciente.id} value={String(paciente.id)}>
                      {paciente.nome} · {paciente.alaNome || "Sem ala"} /{" "}
                      {paciente.leito || "S/L"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </header>

        {tab === "painel" && (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {[
                { label: "Pacientes ativos", value: pacientesAtivos.length, icon: Users },
                { label: "Agenda hoje", value: agendaHoje.length, icon: Calendar },
                { label: "Metas abertas", value: metasAbertas.length, icon: Target },
                { label: "Atendimentos", value: sessoes.length, icon: HeartPulse },
                { label: "Altas previstas", value: altasPaciente.length, icon: Activity },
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
                  <Calendar className="h-4 w-4 text-blue-600" />
                  Agenda de hoje
                </h2>
                <div className="space-y-2">
                  {agendaHoje.slice(0, 8).map((item) => {
                    const paciente = pacientesAtivos.find(
                      (p) => String(p.id) === String(item.paciente_id)
                    );
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2"
                      >
                        <div>
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                            {paciente?.nome || "Paciente"} · {item.tipo}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {fmtDateTime(item.data_hora)} · {item.duracao} min
                          </p>
                        </div>
                        <Badge variant="outline">{item.status}</Badge>
                      </div>
                    );
                  })}
                  {agendaHoje.length === 0 && (
                    <p className="py-6 text-center text-xs text-slate-500">
                      Nenhum atendimento agendado para hoje.
                    </p>
                  )}
                </div>
              </Card>

              <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
                <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Target className="h-4 w-4 text-blue-600" />
                  Metas em aberto
                </h2>
                <div className="space-y-2">
                  {metasAbertas.slice(0, 8).map((meta) => {
                    const paciente = pacientesAtivos.find(
                      (p) => String(p.id) === String(meta.paciente_id)
                    );
                    return (
                      <div
                        key={meta.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                            {paciente?.nome || "Paciente"}
                          </p>
                          <p className="truncate text-[10px] text-slate-500">
                            {meta.descricao}
                          </p>
                        </div>
                        <Badge variant="outline">{meta.progresso || 0}%</Badge>
                      </div>
                    );
                  })}
                  {metasAbertas.length === 0 && (
                    <p className="py-6 text-center text-xs text-slate-500">
                      Nenhuma meta em aberto.
                    </p>
                  )}
                </div>
              </Card>
            </div>
          </div>
        )}

        {tab === "agenda" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Agenda
              </h2>
              <Button size="sm" onClick={() => abrirModal("agendamento")} className="gap-1.5 bg-blue-600 text-white">
                <Plus className="h-4 w-4" /> Novo agendamento
              </Button>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Paciente</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Data/hora</TableHead>
                  <TableHead>Duração</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {agendamentos.filter((i) => !i.deleted_at).map((item) => {
                  const paciente = pacientesAtivos.find(
                    (p) => String(p.id) === String(item.paciente_id)
                  );
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="text-xs font-semibold">{paciente?.nome || "—"}</TableCell>
                      <TableCell className="text-xs">{item.tipo}</TableCell>
                      <TableCell className="text-xs">{fmtDateTime(item.data_hora)}</TableCell>
                      <TableCell className="text-xs">{item.duracao} min</TableCell>
                      <TableCell><Badge variant="outline">{item.status}</Badge></TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="outline" onClick={() => atualizarStatus("TOAgendamento", item.id, { status: "Realizado" }, "Agendamento concluído.")}>
                            <Check className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="sm" variant="outline" className="border-rose-200 text-rose-600" onClick={() => atualizarStatus("TOAgendamento", item.id, { status: "Faltou" }, "Falta registrada.")}>
                            Faltou
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {agendamentos.length === 0 && (
                  <TableRow><TableCell colSpan={6} className="py-6 text-center text-xs text-slate-500">Nenhum agendamento.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </Card>
        )}

        {tab === "pacientes" && (
          <div className="space-y-4">
            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Pacientes</h2>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar paciente" className="h-9 w-full pl-8 text-xs sm:w-64" />
                </div>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Paciente</TableHead>
                    <TableHead>Prontuário</TableHead>
                    <TableHead>Ala/Leito</TableHead>
                    <TableHead>Encaminhamento</TableHead>
                    <TableHead className="text-right">Ação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pacientesFiltrados.map((paciente) => {
                    const encaminhamento = encaminhamentos.find(
                      (e) => String(e.paciente_id) === String(paciente.id) && e.status !== "Concluído"
                    );
                    return (
                      <TableRow key={paciente.id}>
                        <TableCell className="text-xs font-semibold">{paciente.nome}</TableCell>
                        <TableCell className="text-xs font-mono">{paciente.prontuario || "—"}</TableCell>
                        <TableCell className="text-xs">{paciente.alaNome || "—"} / {paciente.leito || "—"}</TableCell>
                        <TableCell className="text-xs">{encaminhamento ? encaminhamento.status : "Sem encaminhamento"}</TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" variant="outline" onClick={() => { setSelectedPatientId(paciente.id); abrirModal("encaminhamento"); }}>
                            Encaminhar
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-white">Encaminhamentos</h2>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Paciente</TableHead>
                    <TableHead>Origem</TableHead>
                    <TableHead>Motivo</TableHead>
                    <TableHead>Prioridade</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {encaminhamentos.filter((e) => !e.deleted_at).map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="text-xs">{e.paciente_nome || "—"}</TableCell>
                      <TableCell className="text-xs">{e.origem}</TableCell>
                      <TableCell className="max-w-[420px] truncate text-xs">{e.motivo}</TableCell>
                      <TableCell><Badge variant="outline">{e.prioridade}</Badge></TableCell>
                      <TableCell><Badge variant="outline">{e.status}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          </div>
        )}

        {tab === "avaliacoes" && (
          <div className="space-y-4">
            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Avaliações</h2>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => abrirModal("escala")} className="gap-1.5">
                    <Target className="h-4 w-4" /> Escala
                  </Button>
                  <Button size="sm" onClick={() => abrirModal("avaliacao")} className="gap-1.5 bg-blue-600 text-white">
                    <Plus className="h-4 w-4" /> Nova avaliação
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                {avaliacoesPaciente.map((avaliacao) => (
                  <div key={avaliacao.id} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold">{avaliacao.tipo} · {fmtDate(avaliacao.data)}</p>
                      <Badge variant="outline">{avaliacao.status}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">Queixa: {avaliacao.queixa || "—"}</p>
                    <p className="text-xs text-slate-500">Hipóteses: {avaliacao.hipoteses || "—"}</p>
                    <p className="text-[10px] text-slate-400">{avaliacao.profissional_nome} · CREFITO {avaliacao.profissional_crefito || "—"}</p>
                  </div>
                ))}
                {avaliacoesPaciente.length === 0 && <p className="py-6 text-center text-xs text-slate-500">Nenhuma avaliação.</p>}
              </div>
            </Card>

            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-white">Escalas</h2>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Instrumento</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead>Escore</TableHead>
                    <TableHead>Interpretação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {resultadosPaciente.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="text-xs">{r.instrumento}</TableCell>
                      <TableCell className="text-xs">{fmtDate(r.data)}</TableCell>
                      <TableCell className="text-xs">{r.escore || "—"}</TableCell>
                      <TableCell className="max-w-[520px] truncate text-xs">{r.interpretacao || "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          </div>
        )}

        {tab === "plano" && (
          <div className="space-y-4">
            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Planos terapêuticos</h2>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => abrirModal("meta")} className="gap-1.5">
                    <Target className="h-4 w-4" /> Nova meta
                  </Button>
                  <Button size="sm" onClick={() => abrirModal("plano")} className="gap-1.5 bg-blue-600 text-white">
                    <Plus className="h-4 w-4" /> Novo plano
                  </Button>
                </div>
              </div>
              {planosPaciente.map((plano) => (
                <div key={plano.id} className="mb-2 rounded-xl border border-slate-200 p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">{fmtDate(plano.data_inicio)} a {fmtDate(plano.data_fim)}</p>
                    <Badge variant="outline">{plano.status}</Badge>
                  </div>
                  <p className="text-xs text-slate-600">{plano.objetivos || "Sem objetivos."}</p>
                  <p className="text-[10px] text-slate-400">{plano.frequencia || "Frequência não definida"} · {plano.profissional}</p>
                </div>
              ))}
              {planosPaciente.length === 0 && <p className="py-6 text-center text-xs text-slate-500">Nenhum plano.</p>}
            </Card>

            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-white">Metas</h2>
              <div className="space-y-2">
                {metasPaciente.map((meta) => (
                  <div key={meta.id} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold">{meta.descricao}</p>
                      <Badge variant="outline">{meta.status}</Badge>
                    </div>
                    <p className="text-xs text-slate-500">
                      Linha de base: {meta.linha_base || "—"} · Meta: {meta.meta || "—"} · Prazo: {fmtDate(meta.prazo)}
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={Number(meta.progresso) || 0}
                        onChange={(e) =>
                          atualizarStatus(
                            "TOMeta",
                            meta.id,
                            { progresso: Number(e.target.value) },
                            "Progresso atualizado."
                          )
                        }
                        className="w-full accent-blue-600"
                      />
                      <span className="text-xs font-bold">{meta.progresso || 0}%</span>
                    </div>
                  </div>
                ))}
                {metasPaciente.length === 0 && <p className="py-6 text-center text-xs text-slate-500">Nenhuma meta.</p>}
              </div>
            </Card>
          </div>
        )}

        {tab === "atendimentos" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Atendimentos</h2>
              <Button size="sm" onClick={() => abrirModal("sessao")} className="gap-1.5 bg-blue-600 text-white">
                <Plus className="h-4 w-4" /> Novo atendimento
              </Button>
            </div>
            <div className="space-y-2">
              {sessoesPaciente.map((sessao) => (
                <div key={sessao.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{sessao.tipo} · {fmtDate(sessao.data)} · {sessao.duracao} min</p>
                    <Badge variant="outline">{sessao.status}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-600"><strong>Objetivo:</strong> {sessao.objetivo || "—"}</p>
                  <p className="text-xs text-slate-600"><strong>Atividade:</strong> {sessao.atividade || "—"}</p>
                  <p className="text-xs text-slate-700"><strong>Evolução:</strong> {sessao.evolucao || "—"}</p>
                  <p className="text-[10px] text-slate-400">{sessao.profissional}</p>
                </div>
              ))}
              {sessoesPaciente.length === 0 && <p className="py-6 text-center text-xs text-slate-500">Nenhum atendimento.</p>}
            </div>
          </Card>
        )}

        {tab === "grupos" && (
          <div className="space-y-4">
            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Grupos</h2>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => abrirModal("grupo_sessao")} className="gap-1.5">
                    <Calendar className="h-4 w-4" /> Nova sessão
                  </Button>
                  <Button size="sm" onClick={() => abrirModal("grupo")} className="gap-1.5 bg-blue-600 text-white">
                    <Plus className="h-4 w-4" /> Novo grupo
                  </Button>
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {grupos.filter((g) => !g.deleted_at).map((grupo) => {
                  const sessoesGrupo = grupoSessoes.filter(
                    (s) => String(s.grupo_id) === String(grupo.id) && !s.deleted_at
                  );
                  return (
                    <div key={grupo.id} className="rounded-xl border border-slate-200 p-3">
                      <p className="text-sm font-semibold">{grupo.nome}</p>
                      <p className="text-xs text-slate-500">{grupo.tema || "Sem tema"} · {grupo.frequencia || "—"}</p>
                      <p className="text-[10px] text-slate-400">{grupo.facilitadores || "—"} · {sessoesGrupo.length} sessão(ões)</p>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-white">Sessões de grupo</h2>
              <div className="space-y-2">
                {grupoSessoes.filter((s) => !s.deleted_at).map((sessao) => {
                  const grupo = grupos.find((g) => String(g.id) === String(sessao.grupo_id));
                  const presentes = presencas.filter(
                    (p) => String(p.grupo_sessao_id) === String(sessao.id)
                  );
                  return (
                    <div key={sessao.id} className="rounded-xl border border-slate-200 p-3">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold">{grupo?.nome || "Grupo"} · {fmtDate(sessao.data)}</p>
                        <Badge variant="outline">{presentes.length} presente(s)</Badge>
                      </div>
                      <p className="text-xs text-slate-600">{sessao.tema || "—"}</p>
                      <p className="text-[10px] text-slate-400">{sessao.profissional}</p>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
        )}

        {tab === "visitas" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Visitas domiciliares</h2>
              <Button size="sm" onClick={() => abrirModal("visita")} className="gap-1.5 bg-blue-600 text-white">
                <Plus className="h-4 w-4" /> Nova visita
              </Button>
            </div>
            <div className="space-y-2">
              {visitasPaciente.map((visita) => (
                <div key={visita.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">{fmtDate(visita.data)}</p>
                    <p className="text-[10px] text-slate-400">{visita.profissional}</p>
                  </div>
                  <p className="text-xs text-slate-600"><strong>Contexto:</strong> {visita.contexto || "—"}</p>
                  <p className="text-xs text-slate-600"><strong>Barreiras:</strong> {visita.barreiras || "—"}</p>
                  <p className="text-xs text-slate-600"><strong>Adaptações:</strong> {visita.adaptacoes || "—"}</p>
                </div>
              ))}
              {visitasPaciente.length === 0 && <p className="py-6 text-center text-xs text-slate-500">Nenhuma visita.</p>}
            </div>
          </Card>
        )}

        {tab === "adaptacoes" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Adaptações e tecnologia assistiva</h2>
              <Button size="sm" onClick={() => abrirModal("adaptacao")} className="gap-1.5 bg-blue-600 text-white">
                <Plus className="h-4 w-4" /> Nova adaptação
              </Button>
            </div>
            <div className="space-y-2">
              {adaptacoesPaciente.map((item) => (
                <div key={item.id} className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold">{item.tipo || "Adaptação"} · {item.ambiente || "—"}</p>
                    <p className="text-xs text-slate-600">{item.descricao}</p>
                    <p className="text-[10px] text-slate-400">Prioridade {item.prioridade} · {item.responsavel || "—"}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{item.status}</Badge>
                    <Select
                      value={item.status}
                      onValueChange={(value) =>
                        atualizarStatus("TOAdaptacao", item.id, { status: value }, "Status atualizado.")
                      }
                    >
                      <SelectTrigger className="h-8 w-[150px] text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {STATUS_ADAPTACAO.map((status) => (
                          <SelectItem key={status} value={status}>{status}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ))}
              {adaptacoesPaciente.length === 0 && <p className="py-6 text-center text-xs text-slate-500">Nenhuma adaptação.</p>}
            </div>
          </Card>
        )}

        {tab === "anexos" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Anexos e documentos
                </h2>
                <p className="text-xs text-slate-500">
                  Fotos, laudos e documentos com consentimento registrado.
                </p>
              </div>
              <Button size="sm" onClick={() => abrirModal("anexo")} className="gap-1.5 bg-blue-600 text-white">
                <Plus className="h-4 w-4" /> Novo anexo
              </Button>
            </div>
            <div className="space-y-2">
              {anexosPaciente.map((anexo) => (
                <div key={anexo.id} className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{anexo.nome}</p>
                    <p className="text-xs text-slate-500">
                      {anexo.tipo || "Documento"} ·{" "}
                      {anexo.caminho ? (
                        <a
                          href={anexo.caminho}
                          target="_blank"
                          rel="noreferrer"
                          className="text-blue-700 underline"
                        >
                          abrir
                        </a>
                      ) : (
                        "sem caminho"
                      )}
                    </p>
                    <p className="text-[10px] text-slate-400">{anexo.profissional}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="outline"
                      className={
                        anexo.consentimento
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-amber-200 bg-amber-50 text-amber-700"
                      }
                    >
                      {anexo.consentimento ? "Consentido" : "Sem consentimento"}
                    </Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-rose-200 text-rose-600"
                      onClick={() => excluirRegistro("TOAnexo", anexo.id, "Anexo excluído.")}
                    >
                      Excluir
                    </Button>
                  </div>
                </div>
              ))}
              {anexosPaciente.length === 0 && (
                <p className="py-6 text-center text-xs text-slate-500">
                  Nenhum anexo registrado.
                </p>
              )}
            </div>
          </Card>
        )}

        {tab === "alta" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Plano de alta</h2>
              <Button size="sm" onClick={() => abrirModal("alta")} className="gap-1.5 bg-blue-600 text-white">
                <Plus className="h-4 w-4" /> Novo plano
              </Button>
            </div>
            <div className="space-y-2">
              {altasPaciente.map((alta) => (
                <div key={alta.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">Previsão: {fmtDate(alta.data_prevista)}</p>
                    <Badge variant="outline">{alta.status}</Badge>
                  </div>
                  <p className="text-xs text-slate-600">{alta.resumo || "Sem resumo."}</p>
                  <p className="text-xs text-slate-500"><strong>Rede:</strong> {alta.rede || "—"}</p>
                  <p className="text-xs text-slate-500"><strong>Plano de crise:</strong> {alta.plano_crise || "—"}</p>
                </div>
              ))}
              {altasPaciente.length === 0 && <p className="py-6 text-center text-xs text-slate-500">Nenhum plano de alta.</p>}
            </div>
          </Card>
        )}

        {tab === "relatorios" && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: "Avaliações", value: avaliacoes.length },
                { label: "Atendimentos", value: sessoes.length },
                { label: "Metas", value: metas.length },
                { label: "Altas", value: altas.length },
                { label: "Grupos", value: grupos.length },
                { label: "Visitas", value: visitas.length },
                { label: "Adaptações", value: adaptacoes.length },
                { label: "Escalas", value: resultados.length },
              ].map((item) => (
                <Card key={item.label} className="rounded-2xl border-slate-200/80 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{item.label}</p>
                  <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{item.value}</p>
                </Card>
              ))}
            </div>
            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-white">Metas por status</h2>
              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {STATUS_META.map((status) => {
                  const total = metas.filter((m) => m.status === status).length;
                  return (
                    <div key={status} className="rounded-lg border border-slate-200 p-2 text-center">
                      <p className="text-[10px] text-slate-500">{status}</p>
                      <p className="text-lg font-bold text-slate-800 dark:text-slate-100">{total}</p>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
        )}

        {tab === "configuracao" && (
          <Card className="max-w-2xl rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Settings className="h-4 w-4 text-blue-600" /> Configuração
            </h2>
            <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
              <p><strong>Profissional:</strong> {profissional.nome}</p>
              <p><strong>CREFITO:</strong> {profissional.crefito || "Não informado"}</p>
              <p><strong>Perfil:</strong> {profissional.perfil}</p>
              <p className="text-xs text-slate-500">
                O CREFITO é cadastrado no RH. Para alterar, procure o RH ou o administrador.
              </p>
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">
                A TO registra avaliação, plano, metas, atendimentos, grupos, visitas,
                adaptações e alta. Prescrição e estoque continuam fora do módulo.
              </div>
            </div>
          </Card>
        )}
      </div>

      <Dialog
        open={!!modalType}
        onOpenChange={(open) => {
          if (!open) {
            setModalType(null);
            setModalPacSearch("");
            setTrocandoPacModal(false);
          }
        }}
      >
        <DialogContent className="max-h-[92vh] w-[96vw] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HeartPulse className="h-5 w-5 text-blue-600" />
              {modalType === "encaminhamento" && "Novo encaminhamento"}
              {modalType === "avaliacao" && "Nova avaliação"}
              {modalType === "escala" && "Resultado de escala"}
              {modalType === "plano" && "Novo plano terapêutico"}
              {modalType === "meta" && "Nova meta"}
              {modalType === "agendamento" && "Novo agendamento"}
              {modalType === "sessao" && "Novo atendimento"}
              {modalType === "grupo" && "Novo grupo"}
              {modalType === "grupo_sessao" && "Nova sessão de grupo"}
              {modalType === "visita" && "Nova visita domiciliar"}
              {modalType === "adaptacao" && "Nova adaptação"}
              {modalType === "anexo" && "Novo anexo"}
              {modalType === "alta" && "Novo plano de alta"}
            </DialogTitle>
            <DialogDescription>
              {modalPaciente
                ? `Paciente: ${pacienteSelecionado?.nome || "selecione no cabeçalho"}`
                : "Preencha os dados abaixo."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={salvar} className="space-y-3">
            {modalPaciente && (
              <div className="space-y-2 rounded-xl border border-blue-200/80 bg-blue-50/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-bold text-slate-800">Paciente *</Label>
                  {pacienteSelecionado && !trocandoPacModal && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 rounded-lg bg-white text-[11px] font-bold"
                      onClick={() => {
                        setModalPacSearch("");
                        setTrocandoPacModal(true);
                      }}
                    >
                      Trocar paciente
                    </Button>
                  )}
                </div>

                {pacienteSelecionado && !trocandoPacModal ? (
                  <div className="rounded-lg border border-blue-200 bg-white px-3 py-2">
                    <p className="text-xs font-black text-slate-900 uppercase">
                      {pacienteSelecionado.nome}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Prontuário {pacienteSelecionado.prontuario || "—"} ·{" "}
                      {pacienteSelecionado.alaNome || "Sem ala"} / {pacienteSelecionado.leito || "S/L"}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <Input
                        autoFocus
                        value={modalPacSearch}
                        onChange={(e) => setModalPacSearch(e.target.value)}
                        placeholder="Digite o nome, prontuário ou ala do paciente..."
                        className="h-9 bg-white pl-9 text-xs font-medium rounded-lg"
                      />
                    </div>
                    <div className="max-h-40 overflow-y-auto zorion-scrollbar rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                      {pacientesFiltradosModal.map((paciente) => (
                        <button
                          key={paciente.id}
                          type="button"
                          onClick={() => selecionarPacienteNoModal(String(paciente.id))}
                          className="w-full px-3 py-2 text-left hover:bg-blue-50 transition-colors cursor-pointer flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {paciente.nome}
                            </p>
                            <p className="text-[10.5px] text-slate-500 truncate">
                              Pront. {paciente.prontuario || "—"} · {paciente.alaNome || "Sem ala"} / {paciente.leito || "S/L"}
                            </p>
                          </div>
                        </button>
                      ))}
                      {pacientesFiltradosModal.length === 0 && (
                        <p className="py-4 text-center text-xs text-slate-500">
                          Nenhum paciente encontrado.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {modalType === "encaminhamento" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label className="text-xs">Origem</Label><Select value={formEncaminhamento.origem} onValueChange={(v) => setFormEncaminhamento((p) => ({ ...p, origem: v }))}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent>{ORIGENS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-1"><Label className="text-xs">Prioridade</Label><Select value={formEncaminhamento.prioridade} onValueChange={(v) => setFormEncaminhamento((p) => ({ ...p, prioridade: v }))}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent>{PRIORIDADES.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Motivo *</Label><Textarea value={formEncaminhamento.motivo} onChange={(e) => setFormEncaminhamento((p) => ({ ...p, motivo: e.target.value }))} rows={3} className="text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Data</Label><Input type="date" value={formEncaminhamento.data} onChange={(e) => setFormEncaminhamento((p) => ({ ...p, data: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Retorno</Label><Input type="date" value={formEncaminhamento.retorno} onChange={(e) => setFormEncaminhamento((p) => ({ ...p, retorno: e.target.value }))} className="h-8 text-xs" /></div>
              </div>
            )}

            {modalType === "avaliacao" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label className="text-xs">Tipo</Label><Input value={formAvaliacao.tipo} onChange={(e) => setFormAvaliacao((p) => ({ ...p, tipo: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Data</Label><Input type="date" value={formAvaliacao.data} onChange={(e) => setFormAvaliacao((p) => ({ ...p, data: e.target.value }))} className="h-8 text-xs" /></div>
                {[
                  ["queixa", "Queixa principal"],
                  ["historia_ocupacional", "História ocupacional"],
                  ["contexto_familiar", "Contexto familiar"],
                  ["moradia", "Moradia"],
                  ["renda", "Renda"],
                  ["trabalho", "Trabalho"],
                  ["estudo", "Estudo"],
                  ["lazer", "Lazer"],
                  ["espiritualidade", "Espiritualidade"],
                  ["avd", "AVD"],
                  ["aivd", "AIVD"],
                  ["cognicao", "Cognição"],
                  ["sensorial", "Sensorial"],
                  ["motor", "Motor"],
                  ["social", "Social"],
                  ["riscos", "Riscos"],
                  ["hipoteses", "Hipóteses ocupacionais"],
                  ["encaminhamentos", "Encaminhamentos"],
                ].map(([campo, label]) => (
                  <div key={campo} className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">{label}</Label>
                    <Textarea value={formAvaliacao[campo]} onChange={(e) => setFormAvaliacao((p) => ({ ...p, [campo]: e.target.value }))} rows={2} className="text-xs" />
                  </div>
                ))}
              </div>
            )}

            {modalType === "escala" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label className="text-xs">Instrumento</Label><Input value={formEscala.instrumento} onChange={(e) => setFormEscala((p) => ({ ...p, instrumento: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Versão</Label><Input value={formEscala.versao} onChange={(e) => setFormEscala((p) => ({ ...p, versao: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Data</Label><Input type="date" value={formEscala.data} onChange={(e) => setFormEscala((p) => ({ ...p, data: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Escore</Label><Input value={formEscala.escore} onChange={(e) => setFormEscala((p) => ({ ...p, escore: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Interpretação</Label><Textarea value={formEscala.interpretacao} onChange={(e) => setFormEscala((p) => ({ ...p, interpretacao: e.target.value }))} rows={2} className="text-xs" /></div>
                <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Conduta</Label><Textarea value={formEscala.conduta} onChange={(e) => setFormEscala((p) => ({ ...p, conduta: e.target.value }))} rows={2} className="text-xs" /></div>
              </div>
            )}

            {modalType === "plano" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label className="text-xs">Início</Label><Input type="date" value={formPlano.data_inicio} onChange={(e) => setFormPlano((p) => ({ ...p, data_inicio: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Fim</Label><Input type="date" value={formPlano.data_fim} onChange={(e) => setFormPlano((p) => ({ ...p, data_fim: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Frequência</Label><Input value={formPlano.frequencia} onChange={(e) => setFormPlano((p) => ({ ...p, frequencia: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Status</Label><Select value={formPlano.status} onValueChange={(v) => setFormPlano((p) => ({ ...p, status: v }))}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Ativo">Ativo</SelectItem><SelectItem value="Concluído">Concluído</SelectItem><SelectItem value="Suspenso">Suspenso</SelectItem></SelectContent></Select></div>
                <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Objetivos</Label><Textarea value={formPlano.objetivos} onChange={(e) => setFormPlano((p) => ({ ...p, objetivos: e.target.value }))} rows={3} className="text-xs" /></div>
              </div>
            )}

            {modalType === "meta" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Plano</Label><Select value={formMeta.plano_id} onValueChange={(v) => setFormMeta((p) => ({ ...p, plano_id: v }))}><SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Selecione" /></SelectTrigger><SelectContent>{planosPaciente.map((pl) => <SelectItem key={pl.id} value={pl.id}>{fmtDate(pl.data_inicio)} · {pl.objetivos || "Plano"}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Descrição *</Label><Textarea value={formMeta.descricao} onChange={(e) => setFormMeta((p) => ({ ...p, descricao: e.target.value }))} rows={2} className="text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Indicador</Label><Input value={formMeta.indicador} onChange={(e) => setFormMeta((p) => ({ ...p, indicador: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Prazo</Label><Input type="date" value={formMeta.prazo} onChange={(e) => setFormMeta((p) => ({ ...p, prazo: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Linha de base</Label><Input value={formMeta.linha_base} onChange={(e) => setFormMeta((p) => ({ ...p, linha_base: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Meta</Label><Input value={formMeta.meta} onChange={(e) => setFormMeta((p) => ({ ...p, meta: e.target.value }))} className="h-8 text-xs" /></div>
              </div>
            )}

            {modalType === "agendamento" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label className="text-xs">Tipo</Label><Select value={formAgendamento.tipo} onValueChange={(v) => setFormAgendamento((p) => ({ ...p, tipo: v }))}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent>{TIPOS_ATENDIMENTO.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-1"><Label className="text-xs">Data/hora</Label><Input type="datetime-local" value={formAgendamento.data_hora} onChange={(e) => setFormAgendamento((p) => ({ ...p, data_hora: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Duração (min)</Label><Input type="number" value={formAgendamento.duracao} onChange={(e) => setFormAgendamento((p) => ({ ...p, duracao: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Status</Label><Select value={formAgendamento.status} onValueChange={(v) => setFormAgendamento((p) => ({ ...p, status: v }))}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Agendado">Agendado</SelectItem><SelectItem value="Confirmado">Confirmado</SelectItem></SelectContent></Select></div>
                <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Observações</Label><Textarea value={formAgendamento.observacoes} onChange={(e) => setFormAgendamento((p) => ({ ...p, observacoes: e.target.value }))} rows={2} className="text-xs" /></div>
              </div>
            )}

            {modalType === "sessao" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label className="text-xs">Tipo</Label><Select value={formSessao.tipo} onValueChange={(v) => setFormSessao((p) => ({ ...p, tipo: v }))}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent>{TIPOS_ATENDIMENTO.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-1"><Label className="text-xs">Plano</Label><Select value={formSessao.plano_id} onValueChange={(v) => setFormSessao((p) => ({ ...p, plano_id: v }))}><SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Opcional" /></SelectTrigger><SelectContent>{planosPaciente.map((pl) => <SelectItem key={pl.id} value={pl.id}>{fmtDate(pl.data_inicio)}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-1"><Label className="text-xs">Data</Label><Input type="date" value={formSessao.data} onChange={(e) => setFormSessao((p) => ({ ...p, data: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Duração</Label><Input type="number" value={formSessao.duracao} onChange={(e) => setFormSessao((p) => ({ ...p, duracao: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Objetivo</Label><Textarea value={formSessao.objetivo} onChange={(e) => setFormSessao((p) => ({ ...p, objetivo: e.target.value }))} rows={2} className="text-xs" /></div>
                <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Atividade</Label><Textarea value={formSessao.atividade} onChange={(e) => setFormSessao((p) => ({ ...p, atividade: e.target.value }))} rows={2} className="text-xs" /></div>
                <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Resposta</Label><Textarea value={formSessao.resposta} onChange={(e) => setFormSessao((p) => ({ ...p, resposta: e.target.value }))} rows={2} className="text-xs" /></div>
                <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Evolução</Label><Textarea value={formSessao.evolucao} onChange={(e) => setFormSessao((p) => ({ ...p, evolucao: e.target.value }))} rows={3} className="text-xs" /></div>
                <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Próximos passos</Label><Textarea value={formSessao.proximos_passos} onChange={(e) => setFormSessao((p) => ({ ...p, proximos_passos: e.target.value }))} rows={2} className="text-xs" /></div>
              </div>
            )}

            {modalType === "grupo" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Nome *</Label><Input value={formGrupo.nome} onChange={(e) => setFormGrupo((p) => ({ ...p, nome: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Tema</Label><Input value={formGrupo.tema} onChange={(e) => setFormGrupo((p) => ({ ...p, tema: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Público</Label><Input value={formGrupo.publico} onChange={(e) => setFormGrupo((p) => ({ ...p, publico: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Vagas</Label><Input type="number" value={formGrupo.vagas} onChange={(e) => setFormGrupo((p) => ({ ...p, vagas: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Frequência</Label><Input value={formGrupo.frequencia} onChange={(e) => setFormGrupo((p) => ({ ...p, frequencia: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Facilitadores</Label><Input value={formGrupo.facilitadores} onChange={(e) => setFormGrupo((p) => ({ ...p, facilitadores: e.target.value }))} className="h-8 text-xs" /></div>
              </div>
            )}

            {modalType === "grupo_sessao" && (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1"><Label className="text-xs">Grupo</Label><Select value={formGrupoSessao.grupo_id} onValueChange={(v) => setFormGrupoSessao((p) => ({ ...p, grupo_id: v }))}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent>{grupos.map((g) => <SelectItem key={g.id} value={g.id}>{g.nome}</SelectItem>)}</SelectContent></Select></div>
                  <div className="space-y-1"><Label className="text-xs">Data</Label><Input type="date" value={formGrupoSessao.data} onChange={(e) => setFormGrupoSessao((p) => ({ ...p, data: e.target.value }))} className="h-8 text-xs" /></div>
                  <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Tema</Label><Input value={formGrupoSessao.tema} onChange={(e) => setFormGrupoSessao((p) => ({ ...p, tema: e.target.value }))} className="h-8 text-xs" /></div>
                  <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Evolução</Label><Textarea value={formGrupoSessao.evolucao} onChange={(e) => setFormGrupoSessao((p) => ({ ...p, evolucao: e.target.value }))} rows={2} className="text-xs" /></div>
                </div>
                <div>
                  <Label className="text-xs">Presença</Label>
                  <div className="mt-1 grid max-h-40 gap-1 overflow-y-auto rounded-lg border border-slate-200 p-2 sm:grid-cols-2">
                    {pacientesAtivos.map((paciente) => (
                      <button key={paciente.id} type="button" onClick={() => togglePresenca(paciente.id)} className={cn("flex items-center gap-2 rounded px-2 py-1 text-left text-xs", presencaIds.includes(paciente.id) ? "bg-blue-50 text-blue-800" : "hover:bg-slate-50")}>
                        <span className={cn("flex h-3.5 w-3.5 items-center justify-center rounded border", presencaIds.includes(paciente.id) ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300")}>{presencaIds.includes(paciente.id) && <Check className="h-2.5 w-2.5" />}</span>
                        {paciente.nome}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {modalType === "visita" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label className="text-xs">Data</Label><Input type="date" value={formVisita.data} onChange={(e) => setFormVisita((p) => ({ ...p, data: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Participantes</Label><Input value={formVisita.participantes} onChange={(e) => setFormVisita((p) => ({ ...p, participantes: e.target.value }))} className="h-8 text-xs" /></div>
                {[["contexto", "Contexto"], ["barreiras", "Barreiras"], ["riscos", "Riscos"], ["adaptacoes", "Adaptações"], ["orientacoes", "Orientações"]].map(([campo, label]) => (
                  <div key={campo} className="space-y-1 sm:col-span-2"><Label className="text-xs">{label}</Label><Textarea value={formVisita[campo]} onChange={(e) => setFormVisita((p) => ({ ...p, [campo]: e.target.value }))} rows={2} className="text-xs" /></div>
                ))}
              </div>
            )}

            {modalType === "adaptacao" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label className="text-xs">Tipo</Label><Input value={formAdaptacao.tipo} onChange={(e) => setFormAdaptacao((p) => ({ ...p, tipo: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Ambiente</Label><Input value={formAdaptacao.ambiente} onChange={(e) => setFormAdaptacao((p) => ({ ...p, ambiente: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Descrição *</Label><Textarea value={formAdaptacao.descricao} onChange={(e) => setFormAdaptacao((p) => ({ ...p, descricao: e.target.value }))} rows={2} className="text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Prioridade</Label><Select value={formAdaptacao.prioridade} onValueChange={(v) => setFormAdaptacao((p) => ({ ...p, prioridade: v }))}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent>{PRIORIDADES.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-1"><Label className="text-xs">Status</Label><Select value={formAdaptacao.status} onValueChange={(v) => setFormAdaptacao((p) => ({ ...p, status: v }))}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent>{STATUS_ADAPTACAO.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-1"><Label className="text-xs">Custo</Label><Input type="number" value={formAdaptacao.custo} onChange={(e) => setFormAdaptacao((p) => ({ ...p, custo: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Fornecedor</Label><Input value={formAdaptacao.fornecedor} onChange={(e) => setFormAdaptacao((p) => ({ ...p, fornecedor: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Previsão</Label><Input type="date" value={formAdaptacao.previsao} onChange={(e) => setFormAdaptacao((p) => ({ ...p, previsao: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Responsável</Label><Input value={formAdaptacao.responsavel} onChange={(e) => setFormAdaptacao((p) => ({ ...p, responsavel: e.target.value }))} className="h-8 text-xs" /></div>
              </div>
            )}

            {modalType === "anexo" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Tipo</Label>
                  <Select
                    value={formAnexo.tipo}
                    onValueChange={(value) =>
                      setFormAnexo((prev) => ({ ...prev, tipo: value }))
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Documento">Documento</SelectItem>
                      <SelectItem value="Foto">Foto</SelectItem>
                      <SelectItem value="Laudo">Laudo</SelectItem>
                      <SelectItem value="Relatório">Relatório</SelectItem>
                      <SelectItem value="Outro">Outro</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Nome *</Label>
                  <Input
                    value={formAnexo.nome}
                    onChange={(e) =>
                      setFormAnexo((prev) => ({ ...prev, nome: e.target.value }))
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-xs">Caminho / URL</Label>
                  <Input
                    value={formAnexo.caminho}
                    onChange={(e) =>
                      setFormAnexo((prev) => ({ ...prev, caminho: e.target.value }))
                    }
                    placeholder="https://... ou caminho do arquivo"
                    className="h-8 text-xs"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={Boolean(formAnexo.consentimento)}
                    onChange={(e) =>
                      setFormAnexo((prev) => ({
                        ...prev,
                        consentimento: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-blue-600"
                  />
                  Paciente/autorizou o armazenamento deste anexo (LGPD).
                </label>
              </div>
            )}

            {modalType === "alta" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label className="text-xs">Data prevista</Label><Input type="date" value={formAlta.data_prevista} onChange={(e) => setFormAlta((p) => ({ ...p, data_prevista: e.target.value }))} className="h-8 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Status</Label><Select value={formAlta.status} onValueChange={(v) => setFormAlta((p) => ({ ...p, status: v }))}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent>{STATUS_ALTA.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
                {[["resumo", "Resumo"], ["metas_alcancadas", "Metas alcançadas"], ["metas_pendentes", "Metas pendentes"], ["rede", "Rede"], ["orientacoes", "Orientações"], ["plano_crise", "Plano de crise"]].map(([campo, label]) => (
                  <div key={campo} className="space-y-1 sm:col-span-2"><Label className="text-xs">{label}</Label><Textarea value={formAlta[campo]} onChange={(e) => setFormAlta((p) => ({ ...p, [campo]: e.target.value }))} rows={2} className="text-xs" /></div>
                ))}
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalType(null)} disabled={saving}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving} className="bg-blue-600 text-white hover:bg-blue-700">
                {saving ? "Salvando..." : "Salvar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal A4 nativo para impressão do Resumo de Terapia Ocupacional (sem pop-up no Tauri) */}
      <Dialog open={resumoPrintOpen} onOpenChange={setResumoPrintOpen}>
        <DialogContent className="w-[96vw] max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100 rounded-2xl">
          <style>{`
            @media print {
              @page { size: A4 portrait; margin: 12mm 14mm; }
              body * { visibility: hidden !important; }
              #to-resumo-print-area, #to-resumo-print-area * { visibility: visible !important; }
              #to-resumo-print-area {
                position: fixed !important; inset: 0 !important; width: 100% !important;
                max-width: none !important; margin: 0 !important; padding: 0 !important;
                background: #ffffff !important; box-shadow: none !important; border: none !important;
                -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
              }
            }
          `}</style>
          <DialogHeader className="no-print px-5 py-3.5 bg-white border-b border-slate-200 flex flex-row items-center justify-between gap-3 shrink-0">
            <div>
              <DialogTitle className="text-base font-black text-slate-900">
                Resumo de Terapia Ocupacional (A4)
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Pronto para impressão oficial com cabeçalho do Estado de SP e carimbo CREFITO.
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2 pr-6">
              <Button
                type="button"
                onClick={() => window.print()}
                className="rounded-xl h-9 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
              >
                <Printer className="w-4 h-4" />
                Imprimir (A4)
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setResumoPrintOpen(false)}
                className="rounded-xl h-9 text-xs font-bold"
              >
                Fechar
              </Button>
            </div>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto zorion-scrollbar p-4 sm:p-6">
            {(() => {
              const cfg = getReceitaHeaderConfig();
              const logo = getReceitaLogoSrc(cfg);
              return (
                <div
                  id="to-resumo-print-area"
                  className="bg-white mx-auto max-w-[794px] p-7 rounded-2xl border border-slate-200 shadow-sm text-slate-900 space-y-5"
                >
                  <div className="flex items-center justify-between gap-4 pb-3.5 border-b-2 border-slate-900">
                    <div className="flex items-center gap-3.5">
                      <img src={logo} alt="Brasão Oficial" className="h-14 w-auto max-w-[130px] object-contain shrink-0" />
                      <div className="space-y-0.5">
                        <p className="text-[11px] font-black uppercase text-slate-900">{cfg.governo}</p>
                        <p className="text-[10px] font-bold uppercase text-slate-700">{cfg.secretaria}</p>
                        <p className="text-sm font-black uppercase text-slate-950">{cfg.unidade}</p>
                        {cfg.governador && <p className="text-[10px] text-slate-600">{cfg.governador}</p>}
                        {(cfg.cnes || cfg.endereco) && (
                          <p className="text-[9.5px] text-slate-600">
                            {[cfg.cnes ? `CNES: ${cfg.cnes}` : "", cfg.endereco].filter(Boolean).join(" · ")}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0 border-l border-slate-300 pl-3">
                      <span className="inline-block px-2 py-1 rounded border-2 border-slate-900 text-[9.5px] font-black uppercase">
                        Terapia Ocupacional
                      </span>
                      <p className="text-xs font-mono font-bold mt-1.5">{new Date().toLocaleDateString("pt-BR")}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs">
                    <div className="col-span-2">
                      <span className="block text-[9.5px] font-bold uppercase text-slate-500">Paciente</span>
                      <strong className="text-sm font-black uppercase">{pacienteSelecionado?.nome || "—"}</strong>
                    </div>
                    <div>
                      <span className="block text-[9.5px] font-bold uppercase text-slate-500">Prontuário</span>
                      <strong className="font-mono font-bold">{pacienteSelecionado?.prontuario || "—"}</strong>
                    </div>
                    <div>
                      <span className="block text-[9.5px] font-bold uppercase text-slate-500">Ala / Leito</span>
                      <strong className="font-bold">
                        {pacienteSelecionado?.alaNome || "—"} / {pacienteSelecionado?.leito || "—"}
                      </strong>
                    </div>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div className="rounded-lg border border-slate-300 p-3 space-y-1.5">
                      <h3 className="text-[11px] font-black uppercase text-slate-900 border-b border-slate-200 pb-1">
                        Avaliações ({avaliacoesPaciente.length})
                      </h3>
                      {avaliacoesPaciente.length === 0 ? (
                        <p className="text-slate-500 italic">Nenhuma avaliação registrada.</p>
                      ) : (
                        <ul className="list-disc pl-4 space-y-1">
                          {avaliacoesPaciente.slice(0, 6).map((av) => (
                            <li key={av.id}>
                              <strong>{fmtDate(av.data)} · {av.tipo}:</strong> {av.queixa || av.hipoteses || "—"}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="rounded-lg border border-slate-300 p-3 space-y-1.5">
                      <h3 className="text-[11px] font-black uppercase text-slate-900 border-b border-slate-200 pb-1">
                        Plano Terapêutico e Metas ({metasPaciente.length})
                      </h3>
                      {metasPaciente.length === 0 ? (
                        <p className="text-slate-500 italic">Nenhuma meta registrada.</p>
                      ) : (
                        <ul className="list-disc pl-4 space-y-1">
                          {metasPaciente.map((m) => (
                            <li key={m.id}>
                              {m.descricao} — <strong>{m.status}</strong> ({m.progresso || 0}%)
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="rounded-lg border border-slate-300 p-3 space-y-1.5">
                      <h3 className="text-[11px] font-black uppercase text-slate-900 border-b border-slate-200 pb-1">
                        Atendimentos Recentes ({sessoesPaciente.length})
                      </h3>
                      {sessoesPaciente.length === 0 ? (
                        <p className="text-slate-500 italic">Nenhum atendimento registrado.</p>
                      ) : (
                        <ul className="list-disc pl-4 space-y-1">
                          {sessoesPaciente.slice(0, 10).map((s) => (
                            <li key={s.id}>
                              <strong>{fmtDate(s.data)} · {s.tipo}:</strong> {s.evolucao || s.objetivo || "—"}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="rounded-lg border border-slate-300 p-3 space-y-1.5">
                      <h3 className="text-[11px] font-black uppercase text-slate-900 border-b border-slate-200 pb-1">
                        Adaptações e Tecnologia Assistiva ({adaptacoesPaciente.length})
                      </h3>
                      {adaptacoesPaciente.length === 0 ? (
                        <p className="text-slate-500 italic">Nenhuma adaptação registrada.</p>
                      ) : (
                        <ul className="list-disc pl-4 space-y-1">
                          {adaptacoesPaciente.slice(0, 8).map((item) => (
                            <li key={item.id}>
                              {item.descricao} — <strong>{item.status}</strong>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div className="pt-10 flex flex-col items-center text-center">
                    <div className="w-72 border-t-2 border-slate-900 pt-2">
                      <p className="text-xs font-black uppercase text-slate-950">{profissional.nome}</p>
                      <p className="text-[11px] font-mono font-bold text-slate-700">
                        CREFITO {profissional.crefito || "________________"}
                      </p>
                      <p className="text-[9.5px] uppercase text-slate-500 mt-1">
                        Assinatura e Carimbo — Terapia Ocupacional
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
