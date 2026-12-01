import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/db";
import { getActiveUser } from "@/utils/authUtils";
import { normalizeSearch } from "@/utils/searchUtils";
import PacienteFotoCapture from "@/components/shared/PacienteFotoCapture";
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
  ArrowRightLeft,
  BedDouble,
  Building2,
  Check,
  ClipboardList,
  DoorOpen,
  Gauge,
  ListOrdered,
  Lock,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  TrendingUp,
  UserPlus,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import NIRAcolhimentoTab from "@/components/nir/NIRAcolhimentoTab";
import TermoPertencesTab from "@/components/shared/TermoPertencesTab";
import AltaSeguraTab from "@/components/shared/AltaSeguraTab";

const VALID_TABS = [
  "painel",
  "acolhimento",
  "pertences",
  "leitos",
  "solicitacoes",
  "fila",
  "transferencias",
  "altas",
  "alta_segura",
  "externa",
  "indicadores",
  "configuracao",
];

const PRIORIDADES = ["Eletiva", "Prioritária", "Urgente"];
const ORIGENS = [
  "Pronto-socorro",
  "Ambulatório",
  "Transferência externa",
  "Internação eletiva",
  "Centro cirúrgico",
  "UTI",
  "Outro",
];
const TIPOS_SOLICITACAO = [
  "Internação eletiva",
  "Internação de urgência",
  "Transferência interna",
  "Transferência externa",
  "Vaga de UTI",
];
const TIPOS_VAGA = [
  "Enfermaria",
  "Apartamento",
  "UTI",
  "Isolamento",
  "Berçário",
  "Observação",
];
const TIPOS_TRANSFERENCIA = ["Interna", "Externa"];
const TIPOS_ALTA = ["Hospitalar", "Transferência", "Administrativa", "Óbito"];
const MOTIVOS_BLOQUEIO = [
  "Limpeza",
  "Manutenção",
  "Isolamento",
  "Reserva",
  "Desinfecção",
  "Outro",
];
const TIPOS_EXTERNA = [
  "Solicitação de vaga",
  "Recebimento de paciente",
  "Regulação de exame",
  "Regulação de cirurgia",
];

const SOLICITACAO_STATUS = [
  "Pendente",
  "Em análise",
  "Leito reservado",
  "Autorizada",
  "Negada",
  "Cancelada",
];
const FILA_STATUS = ["Aguardando", "Leito reservado", "Atendido", "Cancelado"];
const TRANSFERENCIA_STATUS = [
  "Solicitada",
  "Autorizada",
  "Em transporte",
  "Concluída",
  "Negada",
  "Cancelada",
];
const ALTA_STATUS = ["Prevista", "Confirmada", "Concluída", "Cancelada"];
const EXTERNA_STATUS = [
  "Pendente",
  "Em contato",
  "Vaga confirmada",
  "Negada",
  "Concluída",
  "Cancelada",
];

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

function diasDesde(value) {
  if (!value) return 0;
  const inicio = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(inicio.getTime())) return 0;
  const hoje = new Date(`${hojeISO()}T00:00:00`);
  const diff = Math.floor((hoje - inicio) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
}

function statusPaciente(paciente) {
  return String(paciente?.status || "Ativo").trim();
}

function pacienteAtivo(paciente) {
  return !paciente?.deleted_at && statusPaciente(paciente) !== "Alta";
}

function pacienteNaAla(paciente, ala) {
  const nomeAla = String(ala?.nome || "").trim();
  return (
    String(paciente?.alaId || paciente?.ala_id) === String(ala?.id) ||
    (Boolean(nomeAla) &&
      String(paciente?.alaNome || "").trim() === nomeAla)
  );
}

const FORM_SOLICITACAO = {
  paciente_id: "",
  paciente_nome: "",
  prontuario: "",
  origem: "Pronto-socorro",
  tipo: "Internação de urgência",
  prioridade: "Urgente",
  especialidade: "",
  ala_solicitada: "",
  leito_sugerido: "",
  status: "Pendente",
  data_solicitacao: hojeISO(),
  motivo_negativa: "",
  observacoes: "",
};

const FORM_FILA = {
  paciente_id: "",
  paciente_nome: "",
  prontuario: "",
  tipo_vaga: "Enfermaria",
  prioridade: "Prioritária",
  status: "Aguardando",
  data_entrada: hojeISO(),
  observacoes: "",
};

const FORM_TRANSFERENCIA = {
  paciente_id: "",
  tipo: "Interna",
  origem: "",
  destino: "",
  motivo: "",
  prioridade: "Prioritária",
  status: "Solicitada",
  data_solicitacao: hojeISO(),
  data_conclusao: "",
  observacoes: "",
};

const FORM_ALTA = {
  paciente_id: "",
  tipo: "Hospitalar",
  data_prevista: hojeISO(),
  status: "Prevista",
  resumo: "",
  observacoes: "",
};

const FORM_BLOQUEIO = {
  ala_nome: "",
  leito: "",
  motivo: "Limpeza",
  status: "Ativo",
  data_inicio: hojeISO(),
  data_fim: "",
  observacoes: "",
};

const FORM_EXTERNA = {
  paciente_id: "",
  paciente_nome: "",
  prontuario: "",
  tipo: "Solicitação de vaga",
  destino: "",
  origem: "",
  prioridade: "Prioritária",
  status: "Pendente",
  data_solicitacao: hojeISO(),
  data_resposta: "",
  justificativa: "",
  observacoes: "",
};

function carregarConfig() {
  try {
    const raw = localStorage.getItem("zorion_nir_config");
    if (raw) return JSON.parse(raw);
  } catch {
    // configuração local inválida
  }
  return { nome: "", cargo: "Regulador", unidade: "" };
}

export default function NIR() {
  const queryClient = useQueryClient();
  const usuario = useMemo(() => getActiveUser() || {}, []);
  const [config, setConfig] = useState(carregarConfig);

  const regulador = useMemo(
    () => ({
      nome: config.nome || usuario.nome || "Regulador",
      cargo: config.cargo || usuario.cargo || "Regulador",
      unidade: config.unidade || "",
      conselho: usuario.crm || usuario.coren || usuario.crf || "",
    }),
    [config, usuario]
  );

  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const validTab = VALID_TABS.includes(tabParam) ? tabParam : "painel";
  const [tab, setTabState] = useState(validTab);
  useEffect(() => {
    if (tabParam && VALID_TABS.includes(tabParam)) {
      setTabState(tabParam);
    }
  }, [tabParam]);

  const [busca, setBusca] = useState("");
  const [modalType, setModalType] = useState(null);
  const [saving, setSaving] = useState(false);
  const [relatorioOpen, setRelatorioOpen] = useState(false);

  const [formSolicitacao, setFormSolicitacao] = useState(FORM_SOLICITACAO);
  const [formFila, setFormFila] = useState(FORM_FILA);
  const [formTransferencia, setFormTransferencia] = useState(
    FORM_TRANSFERENCIA
  );
  const [formAlta, setFormAlta] = useState(FORM_ALTA);
  const [formBloqueio, setFormBloqueio] = useState(FORM_BLOQUEIO);
  const [formExterna, setFormExterna] = useState(FORM_EXTERNA);
  const [buscaPacienteModal, setBuscaPacienteModal] = useState("");
  const [internacaoTarget, setInternacaoTarget] = useState(null);
  const [formInternacao, setFormInternacao] = useState({
    paciente_nome: "",
    prontuario: "",
    ala_id: "",
    ala_nome: "",
    leito: "",
  });

  const { data: pacientes = [] } = useQuery({
    queryKey: ["nir-pacientes"],
    queryFn: () => db.entities.Paciente.list("nome"),
    refetchInterval: 20000,
  });
  const { data: alas = [] } = useQuery({
    queryKey: ["nir-alas"],
    queryFn: () => db.entities.Ala.list("nome"),
    refetchInterval: 60000,
  });
  const { data: solicitacoes = [] } = useQuery({
    queryKey: ["nir-solicitacoes"],
    queryFn: () => db.entities.NIRSolicitacao.list("-data_solicitacao"),
  });
  const { data: fila = [] } = useQuery({
    queryKey: ["nir-fila"],
    queryFn: () => db.entities.NIRFila.list("-data_entrada"),
  });
  const { data: transferencias = [] } = useQuery({
    queryKey: ["nir-transferencias"],
    queryFn: () => db.entities.NIRTransferencia.list("-data_solicitacao"),
  });
  const { data: altas = [] } = useQuery({
    queryKey: ["nir-altas"],
    queryFn: () => db.entities.NIRAlta.list("-data_prevista"),
  });
  const { data: bloqueios = [] } = useQuery({
    queryKey: ["nir-bloqueios"],
    queryFn: () => db.entities.NIRBloqueio.list("-data_inicio"),
  });
  const { data: externa = [] } = useQuery({
    queryKey: ["nir-externa"],
    queryFn: () => db.entities.NIRRegulacaoExterna.list("-data_solicitacao"),
  });

  const pacientesAtivos = useMemo(
    () =>
      (Array.isArray(pacientes) ? pacientes : []).filter(pacienteAtivo),
    [pacientes]
  );

  const pacientesFiltrados = useMemo(() => {
    const termo = normalizeSearch(busca);
    if (!termo) return pacientesAtivos;
    return pacientesAtivos.filter((paciente) =>
      [paciente.nome, paciente.prontuario, paciente.alaNome, paciente.leito].some(
        (campo) => normalizeSearch(campo).includes(termo)
      )
    );
  }, [pacientesAtivos, busca]);

  const pacientePorId = (id) =>
    pacientesAtivos.find((paciente) => String(paciente.id) === String(id)) ||
    null;

  const internados = useMemo(
    () =>
      pacientesAtivos.filter(
        (paciente) =>
          Boolean(String(paciente.alaNome || "").trim()) &&
          Boolean(String(paciente.leito || "").trim())
      ),
    [pacientesAtivos]
  );

  const totalLeitos = useMemo(
    () => alas.reduce((total, ala) => total + (Number(ala.leitos) || 0), 0),
    [alas]
  );

  const bloqueiosAtivos = useMemo(
    () =>
      (Array.isArray(bloqueios) ? bloqueios : []).filter(
        (item) =>
          !item.deleted_at &&
          String(item.status || "") === "Ativo" &&
          (!item.data_fim || String(item.data_fim).slice(0, 10) >= hojeISO())
      ),
    [bloqueios]
  );

  const taxaOcupacao = totalLeitos
    ? Math.round((internados.length / totalLeitos) * 100)
    : 0;
  const leitosLivres = Math.max(
    0,
    totalLeitos - internados.length - bloqueiosAtivos.length
  );

  const solicitacoesPendentes = solicitacoes.filter(
    (item) =>
      !item.deleted_at &&
      ["Pendente", "Em análise", "Leito reservado"].includes(
        String(item.status || "")
      )
  );
  const filaAguardando = fila.filter(
    (item) =>
      !item.deleted_at &&
      ["Aguardando", "Leito reservado"].includes(String(item.status || ""))
  );
  const transferenciasPendentes = transferencias.filter(
    (item) =>
      !item.deleted_at &&
      ["Solicitada", "Autorizada", "Em transporte"].includes(
        String(item.status || "")
      )
  );
  const altasPrevistas = altas.filter(
    (item) =>
      !item.deleted_at &&
      ["Prevista", "Confirmada"].includes(String(item.status || ""))
  );
  const externaPendente = externa.filter(
    (item) =>
      !item.deleted_at &&
      ["Pendente", "Em contato", "Vaga confirmada"].includes(
        String(item.status || "")
      )
  );

  const tempoMedioEspera = filaAguardando.length
    ? Math.round(
        filaAguardando.reduce(
          (total, item) => total + diasDesde(item.data_entrada),
          0
        ) / filaAguardando.length
      )
    : 0;

  const invalidateAll = async () => {
    const keys = [
      "nir-pacientes",
      "pacientes",
      "nir-solicitacoes",
      "nir-fila",
      "nir-transferencias",
      "nir-altas",
      "nir-bloqueios",
      "nir-externa",
    ];
    await Promise.all(
      keys.map((key) => queryClient.invalidateQueries({ queryKey: [key] }))
    );
  };

  const abrirModal = (tipo) => {
    const pacienteId = pacientesAtivos[0]?.id ? String(pacientesAtivos[0].id) : "";
    setBuscaPacienteModal("");
    if (tipo === "solicitacao") {
      setFormSolicitacao({ ...FORM_SOLICITACAO, paciente_id: "" });
    } else if (tipo === "fila") {
      setFormFila({ ...FORM_FILA, paciente_id: "" });
    } else if (tipo === "transferencia") {
      setFormTransferencia({
        ...FORM_TRANSFERENCIA,
        paciente_id: pacienteId,
      });
    } else if (tipo === "alta") {
      setFormAlta({ ...FORM_ALTA, paciente_id: pacienteId });
    } else if (tipo === "bloqueio") {
      setFormBloqueio({ ...FORM_BLOQUEIO, ala_nome: alas[0]?.nome || "" });
    } else if (tipo === "externa") {
      setFormExterna({ ...FORM_EXTERNA, paciente_id: "" });
    }
    setModalType(tipo);
  };

  const activeModalPacienteId = useMemo(() => {
    if (modalType === "solicitacao") return formSolicitacao.paciente_id || "";
    if (modalType === "fila") return formFila.paciente_id || "";
    if (modalType === "transferencia") return formTransferencia.paciente_id || "";
    if (modalType === "alta") return formAlta.paciente_id || "";
    if (modalType === "externa") return formExterna.paciente_id || "";
    return "";
  }, [
    modalType,
    formSolicitacao.paciente_id,
    formFila.paciente_id,
    formTransferencia.paciente_id,
    formAlta.paciente_id,
    formExterna.paciente_id,
  ]);

  const pacienteDoFormulario = () => pacientePorId(activeModalPacienteId);

  const preencherPaciente = (value) => {
    const idLimpo = value === "__novo__" ? "" : value;
    if (modalType === "solicitacao") {
      setFormSolicitacao((prev) => ({ ...prev, paciente_id: idLimpo }));
    } else if (modalType === "fila") {
      setFormFila((prev) => ({ ...prev, paciente_id: idLimpo }));
    } else if (modalType === "transferencia") {
      setFormTransferencia((prev) => ({ ...prev, paciente_id: idLimpo }));
    } else if (modalType === "alta") {
      setFormAlta((prev) => ({ ...prev, paciente_id: idLimpo }));
    } else if (modalType === "externa") {
      setFormExterna((prev) => ({ ...prev, paciente_id: idLimpo }));
    }
  };

  const pacientesModalFiltrados = useMemo(() => {
    const termo = normalizeSearch(buscaPacienteModal);
    if (!termo) return pacientesAtivos;
    return pacientesAtivos.filter((p) =>
      [p.nome, p.prontuario, p.alaNome, p.leito].some((campo) =>
        normalizeSearch(campo).includes(termo)
      )
    );
  }, [pacientesAtivos, buscaPacienteModal]);

  const salvar = async (event) => {
    event.preventDefault();
    const paciente = pacienteDoFormulario();
    const base = {
      paciente_nome: paciente?.nome || "",
      prontuario: paciente?.prontuario || "",
      profissional: regulador.nome,
      created_at: new Date().toISOString(),
    };
    setSaving(true);
    try {
      if (modalType === "solicitacao") {
        if (!paciente && !formSolicitacao.paciente_nome.trim()) {
          toast.error("Selecione o paciente ou informe o nome.");
          setSaving(false);
          return;
        }
        await db.entities.NIRSolicitacao.create({
          ...formSolicitacao,
          ...base,
          paciente_nome: base.paciente_nome || formSolicitacao.paciente_nome,
        });
        toast.success("Solicitação registrada.");
      } else if (modalType === "fila") {
        if (!paciente && !formFila.paciente_nome.trim()) {
          toast.error("Selecione o paciente ou informe o nome.");
          setSaving(false);
          return;
        }
        await db.entities.NIRFila.create({
          ...formFila,
          ...base,
          paciente_nome: base.paciente_nome || formFila.paciente_nome,
        });
        toast.success("Paciente adicionado à fila.");
      } else if (modalType === "transferencia") {
        if (!paciente) {
          toast.error("Selecione o paciente para transferir.");
          setSaving(false);
          return;
        }
        if (!formTransferencia.destino.trim()) {
          toast.error("Informe o destino da transferência.");
          setSaving(false);
          return;
        }
        await db.entities.NIRTransferencia.create({
          ...formTransferencia,
          ...base,
          origem:
            formTransferencia.origem ||
            `${paciente.alaNome || "—"} / ${paciente.leito || "—"}`,
        });
        toast.success("Transferência registrada.");
      } else if (modalType === "alta") {
        if (!paciente) {
          toast.error("Selecione o paciente.");
          setSaving(false);
          return;
        }
        await db.entities.NIRAlta.create({ ...formAlta, ...base });
        toast.success("Alta prevista registrada.");
      } else if (modalType === "bloqueio") {
        if (!formBloqueio.ala_nome || !formBloqueio.leito.trim()) {
          toast.error("Informe a ala e o leito a bloquear.");
          setSaving(false);
          return;
        }
        await db.entities.NIRBloqueio.create({ ...formBloqueio, ...base });
        toast.success("Leito bloqueado.");
      } else if (modalType === "externa") {
        if (
          (!paciente && !formExterna.paciente_nome.trim()) ||
          !formExterna.destino.trim()
        ) {
          toast.error("Informe o paciente e o destino.");
          setSaving(false);
          return;
        }
        await db.entities.NIRRegulacaoExterna.create({
          ...formExterna,
          ...base,
          paciente_nome: base.paciente_nome || formExterna.paciente_nome,
        });
        toast.success("Regulação externa registrada.");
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

  const concluirAlta = async (item) => {
    try {
      await db.entities.NIRAlta.update(item.id, { status: "Concluída" });
      if (item.paciente_id) {
        await db.entities.Paciente.update(item.paciente_id, {
          status: "Alta",
          dataAlta: hojeISO(),
        });
      }
      await invalidateAll();
      toast.success("Alta concluída e leito liberado.");
    } catch (error) {
      toast.error(`Erro ao concluir alta: ${error?.message || error}`);
    }
  };

  const abrirModalInternacao = (origem, item) => {
    const pac = item.paciente_id ? pacientePorId(item.paciente_id) : null;
    const alaSug = alas.find(
      (a) =>
        normalizeSearch(a.nome) ===
        normalizeSearch(item.ala_solicitada || pac?.alaNome || "")
    );
    setInternacaoTarget({ origem, item });
    setFormInternacao({
      paciente_nome: pac?.nome || item.paciente_nome || "",
      prontuario: pac?.prontuario || item.prontuario || "",
      ala_id: alaSug?.id ? String(alaSug.id) : alas[0]?.id ? String(alas[0].id) : "",
      ala_nome: alaSug?.nome || item.ala_solicitada || alas[0]?.nome || "",
      leito: item.leito_sugerido || pac?.leito || "",
      foto: pac?.foto || "",
    });
  };

  const efetivarInternacao = async (event) => {
    event.preventDefault();
    if (!internacaoTarget) return;
    const { origem, item } = internacaoTarget;
    if (!formInternacao.paciente_nome.trim()) {
      toast.error("Informe o nome do paciente.");
      return;
    }
    if (!formInternacao.ala_nome.trim()) {
      toast.error("Selecione a ala de internação.");
      return;
    }
    const alaObj = alas.find(
      (a) =>
        String(a.id) === String(formInternacao.ala_id) ||
        normalizeSearch(a.nome) === normalizeSearch(formInternacao.ala_nome)
    );
    setSaving(true);
    try {
      let pacienteId = item.paciente_id || "";
      if (pacienteId && pacientePorId(pacienteId)) {
        await db.entities.Paciente.update(pacienteId, {
          alaId: alaObj?.id || null,
          alaNome: alaObj?.nome || formInternacao.ala_nome,
          leito: formInternacao.leito.trim() || null,
          prontuario: formInternacao.prontuario.trim() || undefined,
          foto: formInternacao.foto || undefined,
          status: "Ativo",
        });
      } else {
        const novoPaciente = await db.entities.Paciente.create({
          nome: formInternacao.paciente_nome.trim(),
          prontuario: formInternacao.prontuario.trim() || null,
          alaId: alaObj?.id || null,
          alaNome: alaObj?.nome || formInternacao.ala_nome,
          leito: formInternacao.leito.trim() || null,
          foto: formInternacao.foto || null,
          status: "Ativo",
          observacoes: `Internado via NIR (${origem === "fila" ? "Fila de Espera" : "Solicitação"}) por ${regulador.nome}.`,
          created_at: new Date().toISOString(),
        });
        pacienteId = novoPaciente?.id || "";
      }

      if (origem === "solicitacao") {
        await db.entities.NIRSolicitacao.update(item.id, {
          status: "Autorizada",
          paciente_id: pacienteId || item.paciente_id || null,
          paciente_nome: formInternacao.paciente_nome.trim(),
          ala_solicitada: alaObj?.nome || formInternacao.ala_nome,
          leito_sugerido: formInternacao.leito.trim() || null,
        });
      } else if (origem === "fila") {
        await db.entities.NIRFila.update(item.id, {
          status: "Atendido",
          paciente_id: pacienteId || item.paciente_id || null,
          paciente_nome: formInternacao.paciente_nome.trim(),
        });
      }

      await invalidateAll();
      setInternacaoTarget(null);
      toast.success(
        `Internação efetivada em ${alaObj?.nome || formInternacao.ala_nome}${
          formInternacao.leito ? ` · Leito ${formInternacao.leito}` : ""
        }!`
      );
    } catch (error) {
      toast.error(`Erro ao efetivar internação: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const concluirTransferencia = async (item) => {
    try {
      await db.entities.NIRTransferencia.update(item.id, {
        status: "Concluída",
        data_conclusao: hojeISO(),
      });
      if (item.tipo === "Interna" && item.paciente_id && item.destino) {
        const partes = String(item.destino).split("/").map((s) => s.trim());
        const alaMatch = alas.find(
          (a) =>
            normalizeSearch(a.nome) === normalizeSearch(partes[0]) ||
            normalizeSearch(item.destino).includes(normalizeSearch(a.nome))
        );
        if (alaMatch) {
          await db.entities.Paciente.update(item.paciente_id, {
            alaId: alaMatch.id,
            alaNome: alaMatch.nome,
            ...(partes[1] ? { leito: partes[1] } : {}),
          });
        }
      }
      await invalidateAll();
      toast.success("Transferência concluída e leito atualizado.");
    } catch (error) {
      toast.error(`Erro ao concluir transferência: ${error?.message || error}`);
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

  const salvarConfig = (event) => {
    event.preventDefault();
    try {
      localStorage.setItem("zorion_nir_config", JSON.stringify(config));
      toast.success("Configuração salva neste terminal.");
    } catch {
      toast.error("Não foi possível salvar a configuração.");
    }
  };

  const modalComPaciente = [
    "solicitacao",
    "fila",
    "transferencia",
    "alta",
    "externa",
  ].includes(modalType);

  return (
    <div className="min-h-screen bg-[#f6f8fb] px-4 py-6 dark:bg-slate-950 md:px-8">
      <div className="mx-auto max-w-[1400px] space-y-5">
        <header className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
              <BedDouble className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                NIR — Núcleo Interno de Regulação
              </h1>
              <p className="text-sm text-slate-500">
                {regulador.nome} · {regulador.cargo}
                {regulador.unidade ? ` · ${regulador.unidade}` : ""}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {tab === "leitos" && (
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
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRelatorioOpen(true)}
              className="gap-1.5"
            >
              <Printer className="h-4 w-4" /> Relatório
            </Button>
          </div>
        </header>

        {tab === "painel" && (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {[
                {
                  label: "Taxa de ocupação",
                  value: `${taxaOcupacao}%`,
                  icon: Gauge,
                },
                {
                  label: "Leitos livres",
                  value: leitosLivres,
                  icon: BedDouble,
                },
                {
                  label: "Fila aguardando",
                  value: filaAguardando.length,
                  icon: ListOrdered,
                },
                {
                  label: "Transferências abertas",
                  value: transferenciasPendentes.length,
                  icon: ArrowRightLeft,
                },
                {
                  label: "Altas previstas",
                  value: altasPrevistas.length,
                  icon: DoorOpen,
                },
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
                    <Icon className="h-6 w-6 text-sky-600" />
                  </Card>
                );
              })}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
                <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <ListOrdered className="h-4 w-4 text-sky-600" />
                  Fila de espera
                </h2>
                <div className="space-y-2">
                  {filaAguardando.slice(0, 8).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {item.paciente_nome ||
                            pacientePorId(item.paciente_id)?.nome ||
                            "Paciente"}
                        </p>
                        <p className="truncate text-[10px] text-slate-500">
                          {item.tipo_vaga} · {item.prioridade} ·{" "}
                          {diasDesde(item.data_entrada)} dia(s)
                        </p>
                      </div>
                      <Badge variant="outline">{item.status}</Badge>
                    </div>
                  ))}
                  {filaAguardando.length === 0 && (
                    <p className="py-6 text-center text-xs text-slate-500">
                      Nenhum paciente aguardando leito.
                    </p>
                  )}
                </div>
              </Card>

              <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
                <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <ClipboardList className="h-4 w-4 text-sky-600" />
                  Solicitações pendentes
                </h2>
                <div className="space-y-2">
                  {solicitacoesPendentes.slice(0, 8).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {item.paciente_nome ||
                            pacientePorId(item.paciente_id)?.nome ||
                            "Paciente"}
                        </p>
                        <p className="truncate text-[10px] text-slate-500">
                          {item.tipo} · {item.origem} ·{" "}
                          {fmtDate(item.data_solicitacao)}
                        </p>
                      </div>
                      <Badge variant="outline">{item.prioridade}</Badge>
                    </div>
                  ))}
                  {solicitacoesPendentes.length === 0 && (
                    <p className="py-6 text-center text-xs text-slate-500">
                      Nenhuma solicitação pendente.
                    </p>
                  )}
                </div>
              </Card>
            </div>

            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Altas previstas
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Altas acompanhadas pelo NIR para liberação de leito.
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
                {altasPrevistas.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 p-3"
                  >
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {item.paciente_nome ||
                        pacientePorId(item.paciente_id)?.nome ||
                        "Paciente"}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {item.tipo} · previsão {fmtDate(item.data_prevista)}
                    </p>
                    <p className="mt-1 line-clamp-2 text-[11px] text-slate-600 dark:text-slate-400">
                      {item.resumo || "Sem resumo."}
                    </p>
                  </div>
                ))}
                {altasPrevistas.length === 0 && (
                  <p className="py-4 text-center text-xs text-slate-500 sm:col-span-2">
                    Nenhuma alta prevista.
                  </p>
                )}
              </div>
            </Card>
          </div>
        )}

        {tab === "acolhimento" && (
          <NIRAcolhimentoTab
            pacientes={pacientes}
            alas={alas}
            regulador={regulador}
            onAfterChange={invalidateAll}
          />
        )}

        {tab === "pertences" && <TermoPertencesTab origem="NIR" />}
        {tab === "alta_segura" && <AltaSeguraTab origem="NIR" />}

        {tab === "leitos" && (
          <div className="space-y-4">
            <Card className="rounded-2xl border-slate-200/80 p-4 dark:border-slate-800">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: "Total de leitos", value: totalLeitos },
                  { label: "Ocupados", value: internados.length },
                  { label: "Bloqueados", value: bloqueiosAtivos.length },
                  { label: "Livres", value: leitosLivres },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-slate-200 p-3 text-center"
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
            </Card>

            <div className="grid gap-4 lg:grid-cols-2">
              {alas.map((ala) => {
                const ocupados = pacientesFiltrados.filter((paciente) =>
                  pacienteNaAla(paciente, ala)
                );
                const bloqueados = bloqueiosAtivos.filter(
                  (item) =>
                    String(item.ala_nome || "").trim() ===
                    String(ala.nome || "").trim()
                );
                const total = Number(ala.leitos) || 0;
                const livres = Math.max(
                  0,
                  total - ocupados.length - bloqueados.length
                );
                return (
                  <Card
                    key={ala.id}
                    className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800"
                  >
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div>
                        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                          <Building2 className="h-4 w-4 text-sky-600" />
                          {ala.nome}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {ala.descricao || "Ala de internação"}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className="border-sky-200 bg-sky-50 text-sky-700"
                      >
                        {ocupados.length}/{total} leitos
                      </Badge>
                    </div>
                    <div className="mb-3 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg border border-slate-200 p-2">
                        <p className="text-[10px] text-slate-500">Ocupados</p>
                        <p className="text-lg font-bold text-slate-900 dark:text-white">
                          {ocupados.length}
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-200 p-2">
                        <p className="text-[10px] text-slate-500">Bloqueados</p>
                        <p className="text-lg font-bold text-amber-600">
                          {bloqueados.length}
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-200 p-2">
                        <p className="text-[10px] text-slate-500">Livres</p>
                        <p className="text-lg font-bold text-emerald-600">
                          {livres}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {ocupados.map((paciente) => (
                        <span
                          key={paciente.id}
                          className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-1 text-[10px] font-semibold text-sky-800"
                          title={`${paciente.nome} · Leito ${paciente.leito || "—"}`}
                        >
                          <BedDouble className="h-3 w-3" />
                          {paciente.leito || "S/L"} · {paciente.nome}
                        </span>
                      ))}
                      {bloqueados.map((item) => (
                        <span
                          key={item.id}
                          className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800"
                          title={`${item.motivo} · ${item.observacoes || ""}`}
                        >
                          <Lock className="h-3 w-3" />
                          {item.leito} · {item.motivo}
                        </span>
                      ))}
                      {Array.from({ length: livres }).map((_, index) => (
                        <span
                          key={`livre-${index}`}
                          className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2 py-1 text-[10px] font-semibold text-slate-500"
                        >
                          <DoorOpen className="h-3 w-3" />
                          Livre
                        </span>
                      ))}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3 w-full border-sky-200 text-sky-700"
                      onClick={() => {
                        setFormBloqueio({
                          ...FORM_BLOQUEIO,
                          ala_nome: ala.nome,
                        });
                        setModalType("bloqueio");
                      }}
                    >
                      <Lock className="mr-2 h-3.5 w-3.5" />
                      Bloquear leito nesta ala
                    </Button>
                  </Card>
                );
              })}
              {alas.length === 0 && (
                <Card className="rounded-2xl border-slate-200/80 p-6 text-center text-sm text-slate-500 lg:col-span-2">
                  Nenhuma ala cadastrada. Cadastre as alas no módulo RT/Cadastros.
                </Card>
              )}
            </div>

            {bloqueiosAtivos.length > 0 && (
              <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
                <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Lock className="h-4 w-4 text-amber-600" /> Leitos bloqueados
                </h2>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ala</TableHead>
                      <TableHead>Leito</TableHead>
                      <TableHead>Motivo</TableHead>
                      <TableHead>Início</TableHead>
                      <TableHead>Fim previsto</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {bloqueiosAtivos.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="text-xs">
                          {item.ala_nome}
                        </TableCell>
                        <TableCell className="text-xs font-semibold">
                          {item.leito}
                        </TableCell>
                        <TableCell className="text-xs">{item.motivo}</TableCell>
                        <TableCell className="text-xs">
                          {fmtDate(item.data_inicio)}
                        </TableCell>
                        <TableCell className="text-xs">
                          {fmtDate(item.data_fim)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              atualizarStatus(
                                "NIRBloqueio",
                                item.id,
                                { status: "Liberado" },
                                "Leito liberado."
                              )
                            }
                          >
                            <Check className="h-3.5 w-3.5" /> Liberar
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            )}
          </div>
        )}

        {tab === "solicitacoes" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Solicitações de internação e vaga
                </h2>
                <p className="text-[11px] text-slate-500">
                  Regulação manual de entrada, prioridade e reserva de leito.
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => abrirModal("solicitacao")}
                className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" /> Nova solicitação
              </Button>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Paciente</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead>Ala sugerida</TableHead>
                  <TableHead>Prioridade</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {solicitacoes.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-xs font-semibold">
                      {item.paciente_nome ||
                        pacientePorId(item.paciente_id)?.nome ||
                        "—"}
                    </TableCell>
                    <TableCell className="text-xs">{item.tipo}</TableCell>
                    <TableCell className="text-xs">{item.origem}</TableCell>
                    <TableCell className="text-xs">
                      {item.ala_solicitada || "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{item.prioridade}</Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      {fmtDate(item.data_solicitacao)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{item.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {item.status !== "Autorizada" &&
                          item.status !== "Negada" && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  atualizarStatus(
                                    "NIRSolicitacao",
                                    item.id,
                                    { status: "Leito reservado" },
                                    "Leito reservado."
                                  )
                                }
                              >
                                Reservar
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => abrirModalInternacao("solicitacao", item)}
                                className="gap-1 bg-blue-600 text-white hover:bg-blue-700"
                                title="Autorizar e efetivar internação do paciente no leito"
                              >
                                <UserPlus className="h-3.5 w-3.5" /> Internar
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  atualizarStatus(
                                    "NIRSolicitacao",
                                    item.id,
                                    { status: "Autorizada" },
                                    "Solicitação autorizada."
                                  )
                                }
                                title="Apenas marcar como autorizada"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-rose-200 text-rose-600"
                                onClick={() =>
                                  atualizarStatus(
                                    "NIRSolicitacao",
                                    item.id,
                                    { status: "Negada" },
                                    "Solicitação negada."
                                  )
                                }
                              >
                                <XCircle className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-rose-200 text-rose-600"
                          onClick={() =>
                            excluirRegistro(
                              "NIRSolicitacao",
                              item.id,
                              "Solicitação excluída."
                            )
                          }
                        >
                          Excluir
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {solicitacoes.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="py-6 text-center text-xs text-slate-500"
                    >
                      Nenhuma solicitação registrada.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </Card>
        )}

        {tab === "fila" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Fila de espera por vaga
                </h2>
                <p className="text-[11px] text-slate-500">
                  Tempo médio de espera: {tempoMedioEspera} dia(s).
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => abrirModal("fila")}
                className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" /> Adicionar à fila
              </Button>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Paciente</TableHead>
                  <TableHead>Vaga</TableHead>
                  <TableHead>Prioridade</TableHead>
                  <TableHead>Entrada</TableHead>
                  <TableHead>Espera</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fila.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-xs font-semibold">
                      {item.paciente_nome ||
                        pacientePorId(item.paciente_id)?.nome ||
                        "—"}
                    </TableCell>
                    <TableCell className="text-xs">{item.tipo_vaga}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{item.prioridade}</Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      {fmtDate(item.data_entrada)}
                    </TableCell>
                    <TableCell className="text-xs">
                      {diasDesde(item.data_entrada)} dia(s)
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{item.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {item.status !== "Atendido" &&
                          item.status !== "Cancelado" && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  atualizarStatus(
                                    "NIRFila",
                                    item.id,
                                    { status: "Leito reservado" },
                                    "Leito reservado."
                                  )
                                }
                              >
                                Reservar
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => abrirModalInternacao("fila", item)}
                                className="gap-1 bg-blue-600 text-white hover:bg-blue-700"
                                title="Efetivar internação do paciente da fila no leito"
                              >
                                <UserPlus className="h-3.5 w-3.5" /> Internar
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  atualizarStatus(
                                    "NIRFila",
                                    item.id,
                                    { status: "Atendido" },
                                    "Paciente atendido."
                                  )
                                }
                                title="Apenas marcar como atendido"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-rose-200 text-rose-600"
                          onClick={() =>
                            excluirRegistro(
                              "NIRFila",
                              item.id,
                              "Registro excluído."
                            )
                          }
                        >
                          Excluir
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {fila.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-6 text-center text-xs text-slate-500"
                    >
                      Fila vazia.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </Card>
        )}

        {tab === "transferencias" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Transferências internas e externas
                </h2>
                <p className="text-[11px] text-slate-500">
                  Registro manual de solicitação, autorização e conclusão.
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => abrirModal("transferencia")}
                className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" /> Nova transferência
              </Button>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Paciente</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead>Destino</TableHead>
                  <TableHead>Prioridade</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transferencias.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-xs font-semibold">
                      {item.paciente_nome ||
                        pacientePorId(item.paciente_id)?.nome ||
                        "—"}
                    </TableCell>
                    <TableCell className="text-xs">{item.tipo}</TableCell>
                    <TableCell className="text-xs">{item.origem}</TableCell>
                    <TableCell className="text-xs">{item.destino}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{item.prioridade}</Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      {fmtDate(item.data_solicitacao)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{item.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {item.status === "Solicitada" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              atualizarStatus(
                                "NIRTransferencia",
                                item.id,
                                { status: "Autorizada" },
                                "Transferência autorizada."
                              )
                            }
                          >
                            Autorizar
                          </Button>
                        )}
                        {item.status !== "Concluída" &&
                          item.status !== "Negada" &&
                          item.status !== "Cancelada" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => concluirTransferencia(item)}
                              title="Concluir transferência e atualizar ala/leito do paciente"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        {item.status !== "Concluída" &&
                          item.status !== "Negada" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="border-rose-200 text-rose-600"
                              onClick={() =>
                                atualizarStatus(
                                  "NIRTransferencia",
                                  item.id,
                                  { status: "Negada" },
                                  "Transferência negada."
                                )
                              }
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-rose-200 text-rose-600"
                          onClick={() =>
                            excluirRegistro(
                              "NIRTransferencia",
                              item.id,
                              "Transferência excluída."
                            )
                          }
                        >
                          Excluir
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {transferencias.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="py-6 text-center text-xs text-slate-500"
                    >
                      Nenhuma transferência registrada.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </Card>
        )}

        {tab === "altas" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Altas e liberação de leito
                </h2>
                <p className="text-[11px] text-slate-500">
                  Ao concluir a alta, o paciente é marcado como “Alta” e o leito
                  é liberado.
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
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Paciente</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Previsão</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Resumo</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {altas.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-xs font-semibold">
                      {item.paciente_nome ||
                        pacientePorId(item.paciente_id)?.nome ||
                        "—"}
                    </TableCell>
                    <TableCell className="text-xs">{item.tipo}</TableCell>
                    <TableCell className="text-xs">
                      {fmtDate(item.data_prevista)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{item.status}</Badge>
                    </TableCell>
                    <TableCell className="max-w-[280px] truncate text-xs">
                      {item.resumo || "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {item.status === "Prevista" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              atualizarStatus(
                                "NIRAlta",
                                item.id,
                                { status: "Confirmada" },
                                "Alta confirmada."
                              )
                            }
                          >
                            Confirmar
                          </Button>
                        )}
                        {item.status !== "Concluída" &&
                          item.status !== "Cancelada" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => concluirAlta(item)}
                            >
                              <Check className="h-3.5 w-3.5" /> Concluir
                            </Button>
                          )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-rose-200 text-rose-600"
                          onClick={() =>
                            excluirRegistro("NIRAlta", item.id, "Alta excluída.")
                          }
                        >
                          Excluir
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {altas.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="py-6 text-center text-xs text-slate-500"
                    >
                      Nenhuma alta registrada.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </Card>
        )}

        {tab === "externa" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Regulação externa
                </h2>
                <p className="text-[11px] text-slate-500">
                  Solicitações de vaga, recebimento e contato com a central de
                  regulação — registro manual.
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => abrirModal("externa")}
                className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" /> Novo registro
              </Button>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Paciente</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Destino / Origem</TableHead>
                  <TableHead>Prioridade</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {externa.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-xs font-semibold">
                      {item.paciente_nome ||
                        pacientePorId(item.paciente_id)?.nome ||
                        "—"}
                    </TableCell>
                    <TableCell className="text-xs">{item.tipo}</TableCell>
                    <TableCell className="text-xs">
                      {item.destino || item.origem || "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{item.prioridade}</Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      {fmtDate(item.data_solicitacao)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{item.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {item.status !== "Concluída" &&
                          item.status !== "Negada" && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  atualizarStatus(
                                    "NIRRegulacaoExterna",
                                    item.id,
                                    { status: "Vaga confirmada" },
                                    "Vaga confirmada."
                                  )
                                }
                              >
                                <Check className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-rose-200 text-rose-600"
                                onClick={() =>
                                  atualizarStatus(
                                    "NIRRegulacaoExterna",
                                    item.id,
                                    { status: "Negada" },
                                    "Regulação negada."
                                  )
                                }
                              >
                                <XCircle className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-rose-200 text-rose-600"
                          onClick={() =>
                            excluirRegistro(
                              "NIRRegulacaoExterna",
                              item.id,
                              "Registro excluído."
                            )
                          }
                        >
                          Excluir
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {externa.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-6 text-center text-xs text-slate-500"
                    >
                      Nenhum registro de regulação externa.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </Card>
        )}

        {tab === "indicadores" && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: "Taxa de ocupação", value: `${taxaOcupacao}%` },
                { label: "Leitos livres", value: leitosLivres },
                { label: "Leitos bloqueados", value: bloqueiosAtivos.length },
                { label: "Tempo médio de espera", value: `${tempoMedioEspera} d` },
                {
                  label: "Solicitações abertas",
                  value: solicitacoesPendentes.length,
                },
                { label: "Fila aguardando", value: filaAguardando.length },
                {
                  label: "Transferências abertas",
                  value: transferenciasPendentes.length,
                },
                { label: "Regulação externa aberta", value: externaPendente.length },
              ].map((card) => (
                <Card
                  key={card.label}
                  className="rounded-2xl border-slate-200/80 p-4 dark:border-slate-800"
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {card.label}
                  </p>
                  <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                    {card.value}
                  </p>
                </Card>
              ))}
            </div>

            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <TrendingUp className="h-4 w-4 text-sky-600" /> Ocupação por ala
              </h2>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ala</TableHead>
                    <TableHead>Leitos</TableHead>
                    <TableHead>Ocupados</TableHead>
                    <TableHead>Bloqueados</TableHead>
                    <TableHead>Livres</TableHead>
                    <TableHead>Ocupação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {alas.map((ala) => {
                    const ocupados = internados.filter((paciente) =>
                      pacienteNaAla(paciente, ala)
                    ).length;
                    const bloqueados = bloqueiosAtivos.filter(
                      (item) =>
                        String(item.ala_nome || "").trim() ===
                        String(ala.nome || "").trim()
                    ).length;
                    const total = Number(ala.leitos) || 0;
                    const livres = Math.max(0, total - ocupados - bloqueados);
                    const pct = total
                      ? Math.round((ocupados / total) * 100)
                      : 0;
                    return (
                      <TableRow key={ala.id}>
                        <TableCell className="text-xs font-semibold">
                          {ala.nome}
                        </TableCell>
                        <TableCell className="text-xs">{total}</TableCell>
                        <TableCell className="text-xs">{ocupados}</TableCell>
                        <TableCell className="text-xs">{bloqueados}</TableCell>
                        <TableCell className="text-xs">{livres}</TableCell>
                        <TableCell className="text-xs">{pct}%</TableCell>
                      </TableRow>
                    );
                  })}
                  {alas.length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="py-6 text-center text-xs text-slate-500"
                      >
                        Nenhuma ala cadastrada.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </Card>
          </div>
        )}

        {tab === "configuracao" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-sky-600" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Configuração do NIR
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              O nome e o cargo vêm do cadastro do funcionário no RH. Ajuste aqui
              apenas se necessário neste terminal.
            </p>
            <form onSubmit={salvarConfig} className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">
                  Nome do regulador
                </Label>
                <Input
                  value={config.nome}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, nome: e.target.value }))
                  }
                  placeholder={usuario.nome || "Regulador"}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Cargo</Label>
                <Input
                  value={config.cargo}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, cargo: e.target.value }))
                  }
                  placeholder="Regulador"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs font-semibold">Unidade</Label>
                <Input
                  value={config.unidade}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, unidade: e.target.value }))
                  }
                  placeholder="Unidade / hospital"
                  className="h-9 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <Button
                  type="submit"
                  className="bg-blue-600 text-white hover:bg-blue-700"
                >
                  Salvar configuração
                </Button>
              </div>
            </form>

            <div className="mt-6 rounded-xl border border-slate-200 p-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
              <p className="font-bold text-slate-800 dark:text-slate-100">
                Sobre o módulo
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                <li>Mapa de leitos com ocupação, bloqueios e leitos livres.</li>
                <li>Solicitações de internação e reserva de leito.</li>
                <li>Fila de espera por tipo de vaga e prioridade.</li>
                <li>Transferências internas e externas com histórico.</li>
                <li>Altas com liberação automática do leito ao concluir.</li>
                <li>Regulação externa com registro manual de contato e vaga.</li>
                <li>Indicadores de ocupação, espera e pendências.</li>
              </ul>
            </div>
          </Card>
        )}

        <Dialog
          open={Boolean(modalType)}
          onOpenChange={(open) => !open && setModalType(null)}
        >
          <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
            <DialogHeader>
              <DialogTitle className="text-base">
                {modalType === "solicitacao" && "Nova solicitação de vaga"}
                {modalType === "fila" && "Adicionar à fila de espera"}
                {modalType === "transferencia" && "Nova transferência"}
                {modalType === "alta" && "Nova alta prevista"}
                {modalType === "bloqueio" && "Bloquear leito"}
                {modalType === "externa" && "Novo registro de regulação externa"}
              </DialogTitle>
              <DialogDescription className="text-xs">
                O registro será vinculado ao paciente selecionado e ao regulador
                logado.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={salvar} className="space-y-4">
              {modalComPaciente && (
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <Label className="text-xs font-bold text-slate-800">
                    Paciente
                  </Label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={buscaPacienteModal}
                      onChange={(e) => setBuscaPacienteModal(e.target.value)}
                      placeholder="Filtrar paciente internado por nome, prontuário ou ala..."
                      className="h-8 bg-white pl-8 text-xs"
                    />
                  </div>
                  <Select
                    value={
                      activeModalPacienteId
                        ? String(activeModalPacienteId)
                        : ["solicitacao", "fila", "externa"].includes(modalType)
                        ? "__novo__"
                        : ""
                    }
                    onValueChange={preencherPaciente}
                  >
                    <SelectTrigger className="h-9 bg-white text-xs">
                      <SelectValue placeholder="Selecione o paciente" />
                    </SelectTrigger>
                    <SelectContent className="max-h-64">
                      {["solicitacao", "fila", "externa"].includes(modalType) && (
                        <SelectItem value="__novo__">
                          + Paciente novo / ainda não internado (digitar nome abaixo)
                        </SelectItem>
                      )}
                      {pacientesModalFiltrados.map((paciente) => (
                        <SelectItem key={paciente.id} value={String(paciente.id)}>
                          {paciente.nome} · {paciente.alaNome || "sem ala"} /{" "}
                          {paciente.leito || "s/leito"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {["solicitacao", "fila", "externa"].includes(modalType) &&
                    !activeModalPacienteId && (
                      <div className="space-y-1 pt-1">
                        <Label className="text-[11px] font-semibold text-blue-700">
                          Nome do paciente (ainda não internado)
                        </Label>
                        <Input
                          value={
                            modalType === "solicitacao"
                              ? formSolicitacao.paciente_nome
                              : modalType === "fila"
                              ? formFila.paciente_nome
                              : formExterna.paciente_nome
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            if (modalType === "solicitacao") {
                              setFormSolicitacao((prev) => ({
                                ...prev,
                                paciente_nome: val,
                              }));
                            } else if (modalType === "fila") {
                              setFormFila((prev) => ({
                                ...prev,
                                paciente_nome: val,
                              }));
                            } else if (modalType === "externa") {
                              setFormExterna((prev) => ({
                                ...prev,
                                paciente_nome: val,
                              }));
                            }
                          }}
                          placeholder="Digite o nome completo do paciente..."
                          className="h-9 bg-white text-xs"
                        />
                      </div>
                    )}
                </div>
              )}

              {modalType === "solicitacao" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Tipo</Label>
                    <Select
                      value={formSolicitacao.tipo}
                      onValueChange={(value) =>
                        setFormSolicitacao((prev) => ({ ...prev, tipo: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TIPOS_SOLICITACAO.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Origem</Label>
                    <Select
                      value={formSolicitacao.origem}
                      onValueChange={(value) =>
                        setFormSolicitacao((prev) => ({
                          ...prev,
                          origem: value,
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ORIGENS.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Prioridade</Label>
                    <Select
                      value={formSolicitacao.prioridade}
                      onValueChange={(value) =>
                        setFormSolicitacao((prev) => ({
                          ...prev,
                          prioridade: value,
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PRIORIDADES.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Status</Label>
                    <Select
                      value={formSolicitacao.status}
                      onValueChange={(value) =>
                        setFormSolicitacao((prev) => ({
                          ...prev,
                          status: value,
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SOLICITACAO_STATUS.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Ala sugerida</Label>
                    <Select
                      value={formSolicitacao.ala_solicitada}
                      onValueChange={(value) =>
                        setFormSolicitacao((prev) => ({
                          ...prev,
                          ala_solicitada: value,
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Selecione a ala" />
                      </SelectTrigger>
                      <SelectContent>
                        {alas.map((ala) => (
                          <SelectItem key={ala.id} value={ala.nome}>
                            {ala.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Leito sugerido</Label>
                    <Input
                      value={formSolicitacao.leito_sugerido}
                      onChange={(e) =>
                        setFormSolicitacao((prev) => ({
                          ...prev,
                          leito_sugerido: e.target.value,
                        }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Especialidade / motivo clínico</Label>
                    <Input
                      value={formSolicitacao.especialidade}
                      onChange={(e) =>
                        setFormSolicitacao((prev) => ({
                          ...prev,
                          especialidade: e.target.value,
                        }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Observações</Label>
                    <Textarea
                      value={formSolicitacao.observacoes}
                      onChange={(e) =>
                        setFormSolicitacao((prev) => ({
                          ...prev,
                          observacoes: e.target.value,
                        }))
                      }
                      rows={2}
                      className="text-xs"
                    />
                  </div>
                </div>
              )}

              {modalType === "fila" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Tipo de vaga</Label>
                    <Select
                      value={formFila.tipo_vaga}
                      onValueChange={(value) =>
                        setFormFila((prev) => ({ ...prev, tipo_vaga: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TIPOS_VAGA.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Prioridade</Label>
                    <Select
                      value={formFila.prioridade}
                      onValueChange={(value) =>
                        setFormFila((prev) => ({ ...prev, prioridade: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PRIORIDADES.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Status</Label>
                    <Select
                      value={formFila.status}
                      onValueChange={(value) =>
                        setFormFila((prev) => ({ ...prev, status: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {FILA_STATUS.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Data de entrada</Label>
                    <Input
                      type="date"
                      value={formFila.data_entrada}
                      onChange={(e) =>
                        setFormFila((prev) => ({
                          ...prev,
                          data_entrada: e.target.value,
                        }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Observações</Label>
                    <Textarea
                      value={formFila.observacoes}
                      onChange={(e) =>
                        setFormFila((prev) => ({
                          ...prev,
                          observacoes: e.target.value,
                        }))
                      }
                      rows={2}
                      className="text-xs"
                    />
                  </div>
                </div>
              )}

              {modalType === "transferencia" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Tipo</Label>
                    <Select
                      value={formTransferencia.tipo}
                      onValueChange={(value) =>
                        setFormTransferencia((prev) => ({
                          ...prev,
                          tipo: value,
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TIPOS_TRANSFERENCIA.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Prioridade</Label>
                    <Select
                      value={formTransferencia.prioridade}
                      onValueChange={(value) =>
                        setFormTransferencia((prev) => ({
                          ...prev,
                          prioridade: value,
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PRIORIDADES.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Destino</Label>
                    <Input
                      value={formTransferencia.destino}
                      onChange={(e) =>
                        setFormTransferencia((prev) => ({
                          ...prev,
                          destino: e.target.value,
                        }))
                      }
                      placeholder="Ala, leito ou hospital"
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Status</Label>
                    <Select
                      value={formTransferencia.status}
                      onValueChange={(value) =>
                        setFormTransferencia((prev) => ({
                          ...prev,
                          status: value,
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TRANSFERENCIA_STATUS.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Motivo</Label>
                    <Textarea
                      value={formTransferencia.motivo}
                      onChange={(e) =>
                        setFormTransferencia((prev) => ({
                          ...prev,
                          motivo: e.target.value,
                        }))
                      }
                      rows={2}
                      className="text-xs"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Observações</Label>
                    <Textarea
                      value={formTransferencia.observacoes}
                      onChange={(e) =>
                        setFormTransferencia((prev) => ({
                          ...prev,
                          observacoes: e.target.value,
                        }))
                      }
                      rows={2}
                      className="text-xs"
                    />
                  </div>
                </div>
              )}

              {modalType === "alta" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Tipo</Label>
                    <Select
                      value={formAlta.tipo}
                      onValueChange={(value) =>
                        setFormAlta((prev) => ({ ...prev, tipo: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TIPOS_ALTA.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Data prevista</Label>
                    <Input
                      type="date"
                      value={formAlta.data_prevista}
                      onChange={(e) =>
                        setFormAlta((prev) => ({
                          ...prev,
                          data_prevista: e.target.value,
                        }))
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
                        {ALTA_STATUS.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Resumo</Label>
                    <Textarea
                      value={formAlta.resumo}
                      onChange={(e) =>
                        setFormAlta((prev) => ({
                          ...prev,
                          resumo: e.target.value,
                        }))
                      }
                      rows={3}
                      className="text-xs"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Observações</Label>
                    <Textarea
                      value={formAlta.observacoes}
                      onChange={(e) =>
                        setFormAlta((prev) => ({
                          ...prev,
                          observacoes: e.target.value,
                        }))
                      }
                      rows={2}
                      className="text-xs"
                    />
                  </div>
                </div>
              )}

              {modalType === "bloqueio" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Ala</Label>
                    <Select
                      value={formBloqueio.ala_nome}
                      onValueChange={(value) =>
                        setFormBloqueio((prev) => ({
                          ...prev,
                          ala_nome: value,
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Selecione a ala" />
                      </SelectTrigger>
                      <SelectContent>
                        {alas.map((ala) => (
                          <SelectItem key={ala.id} value={ala.nome}>
                            {ala.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Leito</Label>
                    <Input
                      value={formBloqueio.leito}
                      onChange={(e) =>
                        setFormBloqueio((prev) => ({
                          ...prev,
                          leito: e.target.value,
                        }))
                      }
                      placeholder="Número / identificação"
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Motivo</Label>
                    <Select
                      value={formBloqueio.motivo}
                      onValueChange={(value) =>
                        setFormBloqueio((prev) => ({ ...prev, motivo: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {MOTIVOS_BLOQUEIO.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Fim previsto</Label>
                    <Input
                      type="date"
                      value={formBloqueio.data_fim}
                      onChange={(e) =>
                        setFormBloqueio((prev) => ({
                          ...prev,
                          data_fim: e.target.value,
                        }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Observações</Label>
                    <Textarea
                      value={formBloqueio.observacoes}
                      onChange={(e) =>
                        setFormBloqueio((prev) => ({
                          ...prev,
                          observacoes: e.target.value,
                        }))
                      }
                      rows={2}
                      className="text-xs"
                    />
                  </div>
                </div>
              )}

              {modalType === "externa" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Tipo</Label>
                    <Select
                      value={formExterna.tipo}
                      onValueChange={(value) =>
                        setFormExterna((prev) => ({ ...prev, tipo: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TIPOS_EXTERNA.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Prioridade</Label>
                    <Select
                      value={formExterna.prioridade}
                      onValueChange={(value) =>
                        setFormExterna((prev) => ({
                          ...prev,
                          prioridade: value,
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PRIORIDADES.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Destino / unidade</Label>
                    <Input
                      value={formExterna.destino}
                      onChange={(e) =>
                        setFormExterna((prev) => ({
                          ...prev,
                          destino: e.target.value,
                        }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Origem</Label>
                    <Input
                      value={formExterna.origem}
                      onChange={(e) =>
                        setFormExterna((prev) => ({
                          ...prev,
                          origem: e.target.value,
                        }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Status</Label>
                    <Select
                      value={formExterna.status}
                      onValueChange={(value) =>
                        setFormExterna((prev) => ({ ...prev, status: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {EXTERNA_STATUS.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Justificativa / contato</Label>
                    <Textarea
                      value={formExterna.justificativa}
                      onChange={(e) =>
                        setFormExterna((prev) => ({
                          ...prev,
                          justificativa: e.target.value,
                        }))
                      }
                      rows={3}
                      className="text-xs"
                    />
                  </div>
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

        {/* Modal Efetivar Internação (NIR -> Paciente no Leito) */}
        <Dialog
          open={Boolean(internacaoTarget)}
          onOpenChange={(open) => !open && setInternacaoTarget(null)}
        >
          <DialogContent className="max-w-md rounded-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
                <UserPlus className="h-5 w-5 text-blue-600" />
                Efetivar Internação no Leito
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Confirme a ala e o leito. O paciente será admitido automaticamente no mapa de leitos e nos módulos clínicos.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={efetivarInternacao} className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Nome do paciente</Label>
                <Input
                  value={formInternacao.paciente_nome}
                  onChange={(e) =>
                    setFormInternacao((prev) => ({
                      ...prev,
                      paciente_nome: e.target.value,
                    }))
                  }
                  placeholder="Nome completo do paciente"
                  className="h-9 text-xs"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Prontuário</Label>
                  <Input
                    value={formInternacao.prontuario}
                    onChange={(e) =>
                      setFormInternacao((prev) => ({
                        ...prev,
                        prontuario: e.target.value,
                      }))
                    }
                    placeholder="Nº do prontuário"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Leito</Label>
                  <Input
                    value={formInternacao.leito}
                    onChange={(e) =>
                      setFormInternacao((prev) => ({
                        ...prev,
                        leito: e.target.value,
                      }))
                    }
                    placeholder="Ex: 04, A-12"
                    className="h-9 text-xs"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Ala de destino</Label>
                <Select
                  value={formInternacao.ala_nome}
                  onValueChange={(val) => {
                    const found = alas.find((a) => a.nome === val);
                    setFormInternacao((prev) => ({
                      ...prev,
                      ala_id: found?.id ? String(found.id) : "",
                      ala_nome: val,
                    }));
                  }}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Selecione a ala" />
                  </SelectTrigger>
                  <SelectContent>
                    {alas.map((ala) => (
                      <SelectItem key={ala.id} value={ala.nome}>
                        {ala.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <PacienteFotoCapture
                compact
                value={formInternacao.foto || ""}
                onChange={(val) =>
                  setFormInternacao((prev) => ({ ...prev, foto: val }))
                }
                label="Foto do Paciente (exibida no ZORION Sentinela)"
              />
              <DialogFooter className="pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setInternacaoTarget(null)}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                  className="bg-blue-600 text-white hover:bg-blue-700"
                >
                  {saving ? "Internando..." : "Confirmar Internação"}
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
                #nir-relatorio-print, #nir-relatorio-print * { visibility: visible !important; }
                #nir-relatorio-print {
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
                  Relatório do NIR (A4)
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Ocupação, fila, transferências e altas do momento.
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
                return (
                  <div
                    id="nir-relatorio-print"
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
                          NIR
                        </span>
                        <p className="mt-1.5 text-xs font-mono font-bold">
                          {new Date().toLocaleDateString("pt-BR")}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs sm:grid-cols-4">
                      <div>
                        <span className="block text-[9.5px] font-bold uppercase text-slate-500">
                          Total de leitos
                        </span>
                        <strong className="text-sm font-black">{totalLeitos}</strong>
                      </div>
                      <div>
                        <span className="block text-[9.5px] font-bold uppercase text-slate-500">
                          Ocupados
                        </span>
                        <strong className="text-sm font-black">{internados.length}</strong>
                      </div>
                      <div>
                        <span className="block text-[9.5px] font-bold uppercase text-slate-500">
                          Bloqueados
                        </span>
                        <strong className="text-sm font-black">{bloqueiosAtivos.length}</strong>
                      </div>
                      <div>
                        <span className="block text-[9.5px] font-bold uppercase text-slate-500">
                          Ocupação
                        </span>
                        <strong className="text-sm font-black">{taxaOcupacao}%</strong>
                      </div>
                    </div>

                    <div className="space-y-3 text-xs">
                      <div className="space-y-1.5 rounded-lg border border-slate-300 p-3">
                        <h3 className="border-b border-slate-200 pb-1 text-[11px] font-black uppercase">
                          Ocupação por ala
                        </h3>
                        <table className="w-full text-left">
                          <thead>
                            <tr className="text-[9.5px] uppercase text-slate-500">
                              <th className="py-1">Ala</th>
                              <th>Leitos</th>
                              <th>Ocupados</th>
                              <th>Bloqueados</th>
                              <th>Livres</th>
                              <th>Ocupação</th>
                            </tr>
                          </thead>
                          <tbody>
                            {alas.map((ala) => {
                              const ocupados = internados.filter((paciente) =>
                                pacienteNaAla(paciente, ala)
                              ).length;
                              const bloqueados = bloqueiosAtivos.filter(
                                (item) =>
                                  String(item.ala_nome || "").trim() ===
                                  String(ala.nome || "").trim()
                              ).length;
                              const total = Number(ala.leitos) || 0;
                              const livres = Math.max(
                                0,
                                total - ocupados - bloqueados
                              );
                              const pct = total
                                ? Math.round((ocupados / total) * 100)
                                : 0;
                              return (
                                <tr key={ala.id} className="border-t border-slate-100">
                                  <td className="py-1 font-semibold">{ala.nome}</td>
                                  <td>{total}</td>
                                  <td>{ocupados}</td>
                                  <td>{bloqueados}</td>
                                  <td>{livres}</td>
                                  <td>{pct}%</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <div className="space-y-1.5 rounded-lg border border-slate-300 p-3">
                        <h3 className="border-b border-slate-200 pb-1 text-[11px] font-black uppercase">
                          Fila de espera ({filaAguardando.length})
                        </h3>
                        {filaAguardando.length === 0 ? (
                          <p className="italic text-slate-500">Fila vazia.</p>
                        ) : (
                          <ul className="list-disc space-y-1 pl-4">
                            {filaAguardando.map((item) => (
                              <li key={item.id}>
                                <strong>{item.paciente_nome || "Paciente"}</strong> ·{" "}
                                {item.tipo_vaga} · {item.prioridade} ·{" "}
                                {diasDesde(item.data_entrada)} dia(s)
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="space-y-1.5 rounded-lg border border-slate-300 p-3">
                        <h3 className="border-b border-slate-200 pb-1 text-[11px] font-black uppercase">
                          Transferências abertas ({transferenciasPendentes.length})
                        </h3>
                        {transferenciasPendentes.length === 0 ? (
                          <p className="italic text-slate-500">
                            Nenhuma transferência aberta.
                          </p>
                        ) : (
                          <ul className="list-disc space-y-1 pl-4">
                            {transferenciasPendentes.map((item) => (
                              <li key={item.id}>
                                <strong>{item.paciente_nome || "Paciente"}</strong> ·{" "}
                                {item.tipo} · {item.destino} · {item.status}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="space-y-1.5 rounded-lg border border-slate-300 p-3">
                        <h3 className="border-b border-slate-200 pb-1 text-[11px] font-black uppercase">
                          Altas previstas ({altasPrevistas.length})
                        </h3>
                        {altasPrevistas.length === 0 ? (
                          <p className="italic text-slate-500">
                            Nenhuma alta prevista.
                          </p>
                        ) : (
                          <ul className="list-disc space-y-1 pl-4">
                            {altasPrevistas.map((item) => (
                              <li key={item.id}>
                                <strong>{item.paciente_nome || "Paciente"}</strong> ·{" "}
                                {item.tipo} · previsão{" "}
                                {fmtDate(item.data_prevista)} · {item.status}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-center pt-10 text-center">
                      <div className="w-72 border-t-2 border-slate-900 pt-2">
                        <p className="text-xs font-black uppercase text-slate-950">
                          {regulador.nome}
                        </p>
                        <p className="text-[11px] font-bold text-slate-700">
                          {regulador.cargo}
                          {regulador.conselho ? ` · ${regulador.conselho}` : ""}
                        </p>
                        <p className="mt-1 text-[9.5px] uppercase text-slate-500">
                          Assinatura — Núcleo Interno de Regulação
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
