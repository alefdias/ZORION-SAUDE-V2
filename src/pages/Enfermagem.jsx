import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/db";
import { getActiveUser } from "@/utils/authUtils";
import { normalizeSearch } from "@/utils/searchUtils";
import {
  alertasDoSinal,
  calcularBalanco,
  numeroOuNaN,
  ultimoSinal,
} from "@/utils/enfermagemUtils";
import {
  getDoseForHora,
  safeParseHorarios,
} from "@/utils/prescricaoUtils";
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
  Check,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Droplets,
  FileText,
  HeartPulse,
  Pill,
  RotateCcw,
  Search,
  SendHorizontal,
  Settings,
  Thermometer,
  Upload,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { FolhaAprazamentoEnfermagem } from "@/components/enfermagem/FolhaAprazamentoEnfermagem";
import MemorandoAltaFarmaciaModal from "@/components/enfermagem/MemorandoAltaFarmaciaModal";
import MemorandosEnfermagemTab from "@/components/enfermagem/MemorandosEnfermagemTab";
import SentinelaGestaoTab from "@/components/shared/SentinelaGestaoTab";
import ProtocoloContencaoTab from "@/components/shared/ProtocoloContencaoTab";
import AltasProgramadasBanner from "@/components/shared/AltasProgramadasBanner";
import { isPrescricaoRecemAlterada } from "@/utils/prescricaoSegurancaUtils";
import {
  getReceitaHeaderConfig,
  saveReceitaHeaderConfig,
  resetReceitaHeaderConfig,
  getReceitaLogoSrc,
} from "@/utils/receitaConfig";

const TABS = [
  { id: "painel", label: "Painel", icon: Activity },
  { id: "pacientes", label: "Pacientes", icon: Users },
  { id: "medicacoes", label: "Medicações", icon: Pill },
  { id: "aprazamento", label: "Folha de Aprazamento", icon: ClipboardList },
  { id: "sinais", label: "Sinais Vitais", icon: HeartPulse },
  { id: "balanco", label: "Balanço Hídrico", icon: Droplets },
  { id: "cuidados", label: "Cuidados", icon: ClipboardCheck },
  { id: "anotacoes", label: "Anotações", icon: FileText },
  { id: "plantao", label: "Passagem de Plantão", icon: SendHorizontal },
  { id: "memorandos", label: "Memorandos", icon: FileText },
  { id: "configuracao", label: "Configuração", icon: Settings },
];

const CATEGORIAS_BALANCO = {
  entrada: ["Soro Venoso", "Dieta Oral", "Dieta Enteral", "Medicamentos"],
  saida: ["Diurese", "Dreno", "Vômito", "Evacuação"],
};

const FREQUENCIAS_CUIDADO = [
  "2/2h",
  "4/4h",
  "6/6h",
  "8/8h",
  "12/12h",
  "1x ao dia",
  "Se necessário",
];

const TURNOS = ["Diurno", "Noturno"];

function hojeISO() {
  return new Date().toISOString().slice(0, 10);
}

function agoraHora() {
  return new Date().toTimeString().slice(0, 5);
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

function horariosDaPrescricao(prescricao) {
  const parsed = safeParseHorarios(prescricao.horarios);
  if (parsed.length > 0) {
    return parsed
      .map((item) => ({
        hora: item.hora,
        dose:
          item.dose !== undefined &&
          item.dose !== null &&
          String(item.dose).trim() !== ""
            ? numeroOuNaN(item.dose)
            : getDoseForHora(prescricao.horarios, item.hora),
      }))
      .filter((item) => item.hora);
  }

  const horarios = ["06:00", "08:00", "14:00", "22:00"]
    .map((hora) => ({
      hora,
      dose: Number(prescricao[`dose${hora.slice(0, 2)}`]) || 0,
    }))
    .filter((item) => item.dose > 0);

  if (horarios.length === 0 && prescricao.horarios) {
    return String(prescricao.horarios)
      .split(",")
      .map((hora) => hora.trim())
      .filter(Boolean)
      .map((hora) => ({ hora, dose: 0 }));
  }
  return horarios;
}

export default function Enfermagem() {
  const queryClient = useQueryClient();
  const usuario = useMemo(() => getActiveUser() || {}, []);
  const perfil = String(usuario.perfil || usuario.cargo || "").toLowerCase();
  const isEnfermeiro = perfil.includes("enfermeir");
  const podeCriarCuidado =
    isEnfermeiro || perfil.includes("administrador") || perfil.includes("admin");
  const profissional = {
    nome: usuario.nome || "Enfermagem",
    coren: usuario.coren || "",
    cargo: isEnfermeiro ? "Enfermeiro" : "Técnico de Enfermagem",
  };

  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const validTab = TABS.some((item) => item.id === tabParam) ? tabParam : "painel";
  const [tab, setTabState] = useState(validTab);
  const setTab = (nextTab) => {
    setTabState(nextTab);
    setSearchParams({ tab: nextTab }, { replace: true });
  };

  useEffect(() => {
    if (tabParam && TABS.some((item) => item.id === tabParam)) {
      setTabState(tabParam);
    }
  }, [tabParam]);

  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [busca, setBusca] = useState("");
  const [saving, setSaving] = useState(false);
  const [memoAltaModal, setMemoAltaModal] = useState(null);
  const [configFolha, setConfigFolha] = useState(() => getReceitaHeaderConfig());
  const [configFolhaVersion, setConfigFolhaVersion] = useState(0);

  const handleUploadLogoFolha = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("A imagem deve ter no máximo 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setConfigFolha((prev) => ({ ...prev, logoDataUrl: String(reader.result || "") }));
      toast.success("Novo símbolo carregado! Clique em Salvar Configurações para aplicar.");
    };
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const handleSalvarConfigFolha = (e) => {
    e?.preventDefault?.();
    const saved = saveReceitaHeaderConfig(configFolha);
    setConfigFolha(saved);
    setConfigFolhaVersion((v) => v + 1);
    toast.success("Configurações do cabeçalho da Folha de Aprazamento salvas!");
  };

  const handleRestaurarConfigFolha = () => {
    const restored = resetReceitaHeaderConfig();
    setConfigFolha(restored);
    setConfigFolhaVersion((v) => v + 1);
    toast.success("Cabeçalho restaurado para o padrão oficial do CAIS Clemente Ferreira.");
  };

  const [medModal, setMedModal] = useState(null);
  const [medForm, setMedForm] = useState({
    status: "administrado",
    horario: agoraHora(),
    motivo: "",
    lote: "",
    observacoes: "",
  });

  const [vitalForm, setVitalForm] = useState({
    pressao_arterial: "",
    frequencia_cardiaca: "",
    frequencia_respiratoria: "",
    temperatura: "",
    saturacao_o2: "",
    glicemia_capilar: "",
    dor_eva: "",
    observacao: "",
  });

  const [balancoForm, setBalancoForm] = useState({
    tipo: "entrada",
    categoria: "Soro Venoso",
    volume_ml: "",
    observacao: "",
  });

  const [cuidadoForm, setCuidadoForm] = useState({
    descricao_cuidado: "",
    frequencia: "4/4h",
    horarios: "08:00,12:00,16:00,20:00",
    data_inicio: hojeISO(),
    data_fim: "",
  });

  const [anotacaoForm, setAnotacaoForm] = useState({
    tipo: "Anotação de Enfermagem",
    texto: "",
  });

  const [passagemForm, setPassagemForm] = useState({
    ala_id: "",
    turno: "Diurno",
    resumo_geral: "",
    intercorrencias: "",
    altas_transferencias: "",
    obitos: "",
    data_plantao: hojeISO(),
  });

  const { data: pacientes = [] } = useQuery({
    queryKey: ["enf-pacientes"],
    queryFn: () => db.entities.Paciente.list("nome"),
    refetchInterval: 15000,
  });

  const { data: alas = [] } = useQuery({
    queryKey: ["enf-alas"],
    queryFn: () => db.entities.Ala.list("nome"),
  });

  const { data: prescricoes = [] } = useQuery({
    queryKey: ["enf-prescricoes"],
    queryFn: () => db.entities.PrescricaoPaciente.list(),
    refetchInterval: 15000,
  });

  const { data: checagens = [] } = useQuery({
    queryKey: ["enf-checagens"],
    queryFn: () => db.entities.EnfermagemChecagem.list("-created_at"),
    refetchInterval: 10000,
  });

  const { data: sinais = [] } = useQuery({
    queryKey: ["enf-sinais"],
    queryFn: () => db.entities.EnfermagemSinalVital.list("-data_hora"),
    refetchInterval: 15000,
  });

  const { data: altasMedicasRaw = [] } = useQuery({
    queryKey: ["enf-altas-medicas"],
    queryFn: async () => {
      try {
        const list = await db.entities.NIRAlta.list();
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    },
    refetchInterval: 8000,
  });

  const altasMedicasPendentes = useMemo(
    () =>
      (altasMedicasRaw || [])
        .filter(
          (a) =>
            !a.deleted_at &&
            (a.status === "Confirmada" || a.status === "Prevista")
        )
        .sort((a, b) =>
          String(b.created_at || "").localeCompare(String(a.created_at || ""))
        ),
    [altasMedicasRaw]
  );

  const { data: balancos = [] } = useQuery({
    queryKey: ["enf-balancos"],
    queryFn: () => db.entities.EnfermagemBalancoHidrico.list("-data_hora"),
    refetchInterval: 15000,
  });

  const { data: cuidados = [] } = useQuery({
    queryKey: ["enf-cuidados"],
    queryFn: () => db.entities.EnfermagemPrescricaoCuidado.list("-created_at"),
    refetchInterval: 15000,
  });

  const { data: checagensCuidado = [] } = useQuery({
    queryKey: ["enf-checagens-cuidado"],
    queryFn: () => db.entities.EnfermagemChecagemCuidado.list("-data_hora"),
    refetchInterval: 10000,
  });

  const { data: anotacoes = [] } = useQuery({
    queryKey: ["enf-anotacoes"],
    queryFn: () => db.entities.EnfermagemAnotacao.list("-data_hora"),
    refetchInterval: 15000,
  });

  const { data: passagens = [] } = useQuery({
    queryKey: ["enf-passagens"],
    queryFn: () => db.entities.EnfermagemPassagemPlantao.list("-data_plantao"),
    refetchInterval: 15000,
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

  const pacienteSelecionado = useMemo(() => {
    return (
      pacientesAtivos.find(
        (paciente) => String(paciente.id) === String(selectedPatientId)
      ) || pacientesAtivos[0] || null
    );
  }, [pacientesAtivos, selectedPatientId]);

  const prescricoesDoPaciente = useMemo(() => {
    if (!pacienteSelecionado) return [];
    const hoje = hojeISO();
    return (Array.isArray(prescricoes) ? prescricoes : []).filter(
      (prescricao) => {
        if (prescricao.deleted_at) return false;
        if (String(prescricao.status || "Ativa") !== "Ativa") return false;
        if (
          String(prescricao.pacienteId || prescricao.paciente_id) !==
          String(pacienteSelecionado.id)
        ) {
          return false;
        }
        const inicio = String(
          prescricao.dataInicio || prescricao.data_inicio || ""
        ).slice(0, 10);
        const fim = String(
          prescricao.dataFim || prescricao.data_fim || ""
        ).slice(0, 10);
        if (inicio && inicio > hoje) return false;
        if (fim && fim < hoje) return false;
        return true;
      }
    );
  }, [prescricoes, pacienteSelecionado]);

  const agenda = useMemo(() => {
    return prescricoesDoPaciente.flatMap((prescricao) =>
      horariosDaPrescricao(prescricao).map((horario) => ({
        paciente: pacienteSelecionado,
        prescricao,
        hora: horario.hora,
        dose: horario.dose,
      }))
    );
  }, [prescricoesDoPaciente, pacienteSelecionado]);

  const checagensHoje = useMemo(
    () =>
      (Array.isArray(checagens) ? checagens : []).filter(
        (checagem) =>
          !checagem.deleted_at &&
          String(checagem.data_referencia || "").slice(0, 10) === hojeISO()
      ),
    [checagens]
  );

  const checagemDaAgenda = (prescricaoId, hora) =>
    checagensHoje.find(
      (checagem) =>
        String(checagem.prescricao_id) === String(prescricaoId) &&
        String(checagem.horario_previsto) === String(hora)
    );

  const statusDaAgenda = (item) =>
    checagemDaAgenda(item.prescricao.id, item.hora)?.status || "pendente";

  const todasAgendas = useMemo(() => {
    return pacientesAtivos.flatMap((paciente) =>
      (Array.isArray(prescricoes) ? prescricoes : [])
        .filter((prescricao) => {
          if (prescricao.deleted_at) return false;
          if (String(prescricao.status || "Ativa") !== "Ativa") return false;
          if (
            String(prescricao.pacienteId || prescricao.paciente_id) !==
            String(paciente.id)
          ) {
            return false;
          }
          const hoje = hojeISO();
          const inicio = String(
            prescricao.dataInicio || prescricao.data_inicio || ""
          ).slice(0, 10);
          const fim = String(
            prescricao.dataFim || prescricao.data_fim || ""
          ).slice(0, 10);
          if (inicio && inicio > hoje) return false;
          if (fim && fim < hoje) return false;
          return true;
        })
        .flatMap((prescricao) =>
          horariosDaPrescricao(prescricao).map((horario) => ({
            paciente,
            prescricao,
            hora: horario.hora,
            dose: horario.dose,
            checagem: checagemDaAgenda(prescricao.id, horario.hora),
          }))
        )
    );
  }, [pacientesAtivos, prescricoes, checagensHoje]);

  const pendencias = todasAgendas.filter(
    (item) =>
      !item.checagem ||
      ["pendente", "adiado"].includes(String(item.checagem.status))
  );

  const atrasadas = pendencias.filter((item) => item.hora < agoraHora());

  const sinaisDoPaciente = useMemo(() => {
    if (!pacienteSelecionado) return [];
    return (Array.isArray(sinais) ? sinais : [])
      .filter(
        (sinal) =>
          !sinal.deleted_at &&
          String(sinal.paciente_id) === String(pacienteSelecionado.id)
      )
      .sort((a, b) => String(b.data_hora).localeCompare(String(a.data_hora)));
  }, [sinais, pacienteSelecionado]);

  const balancosDoPaciente = useMemo(() => {
    if (!pacienteSelecionado) return [];
    return (Array.isArray(balancos) ? balancos : [])
      .filter(
        (balanco) =>
          !balanco.deleted_at &&
          String(balanco.paciente_id) === String(pacienteSelecionado.id)
      )
      .sort((a, b) => String(b.data_hora).localeCompare(String(a.data_hora)));
  }, [balancos, pacienteSelecionado]);

  const balancoHoje = useMemo(() => {
    const hoje = balancosDoPaciente.filter(
      (balanco) => String(balanco.data_hora || "").slice(0, 10) === hojeISO()
    );
    return calcularBalanco(hoje);
  }, [balancosDoPaciente]);

  const cuidadosDoPaciente = useMemo(() => {
    if (!pacienteSelecionado) return [];
    return (Array.isArray(cuidados) ? cuidados : []).filter(
      (cuidado) =>
        !cuidado.deleted_at &&
        String(cuidado.paciente_id) === String(pacienteSelecionado.id) &&
        String(cuidado.status || "Ativo") === "Ativo"
    );
  }, [cuidados, pacienteSelecionado]);

  const anotacoesDoPaciente = useMemo(() => {
    if (!pacienteSelecionado) return [];
    return (Array.isArray(anotacoes) ? anotacoes : [])
      .filter(
        (anotacao) =>
          !anotacao.deleted_at &&
          String(anotacao.paciente_id) === String(pacienteSelecionado.id)
      )
      .sort((a, b) => String(b.data_hora).localeCompare(String(a.data_hora)));
  }, [anotacoes, pacienteSelecionado]);

  const abrirChecagem = (item) => {
    const checagem = checagemDaAgenda(item.prescricao.id, item.hora);
    setMedForm({
      status: checagem?.status || "administrado",
      horario: checagem?.horario_administrado || agoraHora(),
      motivo: checagem?.motivo_nao_administracao || "",
      lote: checagem?.lote_utilizado || "",
      observacoes: checagem?.observacoes || "",
    });
    setMedModal({ ...item, checagem });
  };

  const salvarChecagem = async () => {
    if (!medModal || !pacienteSelecionado) return;
    if (medForm.status !== "administrado" && !medForm.motivo.trim()) {
      toast.error("Informe o motivo para não administrar ou adiar.");
      return;
    }

    const payload = {
      prescricao_id: medModal.prescricao.id,
      paciente_id: pacienteSelecionado.id,
      paciente_nome: pacienteSelecionado.nome || "",
      ala_nome: pacienteSelecionado.alaNome || "",
      leito: pacienteSelecionado.leito || "",
      medicamento_nome: medModal.prescricao.medicamentoNome || "",
      dose: String(medModal.dose ?? ""),
      via: medModal.prescricao.viaAdministracao || "",
      horario_previsto: medModal.hora,
      horario_administrado:
        medForm.status === "administrado" ? agoraHora() : null,
      status: medForm.status,
      motivo_nao_administracao: medForm.motivo.trim() || null,
      profissional_nome: profissional.nome,
      profissional_coren: profissional.coren,
      profissional_cargo: profissional.cargo,
      lote_utilizado: medForm.lote.trim() || null,
      observacoes: medForm.observacoes.trim() || null,
      data_referencia: hojeISO(),
    };

    setSaving(true);
    try {
      if (medModal.checagem?.id) {
        await db.entities.EnfermagemChecagem.update(
          medModal.checagem.id,
          payload
        );
      } else {
        await db.entities.EnfermagemChecagem.create(payload);
      }
      await queryClient.invalidateQueries({ queryKey: ["enf-checagens"] });
      toast.success("Checagem registrada.");
      setMedModal(null);
    } catch (error) {
      toast.error(`Erro ao registrar checagem: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const salvarSinal = async (event) => {
    event.preventDefault();
    if (!pacienteSelecionado) {
      toast.error("Selecione um paciente.");
      return;
    }
    const temMedida = Object.entries(vitalForm).some(
      ([chave, valor]) => chave !== "observacao" && String(valor).trim()
    );
    if (!temMedida) {
      toast.error("Informe pelo menos uma medida.");
      return;
    }

    setSaving(true);
    try {
      await db.entities.EnfermagemSinalVital.create({
        paciente_id: pacienteSelecionado.id,
        pressao_arterial: vitalForm.pressao_arterial || null,
        frequencia_cardiaca: vitalForm.frequencia_cardiaca || null,
        frequencia_respiratoria: vitalForm.frequencia_respiratoria || null,
        temperatura: vitalForm.temperatura || null,
        saturacao_o2: vitalForm.saturacao_o2 || null,
        glicemia_capilar: vitalForm.glicemia_capilar || null,
        dor_eva: vitalForm.dor_eva ? Number(vitalForm.dor_eva) : null,
        observacao: vitalForm.observacao || null,
        profissional_nome: profissional.nome,
        profissional_coren: profissional.coren,
        data_hora: new Date().toISOString(),
      });
      await queryClient.invalidateQueries({ queryKey: ["enf-sinais"] });
      toast.success("Sinais vitais registrados.");
      setVitalForm({
        pressao_arterial: "",
        frequencia_cardiaca: "",
        frequencia_respiratoria: "",
        temperatura: "",
        saturacao_o2: "",
        glicemia_capilar: "",
        dor_eva: "",
        observacao: "",
      });
    } catch (error) {
      toast.error(`Erro ao salvar sinais: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const salvarBalanco = async (event) => {
    event.preventDefault();
    if (!pacienteSelecionado) {
      toast.error("Selecione um paciente.");
      return;
    }
    if (!balancoForm.volume_ml || Number(balancoForm.volume_ml) <= 0) {
      toast.error("Informe o volume em mL.");
      return;
    }

    setSaving(true);
    try {
      await db.entities.EnfermagemBalancoHidrico.create({
        paciente_id: pacienteSelecionado.id,
        tipo: balancoForm.tipo,
        categoria: balancoForm.categoria,
        volume_ml: Number(balancoForm.volume_ml),
        observacao: balancoForm.observacao || null,
        profissional_nome: profissional.nome,
        data_hora: new Date().toISOString(),
      });
      await queryClient.invalidateQueries({ queryKey: ["enf-balancos"] });
      toast.success("Balanço registrado.");
      setBalancoForm((prev) => ({ ...prev, volume_ml: "", observacao: "" }));
    } catch (error) {
      toast.error(`Erro ao salvar balanço: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const salvarCuidado = async (event) => {
    event.preventDefault();
    if (!pacienteSelecionado) {
      toast.error("Selecione um paciente.");
      return;
    }
    if (!cuidadoForm.descricao_cuidado.trim()) {
      toast.error("Descreva o cuidado.");
      return;
    }

    setSaving(true);
    try {
      await db.entities.EnfermagemPrescricaoCuidado.create({
        paciente_id: pacienteSelecionado.id,
        enfermeiro_nome: profissional.nome,
        enfermeiro_coren: profissional.coren,
        descricao_cuidado: cuidadoForm.descricao_cuidado.trim(),
        frequencia: cuidadoForm.frequencia,
        horarios: cuidadoForm.horarios,
        status: "Ativo",
        data_inicio: cuidadoForm.data_inicio,
        data_fim: cuidadoForm.data_fim || null,
      });
      await queryClient.invalidateQueries({ queryKey: ["enf-cuidados"] });
      toast.success("Cuidado prescrito.");
      setCuidadoForm((prev) => ({ ...prev, descricao_cuidado: "" }));
    } catch (error) {
      toast.error(`Erro ao salvar cuidado: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const realizarCuidado = async (cuidado, hora) => {
    const jaRealizado = (Array.isArray(checagensCuidado)
      ? checagensCuidado
      : []
    ).find(
      (item) =>
        String(item.cuidado_id) === String(cuidado.id) &&
        String(item.horario_previsto) === hora &&
        String(item.data_hora || "").slice(0, 10) === hojeISO()
    );
    if (jaRealizado) {
      toast.info("Este cuidado já foi checado neste horário.");
      return;
    }
    try {
      await db.entities.EnfermagemChecagemCuidado.create({
        cuidado_id: cuidado.id,
        paciente_id: cuidado.paciente_id,
        horario_previsto: hora,
        horario_realizado: agoraHora(),
        status: "realizado",
        motivo: null,
        profissional_nome: profissional.nome,
        data_hora: new Date().toISOString(),
      });
      await queryClient.invalidateQueries({
        queryKey: ["enf-checagens-cuidado"],
      });
      toast.success("Cuidado realizado.");
    } catch (error) {
      toast.error(`Erro ao registrar cuidado: ${error?.message || error}`);
    }
  };

  const salvarAnotacao = async (event) => {
    event.preventDefault();
    if (!pacienteSelecionado) {
      toast.error("Selecione um paciente.");
      return;
    }
    if (!anotacaoForm.texto.trim()) {
      toast.error("Escreva a anotação.");
      return;
    }

    setSaving(true);
    try {
      await db.entities.EnfermagemAnotacao.create({
        paciente_id: pacienteSelecionado.id,
        tipo: anotacaoForm.tipo,
        texto: anotacaoForm.texto.trim(),
        profissional_nome: profissional.nome,
        profissional_coren: profissional.coren,
        profissional_cargo: profissional.cargo,
        data_hora: new Date().toISOString(),
      });
      await queryClient.invalidateQueries({ queryKey: ["enf-anotacoes"] });
      toast.success("Anotação registrada.");
      setAnotacaoForm((prev) => ({ ...prev, texto: "" }));
    } catch (error) {
      toast.error(`Erro ao salvar anotação: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const salvarPassagem = async (event) => {
    event.preventDefault();
    const ala = alas.find(
      (item) => String(item.id) === String(passagemForm.ala_id)
    );
    if (!ala) {
      toast.error("Selecione a ala.");
      return;
    }

    setSaving(true);
    try {
      await db.entities.EnfermagemPassagemPlantao.create({
        ala_id: ala.id,
        ala_nome: ala.nome,
        turno: passagemForm.turno,
        responsavel_nome: profissional.nome,
        responsavel_coren: profissional.coren,
        resumo_geral: passagemForm.resumo_geral || null,
        intercorrencias: passagemForm.intercorrencias || null,
        altas_transferencias: passagemForm.altas_transferencias || null,
        obitos: passagemForm.obitos || null,
        data_plantao: passagemForm.data_plantao,
      });
      await queryClient.invalidateQueries({ queryKey: ["enf-passagens"] });
      toast.success("Passagem de plantão registrada.");
      setPassagemForm((prev) => ({
        ...prev,
        resumo_geral: "",
        intercorrencias: "",
        altas_transferencias: "",
        obitos: "",
      }));
    } catch (error) {
      toast.error(`Erro ao salvar passagem: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const pacientesFiltrados = useMemo(() => {
    const termo = normalizeSearch(busca);
    if (!termo) return pacientesAtivos;
    return pacientesAtivos.filter((paciente) =>
      [paciente.nome, paciente.prontuario, paciente.alaNome, paciente.leito]
        .some((campo) => normalizeSearch(campo).includes(termo))
    );
  }, [pacientesAtivos, busca]);

  const ultimaPassagem = (Array.isArray(passagens) ? passagens : []).find(
    (passagem) => !passagem.deleted_at
  );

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
                Enfermagem
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {profissional.nome} · {profissional.cargo} ·{" "}
                {profissional.coren ? `COREN ${profissional.coren}` : "COREN não informado"}
              </p>
            </div>
          </div>
          {!["painel", "pacientes", "aprazamento", "plantao", "memorandos", "sentinela", "contencao", "configuracao"].includes(tab) && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5">
                <Users className="h-4 w-4 text-slate-400" />
                <Select
                  value={pacienteSelecionado ? String(pacienteSelecionado.id) : ""}
                  onValueChange={setSelectedPatientId}
                >
                  <SelectTrigger className="h-8 w-[260px] border-none text-xs shadow-none">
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
            </div>
          )}
        </header>

        {tab === "painel" && (
          <div className="space-y-5">
            <AltasProgramadasBanner setor="Enfermagem" />
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {[
                { label: "Pacientes ativos", value: pacientesAtivos.length, icon: Users },
                { label: "Medicações pendentes", value: pendencias.length, icon: Pill },
                { label: "Atrasadas", value: atrasadas.length, icon: Clock },
                { label: "Cuidados ativos", value: cuidados.length, icon: ClipboardCheck },
                { label: "Anotações", value: anotacoes.length, icon: FileText },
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

            {altasMedicasPendentes.length > 0 && (
              <Card className="rounded-2xl border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-black text-emerald-900">
                      <FileText className="h-4 w-4 text-emerald-700" />
                      Pacientes com Alta Médica — Memorando de Alta para Farmácia ({altasMedicasPendentes.length})
                    </h2>
                    <p className="text-xs text-emerald-800/80">
                      O médico autorizou alta para os pacientes abaixo. Gere e imprima o memorando de alta para levar na Farmácia.
                    </p>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {altasMedicasPendentes.map((alta) => {
                    const pac = pacientes.find(
                      (p) => String(p.id) === String(alta.paciente_id)
                    );
                    return (
                      <div
                        key={alta.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-white p-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-extrabold text-slate-900">
                            {pac?.nome || alta.paciente_nome}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Pront. {pac?.prontuario || alta.prontuario || "S/N"} ·{" "}
                            {pac?.alaNome || "—"} / Leito {pac?.leito || "S/L"}
                          </p>
                          <p className="text-[10.5px] text-emerald-700 font-semibold">
                            Alta {alta.tipo || "Hospitalar"} · {alta.profissional || "Médico"}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          onClick={() => setMemoAltaModal({ alta, paciente: pac })}
                          className="shrink-0 h-8 gap-1.5 rounded-xl bg-blue-600 text-xs font-bold text-white hover:bg-blue-700"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Memorando de Alta
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}

            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
                <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Pill className="h-4 w-4 text-blue-600" />
                  Pendências de medicação
                </h2>
                <div className="space-y-2">
                  {pendencias.slice(0, 8).map((item) => (
                    <div
                      key={`${item.prescricao.id}-${item.hora}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {item.paciente.nome} · {item.prescricao.medicamentoNome}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {item.hora} · dose {item.dose || "—"} ·{" "}
                          {item.paciente.alaNome || "Sem ala"}/{item.paciente.leito || "S/L"}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className={
                          item.hora < agoraHora()
                            ? "border-rose-200 bg-rose-50 text-rose-700"
                            : "border-amber-200 bg-amber-50 text-amber-700"
                        }
                      >
                        {item.hora < agoraHora() ? "Atrasada" : "Pendente"}
                      </Badge>
                    </div>
                  ))}
                  {pendencias.length === 0 && (
                    <p className="text-xs text-slate-500">
                      Nenhuma medicação pendente.
                    </p>
                  )}
                </div>
              </Card>

              <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
                <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Activity className="h-4 w-4 text-blue-600" />
                  Últimos sinais vitais
                </h2>
                <div className="space-y-2">
                  {pacientesAtivos.slice(0, 8).map((paciente) => {
                    const sinal = ultimoSinal(sinais, paciente.id);
                    const alertas = sinal ? alertasDoSinal(sinal) : [];
                    return (
                      <div
                        key={paciente.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                            {paciente.nome}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {sinal
                              ? `${sinal.pressao_arterial || "PA —"} · FC ${
                                  sinal.frequencia_cardiaca || "—"
                                } · T ${sinal.temperatura || "—"}`
                              : "Sem sinais registrados"}
                          </p>
                        </div>
                        {alertas.length > 0 ? (
                          <Badge
                            variant="outline"
                            className="border-rose-200 bg-rose-50 text-rose-700"
                          >
                            {alertas[0]}
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="border-blue-200 bg-blue-50 text-blue-700"
                          >
                            OK
                          </Badge>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Card>
            </div>

            {ultimaPassagem && (
              <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
                <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <SendHorizontal className="h-4 w-4 text-blue-600" />
                  Última passagem de plantão
                </h2>
                <p className="text-xs text-slate-500">
                  {ultimaPassagem.ala_nome} · {ultimaPassagem.turno} ·{" "}
                  {fmtDate(ultimaPassagem.data_plantao)} ·{" "}
                  {ultimaPassagem.responsavel_nome}
                </p>
                <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
                  {ultimaPassagem.resumo_geral || "Sem resumo."}
                </p>
              </Card>
            )}
          </div>
        )}

        {tab === "pacientes" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Pacientes internados
              </h2>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar paciente, prontuário, ala ou leito"
                  className="h-9 w-full pl-8 text-xs sm:w-72"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Paciente</TableHead>
                    <TableHead>Prontuário</TableHead>
                    <TableHead>Ala / Leito</TableHead>
                    <TableHead>Últimos sinais</TableHead>
                    <TableHead>Pendências</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pacientesFiltrados.map((paciente) => {
                    const sinal = ultimoSinal(sinais, paciente.id);
                    const alertas = sinal ? alertasDoSinal(sinal) : [];
                    const pendenciasPaciente = todasAgendas.filter(
                      (item) =>
                        String(item.paciente.id) === String(paciente.id) &&
                        (!item.checagem ||
                          ["pendente", "adiado"].includes(
                            String(item.checagem.status)
                          ))
                    ).length;
                    return (
                      <TableRow key={paciente.id}>
                        <TableCell className="font-semibold text-slate-800 dark:text-slate-100">
                          {paciente.nome}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {paciente.prontuario || "—"}
                        </TableCell>
                        <TableCell className="text-xs">
                          {paciente.alaNome || "—"} / {paciente.leito || "—"}
                        </TableCell>
                        <TableCell className="text-xs">
                          {sinal
                            ? `${sinal.pressao_arterial || "PA —"} · FC ${
                                sinal.frequencia_cardiaca || "—"
                              } · T ${sinal.temperatura || "—"}`
                            : "Sem registro"}
                          {alertas.length > 0 && (
                            <Badge
                              variant="outline"
                              className="ml-1 border-rose-200 bg-rose-50 text-[9px] text-rose-700"
                            >
                              {alertas[0]}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              pendenciasPaciente > 0
                                ? "border-amber-200 bg-amber-50 text-amber-700"
                                : "border-blue-200 bg-blue-50 text-blue-700"
                            }
                          >
                            {pendenciasPaciente} pendente(s)
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedPatientId(String(paciente.id));
                              setTab("medicacoes");
                            }}
                          >
                            Abrir
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {pacientesFiltrados.length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="py-8 text-center text-sm text-slate-500"
                      >
                        Nenhum paciente ativo.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        )}

        {tab === "medicacoes" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Checagem de medicações
              </h2>
              <p className="text-xs text-slate-500">
                {pacienteSelecionado?.nome || "Selecione um paciente"} ·{" "}
                {agenda.length} horário(s) hoje
              </p>
            </div>
            <div className="space-y-2">
              {agenda.map((item) => {
                const status = statusDaAgenda(item);
                const atrasada = item.hora < agoraHora() && status === "pendente";
                return (
                  <div
                    key={`${item.prescricao.id}-${item.hora}`}
                    className="flex flex-col gap-2 rounded-lg border border-slate-200 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5 flex-wrap">
                        <span>
                          {item.hora} · {item.prescricao.medicamentoNome}
                        </span>
                        {isPrescricaoRecemAlterada(item.prescricao, 6) && (
                          <Badge className="bg-amber-500 text-white text-[9.5px] font-black uppercase py-0 h-4">
                            NOVO / ALTERADO
                          </Badge>
                        )}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        Dose {item.dose || "—"} · {item.prescricao.viaAdministracao || "—"} ·{" "}
                        {item.prescricao.esquemaPosologico || "—"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="outline"
                        className={
                          status === "administrado"
                            ? "border-blue-200 bg-blue-50 text-blue-700"
                            : status === "nao_administrado"
                            ? "border-rose-200 bg-rose-50 text-rose-700"
                            : atrasada
                            ? "border-rose-200 bg-rose-50 text-rose-700"
                            : "border-amber-200 bg-amber-50 text-amber-700"
                        }
                      >
                        {status === "administrado"
                          ? "Administrado"
                          : status === "nao_administrado"
                          ? "Não administrado"
                          : status === "adiado"
                          ? "Adiado"
                          : atrasada
                          ? "Atrasada"
                          : "Pendente"}
                      </Badge>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => abrirChecagem(item)}
                      >
                        <Check className="mr-1 h-3.5 w-3.5" />
                        Checar
                      </Button>
                    </div>
                  </div>
                );
              })}
              {agenda.length === 0 && (
                <p className="py-6 text-center text-xs text-slate-500">
                  Nenhuma medicação ativa para este paciente.
                </p>
              )}
            </div>
          </Card>
        )}

        {tab === "sinais" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Thermometer className="h-4 w-4 text-blue-600" />
                Novo registro
              </h2>
              <form onSubmit={salvarSinal} className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ["pressao_arterial", "PA (120/80)"],
                    ["frequencia_cardiaca", "FC (bpm)"],
                    ["frequencia_respiratoria", "FR (irpm)"],
                    ["temperatura", "Temp (°C)"],
                    ["saturacao_o2", "SatO₂ (%)"],
                    ["glicemia_capilar", "Glicemia"],
                    ["dor_eva", "Dor (0-10)"],
                  ].map(([campo, label]) => (
                    <div key={campo} className="space-y-1">
                      <Label className="text-[10px]">{label}</Label>
                      <Input
                        value={vitalForm[campo]}
                        onChange={(e) =>
                          setVitalForm((prev) => ({
                            ...prev,
                            [campo]: e.target.value,
                          }))
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                  ))}
                </div>
                <Textarea
                  value={vitalForm.observacao}
                  onChange={(e) =>
                    setVitalForm((prev) => ({
                      ...prev,
                      observacao: e.target.value,
                    }))
                  }
                  placeholder="Observação"
                  rows={2}
                  className="text-xs"
                />
                <Button
                  type="submit"
                  disabled={saving}
                  className="w-full bg-blue-600 text-white hover:bg-blue-700"
                >
                  {saving ? "Salvando..." : "Registrar sinais vitais"}
                </Button>
              </form>
            </Card>

            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                Histórico · {pacienteSelecionado?.nome || "—"}
              </h2>
              <div className="space-y-2">
                {sinaisDoPaciente.slice(0, 12).map((sinal) => {
                  const alertas = alertasDoSinal(sinal);
                  return (
                    <div
                      key={sinal.id}
                      className="rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[10px] text-slate-500">
                          {fmtDateTime(sinal.data_hora)} · {sinal.profissional_nome}
                        </p>
                        {alertas.length > 0 && (
                          <Badge
                            variant="outline"
                            className="border-rose-200 bg-rose-50 text-[9px] text-rose-700"
                          >
                            {alertas.join(" · ")}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300">
                        PA {sinal.pressao_arterial || "—"} · FC{" "}
                        {sinal.frequencia_cardiaca || "—"} · FR{" "}
                        {sinal.frequencia_respiratoria || "—"} · T{" "}
                        {sinal.temperatura || "—"} · SatO₂{" "}
                        {sinal.saturacao_o2 || "—"} · Glic{" "}
                        {sinal.glicemia_capilar || "—"} · Dor{" "}
                        {sinal.dor_eva ?? "—"}
                      </p>
                      {sinal.observacao && (
                        <p className="text-[10px] text-slate-500">
                          {sinal.observacao}
                        </p>
                      )}
                    </div>
                  );
                })}
                {sinaisDoPaciente.length === 0 && (
                  <p className="py-6 text-center text-xs text-slate-500">
                    Nenhum sinal registrado.
                  </p>
                )}
              </div>
            </Card>
          </div>
        )}

        {tab === "balanco" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Droplets className="h-4 w-4 text-sky-600" />
                Registrar volume
              </h2>
              <form onSubmit={salvarBalanco} className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-[10px]">Tipo</Label>
                    <Select
                      value={balancoForm.tipo}
                      onValueChange={(value) =>
                        setBalancoForm((prev) => ({
                          ...prev,
                          tipo: value,
                          categoria: CATEGORIAS_BALANCO[value][0],
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="entrada">Entrada</SelectItem>
                        <SelectItem value="saida">Saída</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px]">Categoria</Label>
                    <Select
                      value={balancoForm.categoria}
                      onValueChange={(value) =>
                        setBalancoForm((prev) => ({ ...prev, categoria: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CATEGORIAS_BALANCO[balancoForm.tipo].map((categoria) => (
                          <SelectItem key={categoria} value={categoria}>
                            {categoria}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px]">Volume (mL)</Label>
                  <Input
                    type="number"
                    min="1"
                    value={balancoForm.volume_ml}
                    onChange={(e) =>
                      setBalancoForm((prev) => ({
                        ...prev,
                        volume_ml: e.target.value,
                      }))
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <Textarea
                  value={balancoForm.observacao}
                  onChange={(e) =>
                    setBalancoForm((prev) => ({
                      ...prev,
                      observacao: e.target.value,
                    }))
                  }
                  placeholder="Observação"
                  rows={2}
                  className="text-xs"
                />
                <Button
                  type="submit"
                  disabled={saving}
                  className="w-full bg-sky-600 text-white hover:bg-sky-700"
                >
                  {saving ? "Salvando..." : "Registrar balanço"}
                </Button>
              </form>

              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg border border-slate-200 p-2">
                  <p className="text-[10px] text-slate-500">Entradas</p>
                  <p className="text-sm font-bold text-blue-600">
                    {balancoHoje.entradas} mL
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-2">
                  <p className="text-[10px] text-slate-500">Saídas</p>
                  <p className="text-sm font-bold text-rose-600">
                    {balancoHoje.saidas} mL
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-2">
                  <p className="text-[10px] text-slate-500">Saldo</p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {balancoHoje.saldo} mL
                  </p>
                </div>
              </div>
            </Card>

            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                Histórico · {pacienteSelecionado?.nome || "—"}
              </h2>
              <div className="space-y-2">
                {balancosDoPaciente.slice(0, 15).map((balanco) => (
                  <div
                    key={balanco.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-800 dark:text-slate-100">
                        {balanco.categoria}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {fmtDateTime(balanco.data_hora)} · {balanco.profissional_nome}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={
                        balanco.tipo === "entrada"
                          ? "border-blue-200 bg-blue-50 text-blue-700"
                          : "border-rose-200 bg-rose-50 text-rose-700"
                      }
                    >
                      {balanco.tipo === "entrada" ? "+" : "−"}
                      {balanco.volume_ml} mL
                    </Badge>
                  </div>
                ))}
                {balancosDoPaciente.length === 0 && (
                  <p className="py-6 text-center text-xs text-slate-500">
                    Nenhum registro de balanço.
                  </p>
                )}
              </div>
            </Card>
          </div>
        )}

        {tab === "cuidados" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <ClipboardCheck className="h-4 w-4 text-blue-600" />
                Prescrição de cuidado
              </h2>
              {podeCriarCuidado ? (
                <form onSubmit={salvarCuidado} className="space-y-3">
                  <Textarea
                    value={cuidadoForm.descricao_cuidado}
                    onChange={(e) =>
                      setCuidadoForm((prev) => ({
                        ...prev,
                        descricao_cuidado: e.target.value,
                      }))
                    }
                    placeholder="Ex: Mudança de decúbito, curativo, higiene..."
                    rows={3}
                    className="text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[10px]">Frequência</Label>
                      <Select
                        value={cuidadoForm.frequencia}
                        onValueChange={(value) =>
                          setCuidadoForm((prev) => ({
                            ...prev,
                            frequencia: value,
                          }))
                        }
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {FREQUENCIAS_CUIDADO.map((frequencia) => (
                            <SelectItem key={frequencia} value={frequencia}>
                              {frequencia}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px]">Início</Label>
                      <Input
                        type="date"
                        value={cuidadoForm.data_inicio}
                        onChange={(e) =>
                          setCuidadoForm((prev) => ({
                            ...prev,
                            data_inicio: e.target.value,
                          }))
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px]">Horários (separados por vírgula)</Label>
                    <Input
                      value={cuidadoForm.horarios}
                      onChange={(e) =>
                        setCuidadoForm((prev) => ({
                          ...prev,
                          horarios: e.target.value,
                        }))
                      }
                      placeholder="08:00,12:00,16:00,20:00"
                      className="h-8 text-xs"
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={saving}
                    className="w-full bg-blue-600 text-white hover:bg-blue-700"
                  >
                    {saving ? "Salvando..." : "Prescrever cuidado"}
                  </Button>
                </form>
              ) : (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Somente enfermeiro pode prescrever cuidados. O técnico realiza as
                  checagens.
                </p>
              )}
            </Card>

            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                Cuidados ativos · {pacienteSelecionado?.nome || "—"}
              </h2>
              <div className="space-y-2">
                {cuidadosDoPaciente.map((cuidado) => {
                  const horarios = String(cuidado.horarios || "08:00")
                    .split(",")
                    .map((hora) => hora.trim())
                    .filter(Boolean);
                  return (
                    <div
                      key={cuidado.id}
                      className="rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {cuidado.descricao_cuidado}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {cuidado.frequencia} · {fmtDate(cuidado.data_inicio)} ·{" "}
                        {cuidado.enfermeiro_nome}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {horarios.map((hora) => {
                          const check = (Array.isArray(checagensCuidado)
                            ? checagensCuidado
                            : []
                          ).find(
                            (item) =>
                              String(item.cuidado_id) === String(cuidado.id) &&
                              String(item.horario_previsto) === hora &&
                              String(item.data_hora || "").slice(0, 10) ===
                                hojeISO()
                          );
                          return check ? (
                            <Badge
                              key={hora}
                              variant="outline"
                              className="border-blue-200 bg-blue-50 text-[9px] text-blue-700"
                            >
                              {hora} realizado
                            </Badge>
                          ) : (
                            <Button
                              key={hora}
                              size="sm"
                              variant="outline"
                              className="h-6 border-amber-200 px-2 text-[9px] text-amber-700"
                              onClick={() => realizarCuidado(cuidado, hora)}
                            >
                              {hora} realizar
                            </Button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                {cuidadosDoPaciente.length === 0 && (
                  <p className="py-6 text-center text-xs text-slate-500">
                    Nenhum cuidado ativo.
                  </p>
                )}
              </div>
            </Card>
          </div>
        )}

        {tab === "anotacoes" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <FileText className="h-4 w-4 text-blue-600" />
                Nova anotação
              </h2>
              <form onSubmit={salvarAnotacao} className="space-y-3">
                <Select
                  value={anotacaoForm.tipo}
                  onValueChange={(value) =>
                    setAnotacaoForm((prev) => ({ ...prev, tipo: value }))
                  }
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Anotação de Enfermagem">
                      Anotação de Enfermagem
                    </SelectItem>
                    <SelectItem value="Intercorrência">Intercorrência</SelectItem>
                    <SelectItem value="Evolução de Enfermagem">
                      Evolução de Enfermagem
                    </SelectItem>
                  </SelectContent>
                </Select>
                <Textarea
                  value={anotacaoForm.texto}
                  onChange={(e) =>
                    setAnotacaoForm((prev) => ({
                      ...prev,
                      texto: e.target.value,
                    }))
                  }
                  placeholder="Descreva a anotação de enfermagem"
                  rows={5}
                  className="text-xs"
                />
                <Button
                  type="submit"
                  disabled={saving}
                  className="w-full bg-blue-600 text-white hover:bg-blue-700"
                >
                  {saving ? "Salvando..." : "Registrar anotação"}
                </Button>
              </form>
            </Card>

            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                Histórico · {pacienteSelecionado?.nome || "—"}
              </h2>
              <div className="space-y-2">
                {anotacoesDoPaciente.slice(0, 15).map((anotacao) => (
                  <div
                    key={anotacao.id}
                    className="rounded-lg border border-slate-200 px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="text-[9px]">
                        {anotacao.tipo}
                      </Badge>
                      <span className="text-[10px] text-slate-400">
                        {fmtDateTime(anotacao.data_hora)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                      {anotacao.texto}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {anotacao.profissional_nome} ·{" "}
                      {anotacao.profissional_cargo || "Enfermagem"}
                    </p>
                  </div>
                ))}
                {anotacoesDoPaciente.length === 0 && (
                  <p className="py-6 text-center text-xs text-slate-500">
                    Nenhuma anotação registrada.
                  </p>
                )}
              </div>
            </Card>
          </div>
        )}

        {tab === "plantao" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <SendHorizontal className="h-4 w-4 text-blue-600" />
                Nova passagem de plantão
              </h2>
              <form onSubmit={salvarPassagem} className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-[10px]">Ala *</Label>
                    <Select
                      value={passagemForm.ala_id}
                      onValueChange={(value) =>
                        setPassagemForm((prev) => ({ ...prev, ala_id: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent>
                        {alas.map((ala) => (
                          <SelectItem key={ala.id} value={ala.id}>
                            {ala.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px]">Turno</Label>
                    <Select
                      value={passagemForm.turno}
                      onValueChange={(value) =>
                        setPassagemForm((prev) => ({ ...prev, turno: value }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TURNOS.map((turno) => (
                          <SelectItem key={turno} value={turno}>
                            {turno}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px]">Data do plantão</Label>
                  <Input
                    type="date"
                    value={passagemForm.data_plantao}
                    onChange={(e) =>
                      setPassagemForm((prev) => ({
                        ...prev,
                        data_plantao: e.target.value,
                      }))
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <Textarea
                  value={passagemForm.resumo_geral}
                  onChange={(e) =>
                    setPassagemForm((prev) => ({
                      ...prev,
                      resumo_geral: e.target.value,
                    }))
                  }
                  placeholder="Resumo geral do plantão"
                  rows={2}
                  className="text-xs"
                />
                <Textarea
                  value={passagemForm.intercorrencias}
                  onChange={(e) =>
                    setPassagemForm((prev) => ({
                      ...prev,
                      intercorrencias: e.target.value,
                    }))
                  }
                  placeholder="Intercorrências"
                  rows={2}
                  className="text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <Textarea
                    value={passagemForm.altas_transferencias}
                    onChange={(e) =>
                      setPassagemForm((prev) => ({
                        ...prev,
                        altas_transferencias: e.target.value,
                      }))
                    }
                    placeholder="Altas e transferências"
                    rows={2}
                    className="text-xs"
                  />
                  <Textarea
                    value={passagemForm.obitos}
                    onChange={(e) =>
                      setPassagemForm((prev) => ({
                        ...prev,
                        obitos: e.target.value,
                      }))
                    }
                    placeholder="Óbitos"
                    rows={2}
                    className="text-xs"
                  />
                </div>
                <Button
                  type="submit"
                  disabled={saving}
                  className="w-full bg-blue-600 text-white hover:bg-blue-700"
                >
                  {saving ? "Salvando..." : "Registrar passagem"}
                </Button>
              </form>
            </Card>

            <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
              <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                Histórico de plantões
              </h2>
              <div className="space-y-2">
                {(Array.isArray(passagens) ? passagens : [])
                  .filter((passagem) => !passagem.deleted_at)
                  .slice(0, 10)
                  .map((passagem) => (
                    <div
                      key={passagem.id}
                      className="rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {passagem.ala_nome} · {passagem.turno}
                        </p>
                        <span className="text-[10px] text-slate-400">
                          {fmtDate(passagem.data_plantao)}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500">
                        {passagem.responsavel_nome} ·{" "}
                        {passagem.responsavel_coren
                          ? `COREN ${passagem.responsavel_coren}`
                          : "COREN —"}
                      </p>
                      {passagem.resumo_geral && (
                        <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                          {passagem.resumo_geral}
                        </p>
                      )}
                      {passagem.intercorrencias && (
                        <p className="text-[10px] text-amber-700">
                          Intercorrências: {passagem.intercorrencias}
                        </p>
                      )}
                    </div>
                  ))}
                {passagens.length === 0 && (
                  <p className="py-6 text-center text-xs text-slate-500">
                    Nenhuma passagem registrada.
                  </p>
                )}
              </div>
            </Card>
          </div>
        )}

        {tab === "aprazamento" && (
          <FolhaAprazamentoEnfermagem
            pacientes={pacientesAtivos}
            prescricoes={prescricoes}
            administracoes={checagens}
            pacienteSelecionadoId={pacienteSelecionado?.id || selectedPatientId}
            onSelecionarPaciente={(id) => setSelectedPatientId(id)}
            onChecarHorario={(paciente, prescricao, hora, dose) => {
              if (paciente?.id) setSelectedPatientId(paciente.id);
              abrirChecagem({ paciente, prescricao, hora, dose });
            }}
            headerConfigVersion={configFolhaVersion}
          />
        )}

        {tab === "memorandos" && (
          <MemorandosEnfermagemTab
            altasMedicasPendentes={altasMedicasPendentes}
            pacientes={pacientes}
            usuario={profissional}
            onAbrirMemorandoAlta={(alta, pac) =>
              setMemoAltaModal({ alta, paciente: pac })
            }
          />
        )}

        {tab === "sentinela" && <SentinelaGestaoTab origem="Enfermagem" />}

        {tab === "contencao" && <ProtocoloContencaoTab origem="Enfermagem" />}

        {tab === "configuracao" && (
          <div className="grid gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-7 rounded-2xl border-slate-200/80 bg-white p-5 shadow-2xs">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                    <Settings className="w-4 h-4 text-blue-600" />
                    Configuração da Folha de Aprazamento (A4)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Escolha o brasão/logo oficial e os dados da unidade que saem na folha impressa da Enfermagem.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleRestaurarConfigFolha}
                  className="rounded-xl h-8 text-xs font-bold gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restaurar Padrão SP
                </Button>
              </div>

              <form onSubmit={handleSalvarConfigFolha} className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="h-20 w-36 shrink-0 rounded-xl border border-slate-200 bg-white flex items-center justify-center p-2 overflow-hidden">
                    <img
                      src={getReceitaLogoSrc(configFolha)}
                      alt="Brasão oficial"
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <div className="flex-1 space-y-2">
                    <p className="text-xs font-bold text-slate-800">
                      Logo / Brasão Oficial da Folha Impressa
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Por padrão utiliza o brasão oficial do Estado de São Paulo (mesmo do receituário médico). Envie outra imagem (PNG, JPG ou SVG até 2 MB) quando desejar trocar.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer transition-colors">
                        <Upload className="w-3.5 h-3.5" />
                        Trocar Símbolo / Logo
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/svg+xml,image/webp"
                          onChange={handleUploadLogoFolha}
                          className="hidden"
                        />
                      </label>
                      {configFolha.logoDataUrl && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="rounded-xl h-8 text-xs font-bold"
                          onClick={() =>
                            setConfigFolha((prev) => ({ ...prev, logoDataUrl: "" }))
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
                      value={configFolha.governo}
                      onChange={(e) =>
                        setConfigFolha((prev) => ({ ...prev, governo: e.target.value }))
                      }
                      className="rounded-xl"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">Secretaria</Label>
                    <Input
                      value={configFolha.secretaria}
                      onChange={(e) =>
                        setConfigFolha((prev) => ({ ...prev, secretaria: e.target.value }))
                      }
                      className="rounded-xl"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">Governador Atual</Label>
                    <Input
                      value={configFolha.governador}
                      onChange={(e) =>
                        setConfigFolha((prev) => ({ ...prev, governador: e.target.value }))
                      }
                      className="rounded-xl"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">Unidade / Hospital</Label>
                    <Input
                      value={configFolha.unidade}
                      onChange={(e) =>
                        setConfigFolha((prev) => ({ ...prev, unidade: e.target.value }))
                      }
                      className="rounded-xl"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">CNES</Label>
                    <Input
                      value={configFolha.cnes}
                      onChange={(e) =>
                        setConfigFolha((prev) => ({ ...prev, cnes: e.target.value }))
                      }
                      className="rounded-xl font-mono"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label className="text-xs font-bold text-slate-700">Endereço / Telefone</Label>
                    <Input
                      value={configFolha.endereco}
                      onChange={(e) =>
                        setConfigFolha((prev) => ({ ...prev, endereco: e.target.value }))
                      }
                      className="rounded-xl"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label className="text-xs font-bold text-slate-700">Rodapé</Label>
                    <Input
                      value={configFolha.rodape}
                      onChange={(e) =>
                        setConfigFolha((prev) => ({ ...prev, rodape: e.target.value }))
                      }
                      className="rounded-xl"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <Button
                    type="submit"
                    className="rounded-xl h-10 px-5 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    Salvar Configurações
                  </Button>
                </div>
              </form>
            </Card>

            <Card className="lg:col-span-5 rounded-2xl border-slate-200/80 bg-white p-5 shadow-2xs space-y-3">
              <h3 className="text-sm font-black text-slate-900">
                Pré-visualização do Cabeçalho (A4)
              </h3>
              <div className="rounded-xl border-2 border-slate-200 bg-white p-4">
                <div className="flex items-center gap-3.5 border-b-2 border-slate-900 pb-3">
                  <div className="h-14 w-24 shrink-0 flex items-center justify-center">
                    <img
                      src={getReceitaLogoSrc(configFolha)}
                      alt="Prévia Brasão"
                      className="max-h-14 max-w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-black uppercase text-slate-900 leading-tight">
                      {configFolha.governo}
                    </p>
                    <p className="text-[11px] font-bold text-slate-700 leading-tight mt-0.5">
                      {configFolha.secretaria}
                    </p>
                    <p className="text-[11px] font-black text-slate-900 leading-tight">
                      {configFolha.unidade}
                      {configFolha.cnes ? ` · CNES ${configFolha.cnes}` : ""}
                    </p>
                    {configFolha.governador && (
                      <p className="text-[10px] text-slate-500 mt-0.5">{configFolha.governador}</p>
                    )}
                  </div>
                </div>
                <p className="mt-3 text-center text-[10px] text-slate-400">{configFolha.rodape}</p>
              </div>
            </Card>
          </div>
        )}
      </div>

      <Dialog open={!!medModal} onOpenChange={(open) => !open && setMedModal(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pill className="h-5 w-5 text-blue-600" />
              Checagem de medicação
            </DialogTitle>
            <DialogDescription>
              {medModal?.paciente?.nome} · {medModal?.prescricao?.medicamentoNome} ·{" "}
              {medModal?.hora}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Status</Label>
              <Select
                value={medForm.status}
                onValueChange={(value) =>
                  setMedForm((prev) => ({ ...prev, status: value }))
                }
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="administrado">Administrado</SelectItem>
                  <SelectItem value="nao_administrado">
                    Não administrado
                  </SelectItem>
                  <SelectItem value="adiado">Adiado</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {medForm.status === "administrado" && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-blue-900 flex items-center justify-between">
                <span>
                  Horário prescrito: <strong className="font-mono">{medModal?.hora}</strong>
                </span>
                <span className="text-[11px] text-blue-700 font-semibold">
                  Hora registrada automaticamente ao checar
                </span>
              </div>
            )}
            {medForm.status !== "administrado" && (
              <div className="space-y-1">
                <Label className="text-xs">Motivo *</Label>
                <Textarea
                  value={medForm.motivo}
                  onChange={(e) =>
                    setMedForm((prev) => ({ ...prev, motivo: e.target.value }))
                  }
                  rows={2}
                  className="text-xs"
                />
              </div>
            )}
            <div className="space-y-1">
              <Label className="text-xs">Observações</Label>
              <Textarea
                value={medForm.observacoes}
                onChange={(e) =>
                  setMedForm((prev) => ({
                    ...prev,
                    observacoes: e.target.value,
                  }))
                }
                rows={2}
                className="text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setMedModal(null)}>
              Cancelar
            </Button>
            <Button
              onClick={salvarChecagem}
              disabled={saving}
              className="bg-blue-600 text-white hover:bg-blue-700"
            >
              {saving ? "Salvando..." : "Salvar checagem"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MemorandoAltaFarmaciaModal
        open={Boolean(memoAltaModal)}
        onClose={() => setMemoAltaModal(null)}
        alta={memoAltaModal?.alta}
        paciente={memoAltaModal?.paciente}
        prescricoes={
          memoAltaModal
            ? (prescricoes || []).filter(
                (pr) =>
                  String(pr.pacienteId) ===
                    String(
                      memoAltaModal?.paciente?.id ||
                        memoAltaModal?.alta?.paciente_id
                    ) &&
                  !pr.deleted_at &&
                  String(pr.status || "Ativa").toLowerCase() === "ativa"
              )
            : []
        }
        enfermeiro={usuario}
      />
    </div>
  );
}
