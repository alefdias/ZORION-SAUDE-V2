import { useState, useMemo, useRef, useEffect } from "react";
import { db } from "@/api/db";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  ClipboardList,
  Clock,
  User,
  Plus,
  Search,
  X,
  Printer,
  FileText,
  RotateCcw,
  PackageMinus,
  LogOut,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Building2,
  Pill,
  Trash2,
  BookmarkCheck,
  SendHorizontal,
  Sun,
  Moon,
  CheckCircle2,
  Circle,
  AlertTriangle,
  Bell,
  Package,
  Thermometer,
  Copy,
  Check,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { format, parseISO, addDays, subDays } from "date-fns";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getReceitaHeaderConfig,
  getReceitaLogoSrc,
} from "@/utils/receitaConfig";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

// ─── Constantes de Checklist e Modelos Rápidos ───────────────────────────────
const CHECKLIST_ITEMS = [
  { id: "cofre_344", label: "Cofre Portaria 344 conferido" },
  { id: "geladeira", label: "Geladeira / Termolábeis OK" },
  { id: "carrinho", label: "Carrinho de Parada conferido" },
  { id: "pedidos_central", label: "Pedidos da Central verificados" },
  { id: "pendencias_repassadas", label: "Pendências repassadas ao sucessor" },
];

const QUICK_TEMPLATES = [
  {
    label: "Falta de medicamento",
    tipo: "Alerta de Saldo / Medicamento Crítico",
    prioridade: "Urgente",
    titulo: "Medicamento com saldo crítico / em falta na Satélite",
    descricao:
      "Item com estoque zerado ou crítico na Farmácia Satélite. Pedido de reposição já solicitado à Farmácia Central; acompanhar entrega no próximo turno.",
  },
  {
    label: "Conferência Portaria 344",
    tipo: "Pendência para o Próximo Plantão",
    prioridade: "Normal",
    titulo: "Conferência de psicotrópicos / cofre Portaria 344",
    descricao:
      "Saldo físico do armário de controlados conferido com o livro de registro. Chave entregue ao farmacêutico sucessor sem divergências.",
  },
  {
    label: "Pendência de prescrição",
    tipo: "Intercorrência Clínica / Paciente",
    prioridade: "Urgente",
    titulo: "Prescrição médica aguardando validação / ajuste",
    descricao:
      "Prescrição pendente de confirmação com a equipe médica/enfermagem quanto à dose, via ou substituição terapêutica.",
  },
  {
    label: "Termolábeis / Geladeira",
    tipo: "Observação Administrativa / Geral",
    prioridade: "Normal",
    titulo: "Registro de temperatura da geladeira de termolábeis",
    descricao:
      "Temperatura da geladeira verificada dentro da faixa recomendada (2 °C a 8 °C). Sem intercorrências de energia.",
  },
];

const STORAGE_CHECKLIST_PREFIX = "zorion_plantao_checklist_v2_";
const STORAGE_SUCESSOR_PREFIX = "zorion_plantao_sucessor_v2_";
const STORAGE_RESOLVIDAS_KEY = "zorion_plantao_resolvidas_v2";

// ─── Helpers de Plantão ───────────────────────────────────────────────────────
export function getCurrentShiftDetails() {
  const now = new Date();
  const hour = now.getHours();
  const isDiurno = hour >= 7 && hour < 19;
  const dataStr = format(now, "yyyy-MM-dd");

  return {
    isDiurno,
    turno: isDiurno ? "diurno" : "noturno",
    dataStr,
  };
}

export function computeShiftInterval(dataStr, turno) {
  const [year, month, day] = dataStr.split("-").map(Number);
  const baseDate = new Date(year, month - 1, day);

  if (turno === "diurno") {
    const start = new Date(year, month - 1, day, 7, 0, 0, 0);
    const end = new Date(year, month - 1, day, 18, 59, 59, 999);
    return {
      start,
      end,
      label: "Plantão Diurno (07:00 às 19:00)",
      periodoFormatado: `${format(baseDate, "dd/MM")} 07:00 até ${format(baseDate, "dd/MM")} 18:59`,
    };
  } else {
    const now = new Date();
    const isToday = format(now, "yyyy-MM-dd") === dataStr;
    const isMadrugada = isToday && now.getHours() < 7;

    let start, end, periodoFormatado;
    if (isMadrugada) {
      const prevDay = subDays(baseDate, 1);
      start = new Date(
        prevDay.getFullYear(),
        prevDay.getMonth(),
        prevDay.getDate(),
        19,
        0,
        0,
        0
      );
      end = new Date(year, month - 1, day, 6, 59, 59, 999);
      periodoFormatado = `${format(prevDay, "dd/MM")} 19:00 até ${format(baseDate, "dd/MM")} 06:59`;
    } else {
      const nextDay = addDays(baseDate, 1);
      start = new Date(year, month - 1, day, 19, 0, 0, 0);
      end = new Date(
        nextDay.getFullYear(),
        nextDay.getMonth(),
        nextDay.getDate(),
        6,
        59,
        59,
        999
      );
      periodoFormatado = `${format(baseDate, "dd/MM")} 19:00 até ${format(nextDay, "dd/MM")} 06:59`;
    }

    return {
      start,
      end,
      label: "Plantão Noturno (19:00 às 07:00)",
      periodoFormatado,
    };
  }
}

function getLoggedUser() {
  try {
    const sessionRaw = sessionStorage.getItem("zorion_active_user");
    if (sessionRaw) return JSON.parse(sessionRaw);
    const localRaw = localStorage.getItem("pharma_user");
    if (localRaw) return JSON.parse(localRaw);
  } catch {
    // ignore
  }
  return null;
}

export default function PassagemPlantao({ isTab = false }) {
  const queryClient = useQueryClient();
  const printRef = useRef();

  // Cabeçalho institucional oficial (SP / CAIS)
  const headerCfg = useMemo(() => getReceitaHeaderConfig(), []);
  const logoSrc = useMemo(() => getReceitaLogoSrc(headerCfg), [headerCfg]);

  // Turno e Data selecionados
  const currentDetails = useMemo(() => getCurrentShiftDetails(), []);
  const [selectedDate, setSelectedDate] = useState(currentDetails.dataStr);
  const [selectedTurno, setSelectedTurno] = useState(currentDetails.turno);
  const [activeCategory, setActiveCategory] = useState("todos");
  const [search, setSearch] = useState("");
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Só acompanha virada automática de turno se o usuário não trocou manualmente
  const isFollowingLiveRef = useRef(true);

  // Dados do Farmacêutico que Entrega e do Sucessor que Assume
  const storedUser = useMemo(() => getLoggedUser(), []);
  const [farmaceuticoNome, setFarmaceuticoNome] = useState(
    storedUser?.full_name || storedUser?.nome || "Dr(a). Farmacêutico(a)"
  );
  const [farmaceuticoCrf, setFarmaceuticoCrf] = useState(
    storedUser?.crf || "CRF-SP 00.000"
  );
  const [sucessorNome, setSucessorNome] = useState("");
  const [sucessorCrf, setSucessorCrf] = useState("");
  const [farmaceuticoModalOpen, setFarmaceuticoModalOpen] = useState(false);

  // Checklist do Plantão (persistido por data + turno)
  const shiftStorageKey = `${selectedDate}_${selectedTurno}`;
  const [checklist, setChecklist] = useState({});
  const [tempGeladeira, setTempGeladeira] = useState("");

  useEffect(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem(STORAGE_CHECKLIST_PREFIX + shiftStorageKey) || "{}"
      );
      setChecklist(saved.items || {});
      setTempGeladeira(saved.tempGeladeira || "");
    } catch {
      setChecklist({});
      setTempGeladeira("");
    }
    try {
      const savedSuc = JSON.parse(
        localStorage.getItem(STORAGE_SUCESSOR_PREFIX + shiftStorageKey) || "{}"
      );
      setSucessorNome(savedSuc.nome || "");
      setSucessorCrf(savedSuc.crf || "");
    } catch {
      setSucessorNome("");
      setSucessorCrf("");
    }
  }, [shiftStorageKey]);

  const persistChecklist = (nextItems, nextTemp) => {
    try {
      localStorage.setItem(
        STORAGE_CHECKLIST_PREFIX + shiftStorageKey,
        JSON.stringify({ items: nextItems, tempGeladeira: nextTemp })
      );
    } catch {
      // ignore
    }
  };

  const toggleChecklistItem = (id) => {
    setChecklist((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      persistChecklist(next, tempGeladeira);
      return next;
    });
  };

  const handleTempGeladeiraChange = (val) => {
    setTempGeladeira(val);
    persistChecklist(checklist, val);
  };

  const checklistDoneCount = useMemo(
    () => CHECKLIST_ITEMS.filter((item) => Boolean(checklist[item.id])).length,
    [checklist]
  );

  // Ocorrências marcadas como resolvidas
  const [resolvidasMap, setResolvidasMap] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_RESOLVIDAS_KEY) || "{}");
    } catch {
      return {};
    }
  });

  const toggleOcorrenciaResolvida = (ocorrenciaId) => {
    setResolvidasMap((prev) => {
      const next = { ...prev, [ocorrenciaId]: !prev[ocorrenciaId] };
      try {
        localStorage.setItem(STORAGE_RESOLVIDAS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Modal de Nova Ocorrência Manual
  const [ocorrenciaModalOpen, setOcorrenciaModalOpen] = useState(false);
  const [novaOcorrencia, setNovaOcorrencia] = useState({
    tipo: "Pendência para o Próximo Plantão",
    prioridade: "Normal",
    titulo: "",
    descricao: "",
  });

  // Queries principais
  const { data: saidas = [], isLoading: loadingSaidas } = useQuery({
    queryKey: ["saidas"],
    queryFn: () => db.entities.Saida.list("-created_date"),
  });

  const { data: entradas = [], isLoading: loadingEntradas } = useQuery({
    queryKey: ["entradas"],
    queryFn: () => db.entities.Entrada.list("-created_date"),
  });

  const { data: pacientes = [] } = useQuery({
    queryKey: ["pacientes"],
    queryFn: () => db.entities.Paciente.list(),
  });

  const { data: medicamentos = [] } = useQuery({
    queryKey: ["medicamentos"],
    queryFn: () => db.entities.Medicamento.list(),
  });

  const { data: pedidosSatelite = [] } = useQuery({
    queryKey: ["pedidos_satelite"],
    queryFn: async () => {
      try {
        return (await db.entities.PedidoSatelite.list("-created_at")) || [];
      } catch {
        return [];
      }
    },
  });

  const { data: notificacoesFarmacia = [] } = useQuery({
    queryKey: ["notificacoes_farmacia"],
    queryFn: async () => {
      try {
        return (await db.entities.NotificacaoFarmacia.list("-created_at")) || [];
      } catch {
        return [];
      }
    },
  });

  const { data: ocorrenciasDb = [], isLoading: loadingOcorrencias } = useQuery({
    queryKey: ["plantao_ocorrencias"],
    queryFn: async () => {
      try {
        const list = await db.entities.PlantaoOcorrencia.list("-created_at");
        return Array.isArray(list) ? list : [];
      } catch (err) {
        console.warn("Tabela PlantaoOcorrencia fallback para localStorage:", err);
        const local = localStorage.getItem("plantao_ocorrencias_backup");
        return local ? JSON.parse(local) : [];
      }
    },
  });

  // Pendências automáticas operacionais da Satélite
  const pendenciasOperacionais = useMemo(() => {
    const alertasPendentes = (notificacoesFarmacia || []).filter(
      (n) =>
        !n.lida &&
        n.status !== "Atendida" &&
        n.status !== "Concluída" &&
        n.status !== "Resolvida"
    );

    const pedidosAbertos = (pedidosSatelite || []).filter((p) => {
      const st = String(p.status || "").toLowerCase();
      return (
        st === "pendente" ||
        st === "separado" ||
        st === "em separação" ||
        st === "enviado" ||
        st === "aprovado"
      );
    });

    const criticosSatelite = (medicamentos || []).filter((m) => {
      const est = Number(m.estoque_satelite ?? 0);
      return est > 0 && est <= 5;
    });

    return {
      alertasPendentes,
      pedidosAbertos,
      criticosSatelite,
      totalPendencias:
        alertasPendentes.length + pedidosAbertos.length + criticosSatelite.length,
    };
  }, [notificacoesFarmacia, pedidosSatelite, medicamentos]);

  // Calcular intervalo do plantão selecionado
  const shiftInterval = useMemo(() => {
    return computeShiftInterval(selectedDate, selectedTurno);
  }, [selectedDate, selectedTurno]);

  // Verificar se o plantão selecionado é o atual em tempo real
  const isCurrentLiveShift = useMemo(() => {
    const now = new Date();
    return now >= shiftInterval.start && now <= shiftInterval.end;
  }, [shiftInterval]);

  // Relógio em tempo real para sincronização automática de plantão (apenas se usuário estiver no modo ao vivo)
  useEffect(() => {
    const checkLiveShift = () => {
      if (!isFollowingLiveRef.current) return;
      const current = getCurrentShiftDetails();
      if (selectedDate !== current.dataStr) {
        setSelectedDate(current.dataStr);
        setSelectedTurno(current.turno);
      } else if (selectedTurno !== current.turno) {
        setSelectedTurno(current.turno);
      }
    };

    const interval = setInterval(checkLiveShift, 15000);
    return () => clearInterval(interval);
  }, [selectedDate, selectedTurno]);

  // Mutation para criar Ocorrência Manual
  const createOcorrenciaMutation = useMutation({
    mutationFn: async (form) => {
      if (!form.titulo?.trim())
        throw new Error("Informe o título ou resumo da ocorrência.");
      if (!form.descricao?.trim())
        throw new Error("Descreva os detalhes da ocorrência.");

      const tituloFinal =
        form.prioridade === "Urgente" &&
        !form.titulo.trim().toUpperCase().startsWith("[URGENTE]")
          ? `[URGENTE] ${form.titulo.trim()}`
          : form.titulo.trim();

      const item = {
        id: crypto.randomUUID(),
        data_plantao: selectedDate,
        turno: selectedTurno,
        tipo: form.tipo,
        titulo: tituloFinal,
        descricao: form.descricao.trim(),
        farmaceutico_nome: farmaceuticoNome,
        farmaceutico_crf: farmaceuticoCrf,
        created_at: new Date().toISOString(),
      };

      try {
        await db.entities.PlantaoOcorrencia.create(item);
      } catch (e) {
        console.warn("Falha ao salvar no Postgres, persistindo em backup local:", e);
        const local = JSON.parse(
          localStorage.getItem("plantao_ocorrencias_backup") || "[]"
        );
        localStorage.setItem(
          "plantao_ocorrencias_backup",
          JSON.stringify([item, ...local])
        );
      }

      await db.logAction(
        "OCORRENCIA_PLANTAO",
        "PlantaoOcorrencia",
        item.id,
        `Registro de ${item.tipo}: ${item.titulo} no plantão ${selectedTurno} de ${selectedDate}.`
      );

      return item;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["plantao_ocorrencias"] });
      setOcorrenciaModalOpen(false);
      setNovaOcorrencia({
        tipo: "Pendência para o Próximo Plantão",
        prioridade: "Normal",
        titulo: "",
        descricao: "",
      });
      toast.success("Ocorrência registrada na Passagem de Plantão!");
    },
    onError: (err) => {
      toast.error("Erro ao registrar ocorrência: " + (err.message || err));
    },
  });

  // Mutation para excluir ocorrência manual
  const deleteOcorrenciaMutation = useMutation({
    mutationFn: async (id) => {
      try {
        await db.entities.PlantaoOcorrencia.delete(id);
      } catch {
        const local = JSON.parse(
          localStorage.getItem("plantao_ocorrencias_backup") || "[]"
        );
        const filtered = local.filter((o) => o.id !== id);
        localStorage.setItem("plantao_ocorrencias_backup", JSON.stringify(filtered));
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["plantao_ocorrencias"] });
      toast.success("Anotação removida da passagem de plantão.");
    },
  });

  // ─── Consolidação Automática dos Eventos Técnicos do Turno ──────────────────
  const timelineEvents = useMemo(() => {
    const events = [];
    const { start, end } = shiftInterval;

    // 1. Saídas
    (saidas || []).forEach((s) => {
      if (s.motivo === "Transferência de Estoque") return;
      const isLog =
        (s.medicamento_nome && s.medicamento_nome.includes("[LOG")) ||
        (s.tipo && s.tipo.includes("Log"));
      if (isLog) return;

      const saidaDateOnly = s.data_saida
        ? String(s.data_saida).split("T")[0]
        : null;
      const createdDateOnly = s.created_at
        ? String(s.created_at).split("T")[0].split(" ")[0]
        : null;
      const dateStr =
        s.created_at || (s.data_saida ? `${s.data_saida}T12:00:00` : null);
      if (!dateStr) return;
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return;

      const inInterval = d >= start && d <= end;
      // Somente cai no fallback de data inteira se não houver timestamp completo (created_at)
      const isDateOnlyFallback =
        !s.created_at &&
        selectedTurno === "diurno" &&
        (saidaDateOnly === selectedDate || createdDateOnly === selectedDate);

      if (inInterval || isDateOnlyFallback) {
        const eventDate =
          !inInterval && isDateOnlyFallback
            ? new Date(`${selectedDate}T08:00:00`)
            : d;
        const qtd = Number(s.quantidade) || 0;
        const medNome = s.medicamento_nome || "Medicamento não informado";
        const lote = s.numero_lote || "Lote N/I";
        const destino =
          s.ala_nome ||
          s.destino ||
          (s.paciente_nome ? `Paciente ${s.paciente_nome}` : "Dispensação Setorial");
        const motivo = s.motivo || s.tipo || "Dispensação";

        let textoTecnico = `Dispensado ${qtd} un de ${medNome} (Lote: ${lote}) com destino a ${destino}.`;
        if (s.paciente_nome) {
          textoTecnico += ` Paciente: ${s.paciente_nome}.`;
        }
        if (motivo && motivo !== "Dispensação") {
          textoTecnico += ` Motivo: ${motivo}.`;
        }
        if (s.observacoes) {
          textoTecnico += ` Obs: ${s.observacoes}.`;
        }

        events.push({
          id: `saida-${s.id}`,
          date: eventDate,
          tipoCategoria: "saida",
          titulo: "Dispensação de Medicamento",
          textoTecnico,
          medicamento: medNome,
          lote,
          quantidade: qtd,
          setorOuPaciente: destino,
          responsavel: s.responsavel || farmaceuticoNome,
          raw: s,
        });
      }
    });

    // 2. Entradas e Devoluções
    (entradas || []).forEach((e) => {
      const entryDateOnly = e.data_entrada
        ? String(e.data_entrada).split("T")[0]
        : null;
      const createdDateOnly = e.created_at
        ? String(e.created_at).split("T")[0].split(" ")[0]
        : null;
      const dateStr =
        e.created_at || (e.data_entrada ? `${e.data_entrada}T12:00:00` : null);
      if (!dateStr) return;
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return;

      const inInterval = d >= start && d <= end;
      const isDateOnlyFallback =
        !e.created_at &&
        selectedTurno === "diurno" &&
        (entryDateOnly === selectedDate || createdDateOnly === selectedDate);

      if (inInterval || isDateOnlyFallback) {
        const eventDate =
          !inInterval && isDateOnlyFallback
            ? new Date(`${selectedDate}T08:00:00`)
            : d;
        const fn = (e.fornecedor_nome || "").toLowerCase();
        const tp = (e.tipo || "").toLowerCase();
        const nl = (e.numero_lote || "").toUpperCase();
        const obs = (e.observacoes || "").toLowerCase();
        const isDevolucao =
          fn.includes("devolução") ||
          fn.includes("devolucao") ||
          fn.includes("devolvido") ||
          tp.includes("devolucao") ||
          tp.includes("devolução") ||
          nl === "DEVOLVIDO" ||
          obs.includes("devolução") ||
          obs.includes("devolucao");

        const qtd = Number(e.quantidade) || 0;
        const medNome = e.medicamento_nome || "Medicamento";
        const lote = e.numero_lote || "Lote N/I";

        if (isDevolucao) {
          let textoTecnico = `Recebida devolução de ${qtd} un de ${medNome} (Lote: ${lote}). Retorno ao estoque satélite efetuado.`;
          if (e.fornecedor_nome) {
            textoTecnico += ` Origem: ${e.fornecedor_nome}.`;
          }
          if (e.observacoes && e.observacoes !== e.fornecedor_nome) {
            textoTecnico += ` Justificativa: ${e.observacoes}.`;
          }

          events.push({
            id: `dev-${e.id}`,
            date: eventDate,
            tipoCategoria: "devolucao",
            titulo: "Devolução Recebida na Satélite",
            textoTecnico,
            medicamento: medNome,
            lote,
            quantidade: qtd,
            setorOuPaciente: e.fornecedor_nome || "Posto / Leito",
            responsavel: farmaceuticoNome,
            raw: e,
          });
        } else {
          let textoTecnico = `Entrada de abastecimento: Recebido ${qtd} un de ${medNome} (Lote: ${lote}).`;
          if (e.fornecedor_nome) {
            textoTecnico += ` Proveniente de: ${e.fornecedor_nome}.`;
          }

          events.push({
            id: `ent-${e.id}`,
            date: eventDate,
            tipoCategoria: "entrada",
            titulo: "Entrada / Remessa de Abastecimento",
            textoTecnico,
            medicamento: medNome,
            lote,
            quantidade: qtd,
            setorOuPaciente: e.fornecedor_nome || "Central",
            responsavel: farmaceuticoNome,
            raw: e,
          });
        }
      }
    });

    // 3. Altas de Pacientes
    (pacientes || []).forEach((p) => {
      if (p.status === "Alta" && p.dataAlta) {
        const d = new Date(p.dataAlta);
        if (!isNaN(d.getTime()) && d >= start && d <= end) {
          const textoTecnico = `Desospitalização / Alta médica para ${p.nome} (Prontuário: ${p.prontuario || "S/P"}, Leito: ${p.leito || "S/L"}, Ala: ${p.alaNome || "Ala Geral"}). Suspensão de prescrições ativas concluída.`;

          events.push({
            id: `alta-${p.id}`,
            date: d,
            tipoCategoria: "alta",
            titulo: "Alta Hospitalar Concedida",
            textoTecnico,
            medicamento: "N/A",
            lote: "N/A",
            quantidade: 0,
            setorOuPaciente: `${p.nome} (${p.alaNome || "Ala Geral"})`,
            responsavel: farmaceuticoNome,
            raw: p,
          });
        }
      }
    });

    // 4. Ocorrências Manuais do Farmacêutico
    (ocorrenciasDb || []).forEach((o) => {
      if (o.data_plantao === selectedDate && o.turno === selectedTurno) {
        const d = new Date(o.created_at || `${selectedDate}T12:00:00`);
        const isUrgente = String(o.titulo || "").toUpperCase().startsWith("[URGENTE]");
        const tituloLimpo = isUrgente
          ? String(o.titulo).replace(/^\[URGENTE\]\s*/i, "")
          : o.titulo;

        events.push({
          id: `oco-${o.id}`,
          ocorrenciaId: o.id,
          date: d,
          tipoCategoria: "ocorrencia",
          subTipoOcorrencia: o.tipo,
          isUrgente,
          titulo: tituloLimpo,
          textoTecnico: o.descricao,
          medicamento: "N/A",
          lote: "N/A",
          quantidade: 0,
          setorOuPaciente: "Farmácia Satélite",
          responsavel: o.farmaceutico_nome || farmaceuticoNome,
          responsavelCrf: o.farmaceutico_crf || farmaceuticoCrf,
          isManual: true,
          raw: o,
        });
      }
    });

    return events.sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [
    saidas,
    entradas,
    pacientes,
    ocorrenciasDb,
    shiftInterval,
    selectedDate,
    selectedTurno,
    farmaceuticoNome,
    farmaceuticoCrf,
  ]);

  // Contagens e KPIs
  const counts = useMemo(() => {
    let saidasQtd = 0;
    let entradasQtd = 0;
    let devQtd = 0;
    let totalUnidadesSaidas = 0;
    let totalUnidadesEntradas = 0;
    let ocorrenciasCount = 0;
    let urgentesCount = 0;
    let altasCount = 0;

    timelineEvents.forEach((ev) => {
      if (ev.tipoCategoria === "saida") {
        saidasQtd++;
        totalUnidadesSaidas += ev.quantidade;
      } else if (ev.tipoCategoria === "devolucao") {
        devQtd++;
        totalUnidadesEntradas += ev.quantidade;
      } else if (ev.tipoCategoria === "entrada") {
        entradasQtd++;
        totalUnidadesEntradas += ev.quantidade;
      } else if (ev.tipoCategoria === "ocorrencia") {
        ocorrenciasCount++;
        if (ev.isUrgente && !resolvidasMap[ev.ocorrenciaId]) urgentesCount++;
      } else if (ev.tipoCategoria === "alta") {
        altasCount++;
      }
    });

    return {
      totalEventos: timelineEvents.length,
      saidasQtd,
      totalUnidadesSaidas,
      devolucoesQtd: devQtd,
      entradasQtd,
      totalUnidadesEntradas,
      ocorrenciasCount,
      urgentesCount,
      altasCount,
    };
  }, [timelineEvents, resolvidasMap]);

  // Eventos Filtrados por Categoria e Busca
  const filteredEvents = useMemo(() => {
    const q = (search || "").trim().toLowerCase();

    return timelineEvents.filter((ev) => {
      if (activeCategory === "ocorrencias" && ev.tipoCategoria !== "ocorrencia")
        return false;
      if (activeCategory === "saidas" && ev.tipoCategoria !== "saida") return false;
      if (
        activeCategory === "devolucoes" &&
        ev.tipoCategoria !== "devolucao" &&
        ev.tipoCategoria !== "entrada"
      )
        return false;
      if (activeCategory === "altas" && ev.tipoCategoria !== "alta") return false;

      if (!q) return true;
      return (
        ev.titulo?.toLowerCase().includes(q) ||
        ev.textoTecnico?.toLowerCase().includes(q) ||
        ev.medicamento?.toLowerCase().includes(q) ||
        ev.lote?.toLowerCase().includes(q) ||
        ev.setorOuPaciente?.toLowerCase().includes(q) ||
        ev.subTipoOcorrencia?.toLowerCase().includes(q)
      );
    });
  }, [timelineEvents, activeCategory, search]);

  useEffect(() => {
    setActiveCategory("todos");
  }, [selectedDate, selectedTurno]);

  // Navegação entre dias e turnos
  const handlePrevDay = () => {
    isFollowingLiveRef.current = false;
    const [y, m, d] = selectedDate.split("-").map(Number);
    const prev = subDays(new Date(y, m - 1, d), 1);
    setSelectedDate(format(prev, "yyyy-MM-dd"));
  };

  const handleNextDay = () => {
    isFollowingLiveRef.current = false;
    const [y, m, d] = selectedDate.split("-").map(Number);
    const next = addDays(new Date(y, m - 1, d), 1);
    setSelectedDate(format(next, "yyyy-MM-dd"));
  };

  const handleSelectTurno = (turno) => {
    isFollowingLiveRef.current = false;
    setSelectedTurno(turno);
  };

  const handleResetToCurrentShift = () => {
    const current = getCurrentShiftDetails();
    isFollowingLiveRef.current = true;
    setSelectedDate(current.dataStr);
    setSelectedTurno(current.turno);
    setActiveCategory("todos");
    toast.info(
      `Retornado para o ${current.turno === "diurno" ? "Plantão Diurno" : "Plantão Noturno"} atual.`
    );
  };

  // Copiar resumo estruturado para Chat / WhatsApp
  const handleCopySummary = async () => {
    const ocorrenciasTurno = timelineEvents.filter(
      (e) => e.tipoCategoria === "ocorrencia"
    );
    const linhas = [
      `PASSAGEM DE PLANTÃO — FARMÁCIA SATÉLITE`,
      `Data: ${format(parseISO(selectedDate), "dd/MM/yyyy")} | Turno: ${selectedTurno === "diurno" ? "DIURNO (07h–19h)" : "NOTURNO (19h–07h)"}`,
      `Entrega: ${farmaceuticoNome} (${farmaceuticoCrf})`,
      sucessorNome
        ? `Assume: ${sucessorNome}${sucessorCrf ? ` (${sucessorCrf})` : ""}`
        : null,
      ``,
      `RESUMO DO TURNO:`,
      `- Dispensações: ${counts.saidasQtd} (${counts.totalUnidadesSaidas} un)`,
      `- Devoluções/Entradas: ${counts.devolucoesQtd + counts.entradasQtd} (${counts.totalUnidadesEntradas} un)`,
      `- Altas: ${counts.altasCount} | Anotações: ${counts.ocorrenciasCount}`,
      `- Checklist: ${checklistDoneCount}/${CHECKLIST_ITEMS.length} concluído${tempGeladeira ? ` | Geladeira: ${tempGeladeira}` : ""}`,
      ``,
      `PENDÊNCIAS OPERACIONAIS:`,
      `- Alertas/Prescrições pendentes: ${pendenciasOperacionais.alertasPendentes.length}`,
      `- Pedidos em aberto com a Central: ${pendenciasOperacionais.pedidosAbertos.length}`,
      `- Itens com estoque crítico (<= 5 un): ${pendenciasOperacionais.criticosSatelite.length}`,
      ``,
      ocorrenciasTurno.length > 0
        ? `OCORRÊNCIAS / ANOTAÇÕES:\n${ocorrenciasTurno
            .map(
              (o) =>
                `• ${o.isUrgente ? "[URGENTE] " : ""}${o.titulo} (${format(o.date, "HH:mm")}): ${o.textoTecnico}`
            )
            .join("\n")}`
        : `OCORRÊNCIAS: Plantão decorrido sem intercorrências manuais registradas.`,
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(linhas.join("\n"));
      setCopiedSummary(true);
      toast.success("Resumo do plantão copiado para a área de transferência!");
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      toast.error("Não foi possível copiar o resumo.");
    }
  };

  // Exportar PDF do Plantão (1 Folha A4)
  const handleExportPDF = async () => {
    try {
      toast.loading("Gerando PDF da Passagem de Plantão (1 Folha)...");
      const element = printRef.current;
      if (!element) {
        throw new Error("Elemento do relatório não encontrado para exportação.");
      }

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        logging: false,
      });

      const imgData = canvas.toDataURL("image/jpeg", 0.98);
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();

      pdf.addImage(imgData, "JPEG", 0, 0, pdfWidth, pdfHeight);
      pdf.save(`passagem-plantao-${selectedTurno}-${selectedDate}.pdf`);
      toast.dismiss();
      toast.success("PDF da Passagem de Plantão gerado em 1 folha!");
    } catch (error) {
      toast.dismiss();
      toast.error("Erro ao gerar PDF: " + (error?.message || error));
    }
  };

  // Impressão nativa A4
  const handlePrint = () => {
    window.print();
  };

  const ocorrenciasParaImpressao = useMemo(() => {
    return timelineEvents
      .filter((e) => e.tipoCategoria === "ocorrencia")
      .sort((a, b) => Number(b.isUrgente) - Number(a.isUrgente));
  }, [timelineEvents]);

  const movimentacoesParaImpressao = useMemo(() => {
    return timelineEvents.filter((e) => e.tipoCategoria !== "ocorrencia");
  }, [timelineEvents]);

  // ─── Renderização ─────────────────────────────────────────────────────────
  return (
    <div
      className={cn(
        "p-5 space-y-4 min-h-screen bg-slate-50 flex flex-col",
        isTab && "p-4 min-h-[calc(100vh-140px)]"
      )}
    >
      {/* Top Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
                <ClipboardList className="w-4.5 h-4.5" />
              </span>
              Passagem de Plantão
            </h1>
            {isCurrentLiveShift ? (
              <Badge className="bg-emerald-600 text-white font-bold text-[10px] uppercase tracking-wider flex items-center gap-1.5 shadow-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                Plantão Ao Vivo
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="text-slate-600 border-slate-300 bg-slate-50 font-semibold text-[10px]"
              >
                Histórico de Turno
              </Badge>
            )}
            {counts.urgentesCount > 0 && (
              <Badge className="bg-rose-600 text-white font-bold text-[10px] uppercase tracking-wider">
                {counts.urgentesCount} Urgente(s)
              </Badge>
            )}
          </div>
          <p className="text-slate-500 text-xs font-medium mt-1">
            Livro digital de passagem de plantão, checklist técnico, pendências e dispensações da Farmácia Satélite
          </p>
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {!isCurrentLiveShift && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleResetToCurrentShift}
              className="h-9 text-xs font-semibold border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-blue-800 shadow-xs gap-1.5"
            >
              <Clock className="w-3.5 h-3.5 text-blue-600" />
              Plantão Atual
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={() => setFarmaceuticoModalOpen(true)}
            className="h-9 text-xs font-semibold border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-xs gap-1.5"
            title="Definir farmacêutico que entrega e farmacêutico que assume o plantão"
          >
            <User className="w-3.5 h-3.5 text-blue-600" />
            <span className="max-w-[135px] truncate">{farmaceuticoNome}</span>
            <span className="text-[10px] text-slate-400 font-mono">
              ({farmaceuticoCrf})
            </span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleCopySummary}
            className="h-9 text-xs font-semibold border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-xs gap-1.5"
            title="Copiar resumo estruturado do plantão"
          >
            {copiedSummary ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-slate-500" />
            )}
            {copiedSummary ? "Copiado" : "Copiar Resumo"}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportPDF}
            className="h-9 text-xs font-semibold border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-xs gap-1.5"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            PDF
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className="h-9 text-xs font-semibold border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-xs gap-1.5"
          >
            <Printer className="w-3.5 h-3.5 text-slate-500" />
            Imprimir A4
          </Button>

          <Button
            onClick={() => setOcorrenciaModalOpen(true)}
            className="h-9 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Nova Ocorrência
          </Button>
        </div>
      </div>

      {/* Date Navigator + Diurno/Noturno Toggle + Period Bar */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col lg:flex-row items-center justify-between gap-3">
        {/* Date Navigator */}
        <div className="flex items-center gap-2 flex-wrap justify-center lg:justify-start">
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrevDay}
            className="h-8.5 w-8.5 p-0 border-slate-200 bg-slate-50 hover:bg-white"
            title="Dia anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </Button>

          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 rounded-lg border border-slate-200">
            <CalendarIcon className="w-4 h-4 text-blue-600" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) {
                  isFollowingLiveRef.current = false;
                  setSelectedDate(e.target.value);
                }
              }}
              className="bg-transparent text-xs font-bold text-slate-800 outline-none cursor-pointer"
            />
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={handleNextDay}
            className="h-8.5 w-8.5 p-0 border-slate-200 bg-slate-50 hover:bg-white"
            title="Próximo dia"
          >
            <ChevronRight className="w-4 h-4" />
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={handleResetToCurrentShift}
            className="text-xs text-blue-600 font-semibold hover:bg-blue-50 h-8.5 px-2.5"
          >
            Hoje
          </Button>

          {/* Toggle Diurno / Noturno */}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200/80 ml-1">
            <button
              type="button"
              onClick={() => handleSelectTurno("diurno")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer",
                selectedTurno === "diurno"
                  ? "bg-white text-amber-700 shadow-xs ring-1 ring-slate-200"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <Sun className="w-3.5 h-3.5 text-amber-500" />
              Diurno (07h–19h)
            </button>
            <button
              type="button"
              onClick={() => handleSelectTurno("noturno")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer",
                selectedTurno === "noturno"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <Moon className="w-3.5 h-3.5" />
              Noturno (19h–07h)
            </button>
          </div>
        </div>

        {/* Shift Details Badge */}
        <div className="flex items-center gap-2 text-xs font-medium text-slate-600 bg-slate-50 px-3.5 py-1.5 rounded-lg border border-slate-200/70">
          <Clock className="w-3.5 h-3.5 text-blue-600" />
          <span>
            Período: <strong>{format(shiftInterval.start, "dd/MM HH:mm")}</strong> até{" "}
            <strong>{format(shiftInterval.end, "dd/MM HH:mm")}</strong>
          </span>
        </div>
      </div>

      {/* Checklist Rápido + Pendências Operacionais Automáticas */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Checklist de Conferência do Plantão */}
        <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-3.5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              <span className="text-xs font-bold text-slate-800">
                Checklist de Conferência do Turno
              </span>
              <Badge
                variant="outline"
                className={cn(
                  "text-[10px] font-bold py-0 h-5",
                  checklistDoneCount === CHECKLIST_ITEMS.length
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-slate-50 text-slate-600 border-slate-200"
                )}
              >
                {checklistDoneCount}/{CHECKLIST_ITEMS.length} conferidos
              </Badge>
            </div>

            {/* Temperatura da Geladeira */}
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
              <Thermometer className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="text-[11px] font-semibold text-slate-600">Geladeira:</span>
              <input
                type="text"
                value={tempGeladeira}
                onChange={(e) => handleTempGeladeiraChange(e.target.value)}
                placeholder="ex: 4,2 °C"
                className="w-16 bg-transparent text-[11px] font-bold text-slate-800 outline-none placeholder:text-slate-400"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CHECKLIST_ITEMS.map((item) => {
              const checked = Boolean(checklist[item.id]);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleChecklistItem(item.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer",
                    checked
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : "bg-slate-50/70 border-slate-200 text-slate-600 hover:bg-slate-100"
                  )}
                >
                  {checked ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Pendências Operacionais Automáticas */}
        <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-3.5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle
                className={cn(
                  "w-4 h-4",
                  pendenciasOperacionais.totalPendencias > 0
                    ? "text-amber-500"
                    : "text-emerald-600"
                )}
              />
              <span className="text-xs font-bold text-slate-800">
                Pendências Automáticas da Satélite
              </span>
            </div>
            <span className="text-[10px] text-slate-400 font-semibold">
              Tempo real
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div
              className={cn(
                "p-2 rounded-xl border text-center",
                pendenciasOperacionais.alertasPendentes.length > 0
                  ? "bg-rose-50/70 border-rose-200"
                  : "bg-slate-50 border-slate-200/70"
              )}
            >
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-slate-500 uppercase">
                <Bell className="w-3 h-3 text-rose-500" />
                Alertas
              </div>
              <p
                className={cn(
                  "text-base font-extrabold mt-0.5",
                  pendenciasOperacionais.alertasPendentes.length > 0
                    ? "text-rose-700"
                    : "text-slate-700"
                )}
              >
                {pendenciasOperacionais.alertasPendentes.length}
              </p>
              <p className="text-[9.5px] text-slate-500 truncate">
                Prescrições / Altas
              </p>
            </div>

            <div
              className={cn(
                "p-2 rounded-xl border text-center",
                pendenciasOperacionais.pedidosAbertos.length > 0
                  ? "bg-blue-50/70 border-blue-200"
                  : "bg-slate-50 border-slate-200/70"
              )}
            >
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-slate-500 uppercase">
                <Package className="w-3 h-3 text-blue-600" />
                Pedidos
              </div>
              <p
                className={cn(
                  "text-base font-extrabold mt-0.5",
                  pendenciasOperacionais.pedidosAbertos.length > 0
                    ? "text-blue-700"
                    : "text-slate-700"
                )}
              >
                {pendenciasOperacionais.pedidosAbertos.length}
              </p>
              <p className="text-[9.5px] text-slate-500 truncate">
                Abertos c/ Central
              </p>
            </div>

            <div
              className={cn(
                "p-2 rounded-xl border text-center",
                pendenciasOperacionais.criticosSatelite.length > 0
                  ? "bg-amber-50/70 border-amber-200"
                  : "bg-slate-50 border-slate-200/70"
              )}
            >
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-slate-500 uppercase">
                <Pill className="w-3 h-3 text-amber-600" />
                Críticos
              </div>
              <p
                className={cn(
                  "text-base font-extrabold mt-0.5",
                  pendenciasOperacionais.criticosSatelite.length > 0
                    ? "text-amber-700"
                    : "text-slate-700"
                )}
              >
                {pendenciasOperacionais.criticosSatelite.length}
              </p>
              <p className="text-[9.5px] text-slate-500 truncate">
                Saldo &le; 5 un
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Stats Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div className="space-y-0.5">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              Dispensações (Saídas)
            </p>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-extrabold text-blue-600">
                {counts.saidasQtd}
              </span>
              <span className="text-[11px] text-slate-500 font-medium">
                ({counts.totalUnidadesSaidas} un)
              </span>
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
            <PackageMinus className="w-4.5 h-4.5" />
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div className="space-y-0.5">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              Devoluções / Entradas
            </p>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-extrabold text-emerald-600">
                {counts.devolucoesQtd + counts.entradasQtd}
              </span>
              <span className="text-[11px] text-slate-500 font-medium">
                ({counts.totalUnidadesEntradas} un)
              </span>
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
            <RotateCcw className="w-4.5 h-4.5" />
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div className="space-y-0.5">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              Anotações do Plantão
            </p>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-extrabold text-blue-700">
                {counts.ocorrenciasCount}
              </span>
              <span className="text-[11px] text-slate-500 font-medium">
                ocorrências / pendências
              </span>
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center text-blue-700">
            <BookmarkCheck className="w-4.5 h-4.5" />
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div className="space-y-0.5">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              Total no Turno
            </p>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-extrabold text-slate-900">
                {counts.totalEventos}
              </span>
              <span className="text-[11px] text-slate-500 font-medium">
                registros auditados
              </span>
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700">
            <Sparkles className="w-4.5 h-4.5" />
          </div>
        </div>
      </div>

      {/* Category Pills & Search Bar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-white rounded-xl border border-slate-200/80 shadow-xs">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setActiveCategory("todos")}
            className={cn(
              "h-8 rounded-lg text-xs font-bold gap-1.5 transition-all",
              activeCategory === "todos"
                ? "bg-blue-600 text-white hover:bg-blue-700 hover:text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100"
            )}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            Tudo
            <span
              className={cn(
                "text-[10px] px-1.5 py-0.2 rounded-full font-bold",
                activeCategory === "todos"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 text-slate-700"
              )}
            >
              {counts.totalEventos}
            </span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setActiveCategory("ocorrencias")}
            className={cn(
              "h-8 rounded-lg text-xs font-bold gap-1.5 transition-all",
              activeCategory === "ocorrencias"
                ? "bg-blue-600 text-white hover:bg-blue-700 hover:text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100"
            )}
          >
            <BookmarkCheck className="w-3.5 h-3.5" />
            Anotações
            <span
              className={cn(
                "text-[10px] px-1.5 py-0.2 rounded-full font-bold",
                activeCategory === "ocorrencias"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 text-slate-700"
              )}
            >
              {counts.ocorrenciasCount}
            </span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setActiveCategory("saidas")}
            className={cn(
              "h-8 rounded-lg text-xs font-bold gap-1.5 transition-all",
              activeCategory === "saidas"
                ? "bg-blue-600 text-white hover:bg-blue-700 hover:text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100"
            )}
          >
            <PackageMinus className="w-3.5 h-3.5" />
            Saídas
            <span
              className={cn(
                "text-[10px] px-1.5 py-0.2 rounded-full font-bold",
                activeCategory === "saidas"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 text-slate-700"
              )}
            >
              {counts.saidasQtd}
            </span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setActiveCategory("devolucoes")}
            className={cn(
              "h-8 rounded-lg text-xs font-bold gap-1.5 transition-all",
              activeCategory === "devolucoes"
                ? "bg-emerald-600 text-white hover:bg-emerald-700 hover:text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100"
            )}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Devoluções / Entradas
            <span
              className={cn(
                "text-[10px] px-1.5 py-0.2 rounded-full font-bold",
                activeCategory === "devolucoes"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 text-slate-700"
              )}
            >
              {counts.devolucoesQtd + counts.entradasQtd}
            </span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setActiveCategory("altas")}
            className={cn(
              "h-8 rounded-lg text-xs font-bold gap-1.5 transition-all",
              activeCategory === "altas"
                ? "bg-amber-600 text-white hover:bg-amber-700 hover:text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100"
            )}
          >
            <LogOut className="w-3.5 h-3.5" />
            Altas
            <span
              className={cn(
                "text-[10px] px-1.5 py-0.2 rounded-full font-bold",
                activeCategory === "altas"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 text-slate-700"
              )}
            >
              {counts.altasCount}
            </span>
          </Button>
        </div>

        {/* Search Input */}
        <div className="relative flex-1 lg:max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
          <Input
            placeholder="Buscar medicamento, paciente, lote ou ocorrência..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 pr-8 h-10 bg-white border-slate-200 rounded-xl text-xs shadow-xs"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded-full"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Timeline Feed Container */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden flex-1 flex flex-col min-h-0">
        <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-bold text-xs text-slate-800">
              Linha do Tempo do Plantão
            </span>
            <span className="text-[11px] text-slate-500">
              • Exibindo <strong>{filteredEvents.length}</strong> registro(s)
            </span>
          </div>

          <div className="text-xs text-slate-600 flex items-center gap-3 flex-wrap">
            <span className="flex items-center gap-1">
              <User className="w-3.5 h-3.5 text-blue-600" />
              Entrega: <strong>{farmaceuticoNome}</strong>
            </span>
            {sucessorNome && (
              <span className="flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                Assume: <strong>{sucessorNome}</strong>
              </span>
            )}
          </div>
        </div>

        <div className="overflow-auto flex-1 p-4 space-y-2.5">
          {loadingSaidas || loadingEntradas || loadingOcorrencias ? (
            Array(5)
              .fill(0)
              .map((_, i) => (
                <div
                  key={i}
                  className="p-4 rounded-xl border border-slate-200 space-y-2"
                >
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-full" />
                </div>
              ))
          ) : filteredEvents.length === 0 ? (
            <div className="text-center py-14 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto border border-blue-100">
                <ClipboardList className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-800">
                  Nenhuma movimentação ou ocorrência registrada neste turno
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {search
                    ? "Nenhum resultado corresponde à sua pesquisa."
                    : "Saídas, devoluções, altas e anotações deste plantão aparecem aqui automaticamente."}
                </p>
              </div>
              <Button
                onClick={() => setOcorrenciaModalOpen(true)}
                size="sm"
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs gap-1.5 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                Registrar Ocorrência Manual
              </Button>
            </div>
          ) : (
            filteredEvents.map((ev) => {
              const isDevolucao = ev.tipoCategoria === "devolucao";
              const isEntrada = ev.tipoCategoria === "entrada";
              const isAlta = ev.tipoCategoria === "alta";
              const isOcorrencia = ev.tipoCategoria === "ocorrencia";
              const isResolvida = isOcorrencia && Boolean(resolvidasMap[ev.ocorrenciaId]);

              return (
                <div
                  key={ev.id}
                  className={cn(
                    "p-3.5 rounded-xl border transition-all relative flex flex-col gap-2",
                    isOcorrencia && ev.isUrgente && !isResolvida
                      ? "bg-rose-50/50 border-rose-200 border-l-4 border-l-rose-500"
                      : isOcorrencia && isResolvida
                      ? "bg-emerald-50/30 border-emerald-200/80 opacity-85"
                      : isOcorrencia
                      ? "bg-blue-50/40 border-blue-200/80 border-l-4 border-l-blue-500"
                      : isDevolucao
                      ? "bg-emerald-50/30 border-emerald-200/80"
                      : isEntrada
                      ? "bg-teal-50/30 border-teal-200/80"
                      : isAlta
                      ? "bg-amber-50/30 border-amber-200/80"
                      : "bg-white border-slate-200/80 hover:border-slate-300"
                  )}
                >
                  {/* Card Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        className={cn(
                          "w-7 h-7 rounded-lg flex items-center justify-center shrink-0",
                          isOcorrencia && ev.isUrgente && !isResolvida
                            ? "bg-rose-600 text-white"
                            : isOcorrencia
                            ? "bg-blue-600 text-white"
                            : isDevolucao
                            ? "bg-emerald-600 text-white"
                            : isEntrada
                            ? "bg-teal-600 text-white"
                            : isAlta
                            ? "bg-amber-600 text-white"
                            : "bg-blue-600 text-white"
                        )}
                      >
                        {isOcorrencia ? (
                          <BookmarkCheck className="w-4 h-4" />
                        ) : isDevolucao ? (
                          <RotateCcw className="w-4 h-4" />
                        ) : isEntrada ? (
                          <Plus className="w-4 h-4" />
                        ) : isAlta ? (
                          <LogOut className="w-4 h-4" />
                        ) : (
                          <PackageMinus className="w-4 h-4" />
                        )}
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={cn(
                            "font-bold text-xs text-slate-900",
                            isResolvida && "line-through text-slate-500"
                          )}
                        >
                          {ev.titulo}
                        </span>

                        {isOcorrencia && ev.isUrgente && (
                          <Badge className="bg-rose-600 text-white text-[9.5px] font-bold py-0 h-5">
                            URGENTE
                          </Badge>
                        )}

                        {isResolvida && (
                          <Badge className="bg-emerald-600 text-white text-[9.5px] font-bold py-0 h-5">
                            RESOLVIDA
                          </Badge>
                        )}

                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] font-bold py-0 h-5",
                            isOcorrencia
                              ? "bg-blue-50 text-blue-800 border-blue-200"
                              : isDevolucao
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : isEntrada
                              ? "bg-teal-50 text-teal-800 border-teal-200"
                              : isAlta
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : "bg-slate-100 text-slate-700 border-slate-200"
                          )}
                        >
                          {isOcorrencia
                            ? ev.subTipoOcorrencia || "Ocorrência"
                            : isDevolucao
                            ? "Devolução"
                            : isEntrada
                            ? "Entrada"
                            : isAlta
                            ? "Desospitalização"
                            : "Dispensação"}
                        </Badge>
                      </div>
                    </div>

                    {/* Time & Quick Actions */}
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                        {format(ev.date, "HH:mm:ss")}
                      </span>

                      {ev.isManual && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleOcorrenciaResolvida(ev.ocorrenciaId)}
                            className={cn(
                              "h-7 px-2 text-[11px] font-semibold gap-1",
                              isResolvida
                                ? "text-emerald-700 bg-emerald-50 hover:bg-emerald-100"
                                : "text-slate-600 hover:bg-slate-100"
                            )}
                            title={
                              isResolvida
                                ? "Reabrir pendência"
                                : "Marcar pendência como resolvida"
                            }
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {isResolvida ? "Resolvida" : "Resolver"}
                          </Button>

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              if (
                                window.confirm(
                                  "Deseja realmente remover esta anotação do plantão?"
                                )
                              ) {
                                deleteOcorrenciaMutation.mutate(ev.raw.id);
                              }
                            }}
                            className="h-7 w-7 p-0 text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                            title="Excluir esta anotação"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Technical description text */}
                  <div className="pl-9 text-xs text-slate-700 leading-relaxed">
                    {ev.textoTecnico}
                  </div>

                  {/* Details Pill Footnotes */}
                  <div className="pl-9 flex flex-wrap items-center gap-2 pt-0.5">
                    {ev.medicamento && ev.medicamento !== "N/A" && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                        <Pill className="w-3 h-3 text-slate-400" />
                        {ev.medicamento}
                      </span>
                    )}

                    {ev.lote && ev.lote !== "N/A" && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md font-mono">
                        Lote: {ev.lote}
                      </span>
                    )}

                    {ev.quantidade > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded-md">
                        Qtd: {ev.quantidade} un
                      </span>
                    )}

                    {ev.setorOuPaciente && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                        <Building2 className="w-3 h-3 text-slate-400" />
                        {ev.setorOuPaciente}
                      </span>
                    )}

                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 ml-auto font-mono">
                      Resp: {ev.responsavel}{" "}
                      {ev.responsavelCrf ? `(${ev.responsavelCrf})` : ""}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ─── MODAL: NOVA OCORRÊNCIA MANUAL ─────────────────────────────────── */}
      <Dialog open={ocorrenciaModalOpen} onOpenChange={setOcorrenciaModalOpen}>
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-blue-600" />
              Nova Ocorrência / Anotação do Plantão
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Registre intercorrências, pendências para o próximo turno ou alertas técnicos.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 py-2">
            {/* Modelos Rápidos */}
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
                Modelos Rápidos (1 clique)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() =>
                      setNovaOcorrencia({
                        tipo: tpl.tipo,
                        prioridade: tpl.prioridade,
                        titulo: tpl.titulo,
                        descricao: tpl.descricao,
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 border border-slate-200 text-[11px] font-semibold text-slate-700 transition-colors cursor-pointer"
                  >
                    + {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Classificação *
                </label>
                <Select
                  value={novaOcorrencia.tipo}
                  onValueChange={(val) =>
                    setNovaOcorrencia((prev) => ({ ...prev, tipo: val }))
                  }
                >
                  <SelectTrigger className="text-xs h-9.5">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    <SelectItem value="Pendência para o Próximo Plantão">
                      Pendência para o Próximo Plantão
                    </SelectItem>
                    <SelectItem value="Intercorrência Clínica / Paciente">
                      Intercorrência Clínica / Paciente
                    </SelectItem>
                    <SelectItem value="Alerta de Saldo / Medicamento Crítico">
                      Alerta de Saldo / Medicamento Crítico
                    </SelectItem>
                    <SelectItem value="Farmacovigilância / Reação Adversa (RAM)">
                      Farmacovigilância / Reação Adversa
                    </SelectItem>
                    <SelectItem value="Observação Administrativa / Geral">
                      Observação Administrativa / Geral
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Prioridade
                </label>
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200 h-9.5">
                  <button
                    type="button"
                    onClick={() =>
                      setNovaOcorrencia((prev) => ({ ...prev, prioridade: "Normal" }))
                    }
                    className={cn(
                      "rounded-md text-xs font-bold transition-all cursor-pointer",
                      novaOcorrencia.prioridade === "Normal"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500"
                    )}
                  >
                    Normal
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setNovaOcorrencia((prev) => ({ ...prev, prioridade: "Urgente" }))
                    }
                    className={cn(
                      "rounded-md text-xs font-bold transition-all cursor-pointer",
                      novaOcorrencia.prioridade === "Urgente"
                        ? "bg-rose-600 text-white shadow-xs"
                        : "text-slate-500"
                    )}
                  >
                    Urgente
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Título ou Assunto Resumido *
              </label>
              <Input
                placeholder="Ex: Pendência de conferência armário Portaria 344 / Falta de item..."
                value={novaOcorrencia.titulo}
                onChange={(e) =>
                  setNovaOcorrencia((prev) => ({ ...prev, titulo: e.target.value }))
                }
                className="text-xs h-9.5"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Descrição Técnica Detalhada *
              </label>
              <Textarea
                rows={4}
                placeholder="Descreva de forma clara e técnica o ocorrido ou a orientação para o farmacêutico que assumirá o próximo turno..."
                value={novaOcorrencia.descricao}
                onChange={(e) =>
                  setNovaOcorrencia((prev) => ({ ...prev, descricao: e.target.value }))
                }
                className="text-xs resize-none"
              />
            </div>

            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-center justify-between">
              <span>
                Responsável Técnico: <strong>{farmaceuticoNome}</strong>
              </span>
              <span className="font-mono text-slate-500">{farmaceuticoCrf}</span>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setOcorrenciaModalOpen(false)}
              className="text-xs"
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              onClick={() => createOcorrenciaMutation.mutate(novaOcorrencia)}
              disabled={createOcorrenciaMutation.isPending}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs gap-1.5 shadow-sm"
            >
              <SendHorizontal className="w-3.5 h-3.5" />
              Salvar Ocorrência
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── MODAL: FARMACÊUTICOS DO PLANTÃO (ENTREGA & ASSUME) ─────────────── */}
      <Dialog
        open={farmaceuticoModalOpen}
        onOpenChange={setFarmaceuticoModalOpen}
      >
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <User className="w-5 h-5 text-blue-600" />
              Responsáveis pela Passagem de Plantão
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Esses dados constarão no cabeçalho e nas assinaturas do relatório oficial A4.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2.5 p-3 rounded-xl bg-blue-50/50 border border-blue-100">
              <p className="text-[11px] font-bold text-blue-800 uppercase tracking-wider">
                Farmacêutico(a) que ENTREGA o Plantão
              </p>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Nome Completo *
                </label>
                <Input
                  value={farmaceuticoNome}
                  onChange={(e) => setFarmaceuticoNome(e.target.value)}
                  placeholder="Ex: Dr. Carlos Eduardo de Souza"
                  className="text-xs h-9 bg-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Registro CRF *
                </label>
                <Input
                  value={farmaceuticoCrf}
                  onChange={(e) => setFarmaceuticoCrf(e.target.value)}
                  placeholder="Ex: CRF-SP 45.291"
                  className="text-xs h-9 font-mono bg-white"
                />
              </div>
            </div>

            <div className="space-y-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Farmacêutico(a) que ASSUME o Plantão (Opcional)
              </p>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Nome do Sucessor
                </label>
                <Input
                  value={sucessorNome}
                  onChange={(e) => setSucessorNome(e.target.value)}
                  placeholder="Ex: Dra. Mariana Alves"
                  className="text-xs h-9 bg-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Registro CRF do Sucessor
                </label>
                <Input
                  value={sucessorCrf}
                  onChange={(e) => setSucessorCrf(e.target.value)}
                  placeholder="Ex: CRF-SP 62.104"
                  className="text-xs h-9 font-mono bg-white"
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setFarmaceuticoModalOpen(false)}
              className="text-xs"
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              onClick={() => {
                try {
                  const curr = JSON.parse(
                    localStorage.getItem("pharma_user") || "{}"
                  );
                  curr.full_name = farmaceuticoNome;
                  curr.crf = farmaceuticoCrf;
                  localStorage.setItem("pharma_user", JSON.stringify(curr));
                  localStorage.setItem(
                    STORAGE_SUCESSOR_PREFIX + shiftStorageKey,
                    JSON.stringify({ nome: sucessorNome, crf: sucessorCrf })
                  );
                } catch (e) {
                  console.warn(e);
                }
                setFarmaceuticoModalOpen(false);
                toast.success("Dados dos farmacêuticos salvos para este plantão!");
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs"
            >
              Salvar Dados
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── ESTILOS ESPECÍFICOS PARA IMPRESSÃO EM 1 ÚNICA FOLHA A4 ─────────── */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 6mm 8mm;
          }
          body * {
            visibility: hidden !important;
          }
          #printable-plantao-sheet, #printable-plantao-sheet * {
            visibility: visible !important;
          }
          #printable-plantao-sheet {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 194mm !important;
            max-height: 284mm !important;
            height: 284mm !important;
            margin: 0 !important;
            padding: 3mm 5mm !important;
            box-sizing: border-box !important;
            overflow: hidden !important;
            background: white !important;
            color: #0f172a !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            page-break-after: avoid !important;
            page-break-inside: avoid !important;
          }
        }
      `}</style>

      {/* ─── RELATÓRIO OFICIAL PARA IMPRESSÃO / PDF (1 ÚNICA FOLHA A4) ─────────── */}
      <div
        style={{
          position: "fixed",
          left: "-9999px",
          top: "0",
          width: "210mm",
          zIndex: -9999,
          pointerEvents: "none",
          opacity: 1,
        }}
      >
        <div
          id="printable-plantao-sheet"
          ref={printRef}
          className="w-[210mm] max-h-[296mm] h-[296mm] p-[8mm] box-border bg-white text-slate-900 flex flex-col justify-between overflow-hidden text-[10px]"
          style={{
            width: "210mm",
            height: "296mm",
            maxHeight: "296mm",
            boxSizing: "border-box",
            backgroundColor: "#ffffff",
          }}
        >
          {/* Topo e Conteúdo */}
          <div className="space-y-2 flex-1 flex flex-col min-h-0">
            {/* Cabeçalho Institucional Oficial (SP / CAIS) */}
            <div className="border-b-2 border-slate-800 pb-2 flex justify-between items-center gap-3">
              <div className="flex items-center gap-2.5">
                {logoSrc && (
                  <img
                    src={logoSrc}
                    alt="Brasão Institucional"
                    className="h-12 w-auto object-contain shrink-0"
                  />
                )}
                <div className="leading-tight">
                  <p className="text-[8.5px] font-bold uppercase tracking-wider text-slate-600">
                    {headerCfg.estado || "GOVERNO DO ESTADO DE SÃO PAULO"}
                  </p>
                  <p className="text-[11px] font-black text-slate-900 uppercase">
                    {headerCfg.hospital || "CAIS CLEMENTE FERREIRA DE LINS"}
                  </p>
                  <p className="text-[8px] text-slate-500">
                    {headerCfg.endereco ||
                      "Estrada Lins-Guaiçara, S/N – KM 04 · CEP 16400-970 · Lins/SP"}
                  </p>
                  <p className="text-[9.5px] font-extrabold text-blue-900 uppercase mt-0.5 tracking-wide">
                    PASSAGEM DE PLANTÃO — FARMÁCIA SATÉLITE
                  </p>
                </div>
              </div>

              <div className="text-right text-[9.5px] font-mono text-slate-600 leading-tight shrink-0">
                <p>
                  Data:{" "}
                  <strong className="text-slate-900">
                    {format(parseISO(selectedDate), "dd/MM/yyyy")}
                  </strong>
                </p>
                <p>
                  Turno:{" "}
                  <strong className="text-blue-900">
                    {selectedTurno === "diurno"
                      ? "DIURNO (07h–19h)"
                      : "NOTURNO (19h–07h)"}
                  </strong>
                </p>
                <p>{shiftInterval.periodoFormatado}</p>
                <p className="text-[8.5px] text-slate-400 mt-0.5">
                  Emissão: {format(new Date(), "dd/MM/yyyy HH:mm")}
                </p>
              </div>
            </div>

            {/* Responsáveis */}
            <div className="p-2 bg-slate-50 rounded-md border border-slate-200 grid grid-cols-2 gap-3 text-[10px]">
              <div>
                <span className="text-[8.5px] text-slate-500 uppercase font-bold block">
                  Farmacêutico(a) que Entrega o Plantão
                </span>
                <p className="font-bold text-slate-900">
                  {farmaceuticoNome}{" "}
                  <span className="font-mono text-slate-600 font-normal">
                    ({farmaceuticoCrf})
                  </span>
                </p>
              </div>
              <div className="text-right">
                <span className="text-[8.5px] text-slate-500 uppercase font-bold block">
                  Farmacêutico(a) que Assume o Plantão
                </span>
                <p className="font-bold text-slate-900">
                  {sucessorNome || "A definir na assinatura"}{" "}
                  {sucessorCrf && (
                    <span className="font-mono text-slate-600 font-normal">
                      ({sucessorCrf})
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* Quadro Estatístico + Pendências */}
            <div className="grid grid-cols-5 gap-1.5 text-center">
              <div className="p-1.5 border border-slate-200 rounded bg-slate-50">
                <span className="text-[8px] text-slate-500 uppercase font-bold block">
                  Dispensações
                </span>
                <p className="text-[11px] font-black text-blue-800">
                  {counts.saidasQtd} ({counts.totalUnidadesSaidas} un)
                </p>
              </div>
              <div className="p-1.5 border border-slate-200 rounded bg-slate-50">
                <span className="text-[8px] text-slate-500 uppercase font-bold block">
                  Devoluções / Ent.
                </span>
                <p className="text-[11px] font-black text-emerald-700">
                  {counts.devolucoesQtd + counts.entradasQtd} (
                  {counts.totalUnidadesEntradas} un)
                </p>
              </div>
              <div className="p-1.5 border border-slate-200 rounded bg-slate-50">
                <span className="text-[8px] text-slate-500 uppercase font-bold block">
                  Alertas Pendentes
                </span>
                <p className="text-[11px] font-black text-rose-700">
                  {pendenciasOperacionais.alertasPendentes.length}
                </p>
              </div>
              <div className="p-1.5 border border-slate-200 rounded bg-slate-50">
                <span className="text-[8px] text-slate-500 uppercase font-bold block">
                  Pedidos Central
                </span>
                <p className="text-[11px] font-black text-blue-700">
                  {pendenciasOperacionais.pedidosAbertos.length}
                </p>
              </div>
              <div className="p-1.5 border border-slate-200 rounded bg-slate-50">
                <span className="text-[8px] text-slate-500 uppercase font-bold block">
                  Itens Críticos (&le;5)
                </span>
                <p className="text-[11px] font-black text-amber-700">
                  {pendenciasOperacionais.criticosSatelite.length}
                </p>
              </div>
            </div>

            {/* Checklist de Conferência */}
            <div className="p-2 rounded border border-slate-200 bg-white">
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-[9px] uppercase tracking-wider text-slate-800">
                  Checklist de Conferência do Plantão ({checklistDoneCount}/
                  {CHECKLIST_ITEMS.length})
                </span>
                {tempGeladeira && (
                  <span className="font-mono text-[9px] font-bold text-slate-700">
                    Temp. Geladeira: {tempGeladeira}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[9px]">
                {CHECKLIST_ITEMS.map((item) => (
                  <span key={item.id} className="inline-flex items-center gap-1">
                    <strong>{checklist[item.id] ? "[X]" : "[ ]"}</strong>{" "}
                    {item.label}
                  </span>
                ))}
              </div>
            </div>

            {/* Seção 1: Ocorrências e Pendências */}
            <div>
              <h3 className="font-bold text-[9.5px] uppercase tracking-wider text-slate-800 border-b border-slate-300 pb-0.5 mb-1 flex items-center justify-between">
                <span>1. Ocorrências e Pendências para o Próximo Plantão</span>
                <span className="text-[8.5px] font-normal text-slate-600 font-mono">
                  ({ocorrenciasParaImpressao.length} registro(s))
                </span>
              </h3>
              {ocorrenciasParaImpressao.length === 0 ? (
                <div className="p-1.5 bg-slate-50 rounded border border-slate-200 text-center text-slate-500 italic text-[9px]">
                  Nenhuma pendência ou intercorrência manual registrada neste plantão. Plantão decorrido sem alterações.
                </div>
              ) : (
                <div className="space-y-1">
                  {ocorrenciasParaImpressao.slice(0, 5).map((oco, idx) => (
                    <div
                      key={idx}
                      className={cn(
                        "p-1.5 rounded border text-[9px]",
                        oco.isUrgente
                          ? "bg-rose-50/70 border-rose-300"
                          : "bg-slate-50 border-slate-200"
                      )}
                    >
                      <div className="flex justify-between font-bold text-slate-900">
                        <span>
                          {oco.isUrgente ? "[URGENTE] " : ""}[
                          {oco.subTipoOcorrencia}] {oco.titulo}
                          {resolvidasMap[oco.ocorrenciaId] ? " (RESOLVIDA)" : ""}
                        </span>
                        <span className="font-mono text-[8.5px] text-slate-500">
                          {format(oco.date, "HH:mm")}
                        </span>
                      </div>
                      <p className="mt-0.5 text-slate-700 leading-snug line-clamp-2">
                        {oco.textoTecnico}
                      </p>
                    </div>
                  ))}
                  {ocorrenciasParaImpressao.length > 5 && (
                    <p className="text-[8.5px] text-slate-600 italic text-center">
                      + {ocorrenciasParaImpressao.length - 5} outra(s) ocorrência(s)
                      registrada(s) em sistema.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Seção 2: Registro Cronológico de Movimentações */}
            <div className="flex-1 flex flex-col min-h-0">
              <h3 className="font-bold text-[9.5px] uppercase tracking-wider text-slate-800 border-b border-slate-300 pb-0.5 mb-1 flex items-center justify-between">
                <span>2. Registro Técnico de Movimentações do Turno</span>
                <span className="text-[8.5px] font-normal text-slate-500 font-mono">
                  ({movimentacoesParaImpressao.length} registro(s))
                </span>
              </h3>
              <div className="overflow-hidden border border-slate-200 rounded">
                <table className="w-full text-[8.5px] border-collapse">
                  <thead>
                    <tr className="bg-slate-800 text-white font-bold">
                      <th className="py-1 px-1.5 text-left w-12">Hora</th>
                      <th className="py-1 px-1.5 text-left w-16">Tipo</th>
                      <th className="py-1 px-1.5 text-left">
                        Descrição Técnica / Medicamento
                      </th>
                      <th className="py-1 px-1.5 text-center w-12">Qtd</th>
                      <th className="py-1 px-1.5 text-left w-24">Destino</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movimentacoesParaImpressao.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="text-center py-2.5 text-slate-400 italic"
                        >
                          Nenhuma movimentação de saída ou devolução registrada neste turno.
                        </td>
                      </tr>
                    ) : (
                      movimentacoesParaImpressao.slice(0, 10).map((ev, idx) => (
                        <tr key={idx} className="border-b border-slate-200">
                          <td className="py-1 px-1.5 font-mono text-slate-600">
                            {format(ev.date, "HH:mm")}
                          </td>
                          <td className="py-1 px-1.5 font-bold uppercase">
                            <span
                              className={cn(
                                ev.tipoCategoria === "saida"
                                  ? "text-blue-700"
                                  : ev.tipoCategoria === "devolucao"
                                  ? "text-emerald-700"
                                  : ev.tipoCategoria === "alta"
                                  ? "text-amber-700"
                                  : "text-slate-700"
                              )}
                            >
                              {ev.tipoCategoria}
                            </span>
                          </td>
                          <td className="py-1 px-1.5 truncate max-w-[290px]">
                            {ev.textoTecnico}
                          </td>
                          <td className="py-1 px-1.5 text-center font-bold">
                            {ev.quantidade > 0 ? `${ev.quantidade} un` : "-"}
                          </td>
                          <td className="py-1 px-1.5 truncate max-w-[100px]">
                            {ev.setorOuPaciente}
                          </td>
                        </tr>
                      ))
                    )}
                    {movimentacoesParaImpressao.length > 10 && (
                      <tr className="bg-slate-50">
                        <td
                          colSpan={5}
                          className="py-1 px-2 text-center text-[8px] text-slate-500 italic"
                        >
                          [... e mais {movimentacoesParaImpressao.length - 10}{" "}
                          movimentação(ões) auditadas em sistema ...]
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Rodapé com Assinaturas Oficiais */}
          <div className="pt-2 border-t border-slate-300 shrink-0">
            <div className="grid grid-cols-2 gap-6 text-center text-[9px]">
              <div className="space-y-3">
                <div className="border-b border-slate-400 w-4/5 mx-auto" />
                <div>
                  <p className="font-bold text-slate-900 text-[10.5px]">
                    {farmaceuticoNome}
                  </p>
                  <p className="text-[9px] text-slate-500 font-mono">
                    CRF: {farmaceuticoCrf}
                  </p>
                  <p className="text-[8px] text-slate-500 uppercase font-semibold mt-0.5">
                    Farmacêutico(a) que ENTREGA o Plantão
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="border-b border-slate-400 w-4/5 mx-auto" />
                <div>
                  <p className="font-bold text-slate-900 text-[10.5px]">
                    {sucessorNome || "Farmacêutico(a) Sucessor"}
                  </p>
                  <p className="text-[9px] text-slate-500 font-mono">
                    CRF: {sucessorCrf || "_______________________"}
                  </p>
                  <p className="text-[8px] text-slate-500 uppercase font-semibold mt-0.5">
                    Farmacêutico(a) que ASSUME o Plantão
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-1.5 text-center text-[7.5px] text-slate-400 font-mono">
              Documento emitido pelo Sistema ZORION SAÚDE •{" "}
              {headerCfg.hospital || "CAIS Clemente Ferreira de Lins"} • Folha Única
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
