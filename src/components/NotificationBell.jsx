import { useEffect, useMemo, useRef, useState } from "react";
import { db } from "@/api/db";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listen } from "@tauri-apps/api/event";
import { toast } from "sonner";
import {
  Bell,
  ShoppingCart,
  ArrowRight,
  PackageCheck,
  Ban,
  X,
  Check,
  CheckCheck,
  Stethoscope,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useLocation } from "react-router-dom";
import {
  classeDoTipo,
  normalizarNotificacao,
  notificacaoPendente,
  STATUS_RESOLVIDA,
} from "@/utils/notificacaoUtils";

// Singleton AudioContext para evitar limite de contextos do navegador/WebView
let sharedAudioCtx = null;

function getSharedAudioContext() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

// Desbloqueia o áudio na primeira interação do usuário com a janela
if (typeof window !== "undefined") {
  const unlockAudio = () => {
    try {
      const ctx = getSharedAudioContext();
      if (ctx && ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
    } catch {
      // ignore
    }
  };
  window.addEventListener("pointerdown", unlockAudio, { passive: true });
  window.addEventListener("keydown", unlockAudio, { passive: true });
}

// Som suave (2 tons: D5 -> A5) para novas prescrições e pedidos normais
export async function playNotificationChime() {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(587.33, now);
    gain1.gain.setValueAtTime(0.26, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.26);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(880, now + 0.13);
    gain2.gain.setValueAtTime(0.32, now + 0.13);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.13);
    osc2.stop(now + 0.5);
  } catch (e) {
    console.warn("Chime playback error:", e);
  }
}

// Som urgente (3 tons ascendentes) para suspensões, alterações, cancelamentos e urgências
export async function playUrgentNotificationChime() {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    const now = ctx.currentTime;

    const tones = [
      { freq: 880, start: 0, end: 0.16, vol: 0.32 },
      { freq: 1174.66, start: 0.18, end: 0.36, vol: 0.36 },
      { freq: 1396.91, start: 0.38, end: 0.68, vol: 0.4 },
    ];

    tones.forEach(({ freq, start, end, vol }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(vol, now + start);
      gain.gain.exponentialRampToValueAtTime(0.001, now + end);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + end + 0.02);
    });
  } catch (e) {
    console.warn("Urgent chime error:", e);
  }
}

export function NotificationBell({ activeSection }) {
  const queryClient = useQueryClient();
  const location = useLocation();
  const seenKeysRef = useRef(new Set());
  const initializedRef = useRef(false);

  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem("zorion_notif_muted") === "1";
    } catch {
      return false;
    }
  });

  const toggleMute = (e) => {
    if (e) e.stopPropagation();
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("zorion_notif_muted", next ? "1" : "0");
      } catch {
        // ignore
      }
      if (!next) {
        playNotificationChime();
      }
      return next;
    });
  };

  // Resolve o módulo ativo atual
  let moduleKey = activeSection?.id;
  if (!moduleKey) {
    try {
      moduleKey = sessionStorage.getItem("zorion_active_section");
    } catch {
      // ignore
    }
  }
  if (!moduleKey) {
    const path = (location.pathname + location.hash).toLowerCase();
    if (path.includes("satelite") || path.includes("pacientesmedicao")) moduleKey = "satelite";
    else if (path.includes("enfermagem")) moduleKey = "enfermagem";
    else if (path.includes("medico")) moduleKey = "medico";
    else if (path.includes("terapiaocupacional")) moduleKey = "terapia_ocupacional";
    else if (path.includes("servicosocial")) moduleKey = "servico_social";
    else if (path.includes("/nir")) moduleKey = "nir";
    else if (path.includes("recepcao")) moduleKey = "recepcao";
    else if (path.includes("rh")) moduleKey = "rh";
    else if (path.includes("diretoria")) moduleKey = "diretoria";
    else if (path.includes("etiquetadora")) moduleKey = "etiquetadora";
    else if (path.includes("separacao")) moduleKey = "separacao";
    else if (path.includes("responsaveltecnico")) moduleKey = "rt";
    else moduleKey = "estoque";
  }

  const isSatelite = moduleKey === "satelite";
  const isCentral = moduleKey === "estoque";
  const isEnfermagem = moduleKey === "enfermagem";
  const isMedico = moduleKey === "medico";
  const isNir = moduleKey === "nir";
  const isSeparacao = moduleKey === "separacao";
  // A Separação também precisa saber de prescrição nova/alterada/suspensa:
  // é ela quem monta a grade e bipa as unidades daquele paciente.
  const receivesPrescNotifs = isSatelite || isEnfermagem || isMedico || isSeparacao;
  const shouldPlaySound =
    !muted && (isSatelite || isCentral || isEnfermagem || isNir || isSeparacao);

  // Pedidos cancelados dispensados pela farmácia satélite
  const [dismissedCancelled, setDismissedCancelled] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("zorion_dismissed_cancelled") || "[]");
    } catch {
      return [];
    }
  });

  // Prescrições dispensadas localmente na Enfermagem (sem resolver o alerta da Farmácia Satélite)
  const [dismissedEnfNotifs, setDismissedEnfNotifs] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("zorion_dismissed_enf_notifs") || "[]");
    } catch {
      return [];
    }
  });

  const handleDismissCancelled = (pedidoId, e) => {
    if (e) e.stopPropagation();
    setDismissedCancelled((prev) => {
      const updated = [...new Set([...prev, pedidoId])];
      try {
        localStorage.setItem("zorion_dismissed_cancelled", JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  };

  // Escuta eventos PostgreSQL LISTEN/NOTIFY via Tauri para atualização instantânea (< 100ms)
  useEffect(() => {
    let unlistenDb = null;
    let mounted = true;

    const refresh = () => {
      if (!mounted) return;
      if (isSatelite || isCentral) {
        queryClient.invalidateQueries({ queryKey: ["pedidos_satelite"] });
      }
      if (receivesPrescNotifs) {
        queryClient.invalidateQueries({ queryKey: ["notificacoes_farmacia_bell"] });
      }
      if (isNir) {
        queryClient.invalidateQueries({ queryKey: ["recepcao-atendimentos-bell"] });
      }
    };

    (async () => {
      try {
        unlistenDb = await listen("db_update", refresh);
      } catch {
        // fora do runtime Tauri (browser dev), o polling cobre
      }
    })();

    return () => {
      mounted = false;
      if (typeof unlistenDb === "function") unlistenDb();
    };
  }, [queryClient, isSatelite, isCentral, receivesPrescNotifs, isNir]);

  // Pedidos Satélite <-> Central (polling 2s + LISTEN/NOTIFY)
  const { data: pedidos = [] } = useQuery({
    queryKey: ["pedidos_satelite"],
    enabled: isSatelite || isCentral,
    queryFn: async () => {
      try {
        const all = await db.entities.PedidoSatelite.list("-created_at");
        return Array.isArray(all) ? all : [];
      } catch {
        return [];
      }
    },
    refetchInterval: 2000,
  });

  // Notificações de prescrições médicas (Satélite, Enfermagem e acompanhamento no Médico)
  const { data: notificacoesFarmacia = [] } = useQuery({
    queryKey: ["notificacoes_farmacia_bell"],
    enabled: receivesPrescNotifs,
    queryFn: async () => {
      try {
        const all = await db.entities.NotificacaoFarmacia.list("-created_at");
        return Array.isArray(all) ? all : [];
      } catch {
        try {
          const all = await db.entities.NotificacaoFarmacia.list();
          return Array.isArray(all) ? all : [];
        } catch {
          return [];
        }
      }
    },
    refetchInterval: 2000,
  });

  const pendingNotificacoesMedico = useMemo(() => {
    if (!receivesPrescNotifs) return [];
    return (notificacoesFarmacia || [])
      .filter((n) => !n.deleted_at)
      .map(normalizarNotificacao)
      .filter(notificacaoPendente)
      .filter((n) => !(isEnfermagem && dismissedEnfNotifs.includes(n.id)))
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  }, [notificacoesFarmacia, receivesPrescNotifs, isEnfermagem, dismissedEnfNotifs]);

  const handleDismissNotificacaoMedico = async (notifId, e) => {
    if (e) e.stopPropagation();
    if (isEnfermagem) {
      setDismissedEnfNotifs((prev) => {
        const updated = [...new Set([...prev, notifId])];
        try {
          localStorage.setItem("zorion_dismissed_enf_notifs", JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
      return;
    }
    try {
      await db.entities.NotificacaoFarmacia.update(notifId, {
        status: STATUS_RESOLVIDA,
      });
      queryClient.invalidateQueries({ queryKey: ["notificacoes_farmacia_bell"] });
      queryClient.invalidateQueries({ queryKey: ["medico-notificacoes"] });
    } catch (err) {
      console.error("Erro ao atender notificacao de prescricao:", err);
    }
  };

  const handleDismissAllPrescricoes = async (e) => {
    if (e) e.stopPropagation();
    if (pendingNotificacoesMedico.length === 0) return;

    if (isEnfermagem) {
      const ids = pendingNotificacoesMedico.map((n) => n.id);
      setDismissedEnfNotifs((prev) => {
        const updated = [...new Set([...prev, ...ids])];
        try {
          localStorage.setItem("zorion_dismissed_enf_notifs", JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
      return;
    }

    try {
      await Promise.all(
        pendingNotificacoesMedico.map((n) =>
          db.entities.NotificacaoFarmacia.update(n.id, { status: STATUS_RESOLVIDA })
        )
      );
      queryClient.invalidateQueries({ queryKey: ["notificacoes_farmacia_bell"] });
      queryClient.invalidateQueries({ queryKey: ["medico-notificacoes"] });
      toast.success("Notificações de prescrição marcadas como cientes.");
    } catch (err) {
      console.error("Erro ao marcar notificações como cientes:", err);
    }
  };

  // Separação estrita por módulo:
  // - ESTOQUE CENTRAL: Pedidos pendentes/em separação vindos da Satélite
  // - FARMÁCIA SATÉLITE: Prescrições médicas + Pedidos separados/cancelados pela Central
  // - ENFERMAGEM: Prescrições médicas (novas, alterações, suspensões)
  // - MÉDICO: Acompanhamento silencioso das notificações pendentes na farmácia
  const { pendingPedidos, readyPedidos, cancelledPedidos } = useMemo(() => {
    const now = Date.now();
    let pending = [];
    let ready = [];
    let cancelled = [];

    if (isCentral) {
      pending = pedidos.filter(
        (p) => p.status === "Pendente" || p.status === "Em Separação"
      );
    } else if (isSatelite) {
      ready = pedidos.filter(
        (p) => p.status === "Separado" || p.status === "Entregue"
      );
      cancelled = pedidos.filter((p) => {
        if (p.status !== "Cancelado") return false;
        if (dismissedCancelled.includes(p.id)) return false;
        const cancelTime = p.data_cancelamento
          ? new Date(p.data_cancelamento).getTime()
          : p.created_at
          ? new Date(p.created_at).getTime()
          : 0;
        return now - cancelTime < 24 * 60 * 60 * 1000;
      });
    }

    return {
      pendingPedidos: pending,
      readyPedidos: ready,
      cancelledPedidos: cancelled,
    };
  }, [pedidos, isCentral, isSatelite, dismissedCancelled]);

  // Notificações de pacientes encaminhados pela Recepção para o NIR
  const { data: recepcaoAtendimentos = [] } = useQuery({
    queryKey: ["recepcao-atendimentos-bell"],
    enabled: isNir,
    queryFn: async () => {
      try {
        const all = await db.entities.RecepcaoAtendimento.list("-hora_chegada");
        return Array.isArray(all) ? all : [];
      } catch {
        return [];
      }
    },
    refetchInterval: 2500,
  });

  const pendingRecepcaoNir = useMemo(() => {
    if (!isNir) return [];
    return (recepcaoAtendimentos || []).filter(
      (a) => !a.deleted_at && a.status === "Aguardando NIR"
    );
  }, [recepcaoAtendimentos, isNir]);

  const count =
    pendingPedidos.length +
    readyPedidos.length +
    cancelledPedidos.length +
    pendingNotificacoesMedico.length +
    pendingRecepcaoNir.length;

  // Lista estruturada de alertas ativos para detecção precisa de NOVOS alertas (sem tocar ao dispensar!)
  const activeAlertItems = useMemo(() => {
    const items = [];
    pendingRecepcaoNir.forEach((a) => {
      items.push({
        key: `rec-nir:${a.id}:${a.status}`,
        urgent: a.prioridade === "Urgente",
        title: `Novo paciente da Recepção — ${a.paciente_nome || "Paciente"}`,
        description: `${a.origem_chegada || "Chegada"}${a.prioridade ? ` · ${a.prioridade}` : ""}`,
        route: "#/NIR?tab=acolhimento",
      });
    });
    pendingNotificacoesMedico.forEach((n) => {
      const classe = classeDoTipo(n.tipo);
      items.push({
        key: `presc:${n.id}:${n.status}`,
        urgent: ["suspensao", "alteracao"].includes(classe),
        title: `${n.tipo || "Nova prescrição"} — ${n.pacienteNome || "Paciente"}`,
        description: `${n.medicamentoNome || "Medicamento"}${n.alaNome ? ` · Ala ${n.alaNome}` : ""}${n.medicoNome ? ` · ${n.medicoNome}` : ""}`,
        route: isMedico
          ? "#/Medico"
          : isEnfermagem
          ? "#/Enfermagem"
          : "#/PacientesMedicao",
      });
    });
    pendingPedidos.forEach((p) => {
      items.push({
        key: `ped-central:${p.id}:${p.status}`,
        urgent: p.prioridade === "Emergência" || p.prioridade === "Urgente",
        title: `Pedido da Satélite ${p.codigo || ""}`,
        description: `Ala/Setor: ${p.ala_nome || "-"} · ${p.status}`,
        route: "#/Movimentacoes?tab=pedidos_satelite",
      });
    });
    readyPedidos.forEach((p) => {
      items.push({
        key: `ped-ready:${p.id}:${p.status}`,
        urgent: false,
        title: `Pedido pronto para recebimento: ${p.codigo || ""}`,
        description: `Ala: ${p.ala_nome || "-"} · ${p.status}`,
        route: "#/SateliteMovimentacoes?tab=pedidos",
      });
    });
    cancelledPedidos.forEach((p) => {
      items.push({
        key: `ped-cancel:${p.id}:${p.data_cancelamento || ""}`,
        urgent: true,
        title: `Pedido cancelado pela Central: ${p.codigo || ""}`,
        description: p.motivo_cancelamento || `Ala: ${p.ala_nome || "-"}`,
        route: "#/SateliteMovimentacoes?tab=pedidos",
      });
    });
    return items;
  }, [pendingRecepcaoNir, pendingNotificacoesMedico, pendingPedidos, readyPedidos, cancelledPedidos, isEnfermagem, isMedico]);

  // Toca som e exibe toast SOMENTE quando chegam itens realmente NOVOS (ou 1x ao logar se houver pendentes)
  useEffect(() => {
    const currentKeys = new Set(activeAlertItems.map((i) => i.key));

    if (!initializedRef.current) {
      // Primeira carga: registra tudo o que já existe; toca 1x se houver alertas pendentes no módulo
      if (activeAlertItems.length > 0) {
        initializedRef.current = true;
        seenKeysRef.current = currentKeys;
        if (shouldPlaySound) {
          const anyUrgent = activeAlertItems.some((i) => i.urgent);
          if (anyUrgent) playUrgentNotificationChime();
          else playNotificationChime();
        }
      }
      return;
    }

    const newItems = activeAlertItems.filter((i) => !seenKeysRef.current.has(i.key));
    seenKeysRef.current = currentKeys;

    if (newItems.length > 0 && shouldPlaySound) {
      const anyUrgent = newItems.some((i) => i.urgent);
      if (anyUrgent) {
        playUrgentNotificationChime();
      } else {
        playNotificationChime();
      }

      const first = newItems[0];
      const extra = newItems.length > 1 ? ` (+${newItems.length - 1})` : "";
      const toastFn = anyUrgent ? toast.warning : toast.info;
      toastFn(`${first.title}${extra}`, {
        description: first.description,
        duration: 7000,
        action: {
          label: "Abrir",
          onClick: () => {
            window.location.hash = first.route;
          },
        },
      });
    }
  }, [activeAlertItems, shouldPlaySound]);

  // Marca como inicializado após 2.5s mesmo se não havia alertas no login, para que a 1ª nova notificação já toque + exiba toast
  useEffect(() => {
    const timer = setTimeout(() => {
      initializedRef.current = true;
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  const handleNavigateToCentral = () => {
    window.location.hash = "#/Movimentacoes?tab=pedidos_satelite";
  };

  const handleNavigateToSatelite = () => {
    window.location.hash = "#/SateliteMovimentacoes?tab=pedidos";
  };

  const headerTitle = isMedico
    ? "Notificações do Médico"
    : isCentral
    ? "Notificações do Estoque Central"
    : isSatelite
    ? "Notificações da Farmácia Satélite"
    : isEnfermagem
    ? "Notificações da Enfermagem"
    : isSeparacao
    ? "Notificações da Separação"
    : isNir
    ? "Notificações do NIR"
    : "Notificações";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title={headerTitle}
          className="relative p-2 rounded-xl text-slate-600 hover:text-blue-600 hover:bg-slate-100 border border-slate-200/80 transition-colors focus:outline-none cursor-pointer"
        >
          <Bell
            className={`w-4 h-4 ${
              count > 0 ? "text-amber-500 animate-bounce" : "text-slate-600"
            }`}
          />
          {count > 0 && (
            <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-black text-white ring-2 ring-white shadow-xs animate-pulse">
              {count > 99 ? "99+" : count}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        className="w-96 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 shadow-2xl p-0 overflow-hidden rounded-2xl"
      >
        <div className="px-3.5 py-2.5 bg-gradient-to-r from-blue-600 to-blue-700 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-4 h-4 text-white shrink-0" />
            <span className="font-bold text-xs tracking-tight truncate">
              {headerTitle}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {(isSatelite || isCentral || isEnfermagem || isNir || isSeparacao) && (
              <button
                type="button"
                onClick={toggleMute}
                title={muted ? "Ativar som das notificações" : "Silenciar som das notificações"}
                className="p-1 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
            )}
            {count > 0 && (
              <Badge className="bg-white/20 hover:bg-white/25 text-white border-0 text-[10px] font-extrabold">
                {count} alerta(s)
              </Badge>
            )}
          </div>
        </div>

        <div className="max-h-96 overflow-y-auto zorion-scrollbar divide-y divide-slate-100">
          {count === 0 ? (
            <div className="p-7 text-center text-slate-500 text-xs">
              <PackageCheck className="w-8 h-8 mx-auto mb-2 text-emerald-500/70" />
              {isCentral
                ? "Nenhum pedido da Satélite pendente de separação."
                : isSatelite
                ? "Nenhuma prescrição médica pendente ou pedido aguardando conferência."
                : isEnfermagem
                ? "Nenhuma prescrição médica pendente."
                : isSeparacao
                ? "Nenhuma prescrição médica pendente para separação."
                : isNir
                ? "Nenhum paciente da Recepção aguardando acolhimento."
                : "Nenhuma notificação para este módulo."}
            </div>
          ) : (
            <>
              {/* NIR: Pacientes encaminhados pela Recepção */}
              {pendingRecepcaoNir.length > 0 && (
                <div className="px-3 py-2 bg-amber-50 text-[11px] font-bold text-amber-900 flex items-center justify-between border-b border-amber-100">
                  <span>Aguardando Acolhimento no NIR ({pendingRecepcaoNir.length})</span>
                  <span className="text-[10px] font-mono text-amber-700">Recepção</span>
                </div>
              )}
              {pendingRecepcaoNir.map((item) => (
                <div
                  key={item.id}
                  onClick={() => {
                    window.location.hash = "#/NIR?tab=acolhimento";
                  }}
                  className="p-3 bg-white hover:bg-amber-50/60 transition-colors cursor-pointer group"
                >
                  <div className="flex justify-between items-start gap-2 mb-0.5">
                    <span className="text-xs font-extrabold text-slate-900 group-hover:underline truncate">
                      {item.paciente_nome || "Paciente"}
                    </span>
                    <Badge
                      className={`text-[10px] font-bold text-white border-0 ${
                        item.prioridade === "Urgente" ? "bg-rose-600" : "bg-blue-600"
                      }`}
                    >
                      {item.prioridade || "Normal"}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    {item.origem_chegada || "Recepção"} · {item.codigo_atendimento || ""}
                  </p>
                  <div className="flex justify-between items-center text-[10px] text-slate-400 mt-1">
                    <span>Recepção: {item.recepcionista_nome || "—"}</span>
                    <span>
                      {item.hora_encaminhado_nir
                        ? format(new Date(item.hora_encaminhado_nir), "HH:mm 'hs'", {
                            locale: ptBR,
                          })
                        : ""}
                    </span>
                  </div>
                </div>
              ))}
              {/* PRESCRIÇÕES MÉDICAS */}
              {pendingNotificacoesMedico.length > 0 && (
                <div className="px-3 py-2 bg-blue-50/90 text-[11px] font-bold text-blue-900 flex items-center justify-between border-b border-blue-100">
                  <div className="flex items-center gap-1.5">
                    <Stethoscope className="w-3.5 h-3.5 text-blue-600" />
                    <span>Prescrições Médicas ({pendingNotificacoesMedico.length})</span>
                  </div>
                  {!isMedico && (
                    <button
                      type="button"
                      onClick={handleDismissAllPrescricoes}
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-700 hover:text-blue-900 hover:underline cursor-pointer"
                      title="Marcar todas como cientes"
                    >
                      <CheckCheck className="w-3 h-3" />
                      Ciente em todas
                    </button>
                  )}
                </div>
              )}
              {pendingNotificacoesMedico.map((notif) => {
                const classe = classeDoTipo(notif.tipo);
                const isSusp = classe === "suspensao";
                const isAlt = classe === "alteracao";
                return (
                  <div
                    key={notif.id}
                    onClick={() => {
                      window.location.hash = isMedico
                        ? "#/Medico"
                        : isEnfermagem
                        ? "#/Enfermagem"
                        : isSeparacao
                        ? "#/Separacao"
                        : "#/PacientesMedicao";
                    }}
                    className={`p-3 transition-colors cursor-pointer group relative ${
                      isSusp
                        ? "bg-rose-50/50 hover:bg-rose-100/60"
                        : isAlt
                        ? "bg-amber-50/50 hover:bg-amber-100/60"
                        : "bg-white hover:bg-blue-50/50"
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2 mb-1">
                      <span className="text-xs font-extrabold text-slate-900 group-hover:underline truncate">
                        {notif.pacienteNome || "Paciente"}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <Badge
                          className={`text-[10px] font-bold text-white border-0 ${
                            isSusp
                              ? "bg-rose-600"
                              : isAlt
                              ? "bg-amber-600"
                              : "bg-blue-600"
                          }`}
                        >
                          {notif.tipo || "Prescrição"}
                        </Badge>
                        {!isMedico && (
                          <button
                            type="button"
                            onClick={(e) => handleDismissNotificacaoMedico(notif.id, e)}
                            className="p-1 rounded-md text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                            title="Marcar como ciente"
                          >
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs font-bold text-slate-800">
                      {notif.medicamentoNome || "Prescrição"}
                      {notif.esquemaPosologico ? (
                        <span className="ml-1.5 font-mono text-[10.5px] font-semibold text-blue-700">
                          ({notif.esquemaPosologico})
                        </span>
                      ) : null}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Ala: {notif.alaNome || "-"} {notif.leito ? `• Leito ${notif.leito}` : ""}
                    </p>
                    {notif.motivo && (
                      <p className="text-[10.5px] text-amber-800 italic mt-0.5">
                        {notif.motivo}
                      </p>
                    )}
                    <div className="flex justify-between items-center text-[10px] text-slate-400 mt-1.5 pt-1 border-t border-slate-100">
                      <span className="font-semibold text-blue-700">
                        {notif.medicoNome || "Médico"}
                        {notif.crm ? ` (${notif.crm})` : ""}
                      </span>
                      <span>
                        {notif.createdAt
                          ? format(new Date(notif.createdAt), "HH:mm 'hs'", {
                              locale: ptBR,
                            })
                          : ""}
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* SATÉLITE: Pedidos Prontos / Separados pela Central */}
              {readyPedidos.length > 0 && (
                <div className="px-3 py-2 bg-emerald-50 text-[11px] font-bold text-emerald-900 flex items-center gap-1.5 border-b border-emerald-100">
                  <PackageCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Pronto para Recebimento na Satélite ({readyPedidos.length})
                </div>
              )}
              {readyPedidos.map((pedido) => {
                let itensCount = 0;
                try {
                  itensCount = JSON.parse(pedido.itens_json || "[]").length;
                } catch {
                  // ignore
                }

                return (
                  <div
                    key={pedido.id}
                    onClick={handleNavigateToSatelite}
                    className="p-3 bg-emerald-50/30 hover:bg-emerald-50/80 transition-colors cursor-pointer group"
                  >
                    <div className="flex justify-between items-start mb-1">
                      <span className="font-mono text-xs font-bold text-emerald-800 group-hover:underline">
                        {pedido.codigo}
                      </span>
                      <Badge className="text-[10px] bg-emerald-600 text-white font-bold border-0">
                        {pedido.status === "Separado" ? "Separado (Pronto)" : "Em Trânsito"}
                      </Badge>
                    </div>
                    <p className="text-xs font-semibold text-slate-800">
                      Ala: {pedido.ala_nome} — Aguardando Conferência
                    </p>
                    <div className="flex justify-between items-center text-[10px] text-slate-500 mt-1">
                      <span>{itensCount} item(s) • Clique para Receber</span>
                      <span>
                        {pedido.data_separacao
                          ? format(new Date(pedido.data_separacao), "HH:mm 'hs'", {
                              locale: ptBR,
                            })
                          : ""}
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* SATÉLITE: Pedidos Cancelados pela Central */}
              {cancelledPedidos.length > 0 && (
                <div className="px-3 py-2 bg-rose-50 text-[11px] font-bold text-rose-900 flex items-center justify-between border-b border-rose-100">
                  <div className="flex items-center gap-1.5">
                    <Ban className="w-3.5 h-3.5 text-rose-600" />
                    <span>Pedidos Cancelados pela Central ({cancelledPedidos.length})</span>
                  </div>
                  <span className="text-[10px] text-rose-600 font-semibold">Ação requerida</span>
                </div>
              )}
              {cancelledPedidos.map((pedido) => {
                let itensCount = 0;
                try {
                  itensCount = JSON.parse(pedido.itens_json || "[]").length;
                } catch {
                  // ignore
                }

                return (
                  <div
                    key={pedido.id}
                    onClick={handleNavigateToSatelite}
                    className="p-3 bg-rose-50/30 hover:bg-rose-50/80 transition-colors cursor-pointer group relative"
                  >
                    <div className="flex justify-between items-start mb-1">
                      <span className="font-mono text-xs font-bold text-rose-700 flex items-center gap-1 group-hover:underline">
                        <Ban className="w-3.5 h-3.5 text-rose-600" />
                        {pedido.codigo}
                      </span>
                      <div className="flex items-center gap-1">
                        <Badge className="text-[10px] bg-rose-600 text-white font-bold border-0">
                          CANCELADO
                        </Badge>
                        <button
                          type="button"
                          title="Dispensar alerta"
                          onClick={(e) => handleDismissCancelled(pedido.id, e)}
                          className="p-0.5 rounded text-rose-500 hover:text-rose-800 hover:bg-rose-200 transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs font-semibold text-slate-800">
                      Ala / Setor: {pedido.ala_nome}
                    </p>
                    {pedido.motivo_cancelamento && (
                      <div className="mt-1 p-1.5 bg-white rounded border border-rose-200 text-[11px] text-rose-700 font-medium">
                        <span className="font-bold text-rose-900">Motivo da Central: </span>
                        {pedido.motivo_cancelamento}
                      </div>
                    )}
                    <div className="flex justify-between items-center text-[10px] text-slate-500 mt-1">
                      <span>{itensCount} item(s)</span>
                      <span>
                        {pedido.data_cancelamento
                          ? format(new Date(pedido.data_cancelamento), "HH:mm 'hs'", {
                              locale: ptBR,
                            })
                          : ""}
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* CENTRAL: Pedidos Pendentes de Separação da Satélite */}
              {pendingPedidos.length > 0 && (
                <div className="px-3 py-2 bg-amber-50 text-[11px] font-bold text-amber-900 flex items-center gap-1.5 border-b border-amber-100">
                  <ShoppingCart className="w-3.5 h-3.5 text-amber-600" />
                  Pedidos da Satélite para Separação ({pendingPedidos.length})
                </div>
              )}
              {pendingPedidos.map((pedido) => {
                let itensCount = 0;
                try {
                  itensCount = JSON.parse(pedido.itens_json || "[]").length;
                } catch {
                  // ignore
                }

                return (
                  <div
                    key={pedido.id}
                    onClick={handleNavigateToCentral}
                    className="p-3 hover:bg-amber-50/60 transition-colors cursor-pointer group"
                  >
                    <div className="flex justify-between items-start mb-1">
                      <span className="font-mono text-xs font-bold text-blue-700 group-hover:underline">
                        {pedido.codigo}
                      </span>
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-amber-50 text-amber-700 border-amber-300"
                      >
                        {pedido.status}
                      </Badge>
                    </div>
                    <p className="text-xs font-semibold text-slate-800">
                      Ala / Setor: {pedido.ala_nome}
                    </p>
                    <div className="flex justify-between items-center text-[10px] text-slate-500 mt-1">
                      <span>
                        {itensCount} item(s) • {pedido.dias_calculados}D
                      </span>
                      <span>
                        {pedido.data_solicitacao
                          ? format(new Date(pedido.data_solicitacao), "HH:mm 'hs'", {
                              locale: ptBR,
                            })
                          : ""}
                      </span>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>

        {count > 0 && (
          <div className="p-2.5 bg-slate-50 border-t border-slate-200 flex flex-col gap-1.5">
            {pendingNotificacoesMedico.length > 0 && isSatelite && (
              <Button
                size="sm"
                onClick={() => {
                  window.location.hash = "#/PacientesMedicao";
                }}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold gap-1.5 h-8 rounded-xl"
              >
                <Stethoscope className="w-3.5 h-3.5" />
                Abrir Pacientes e Prescrições
                <ArrowRight className="w-3.5 h-3.5 ml-auto" />
              </Button>
            )}
            {readyPedidos.length > 0 && isSatelite && (
              <Button
                size="sm"
                onClick={handleNavigateToSatelite}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold gap-1.5 h-8 rounded-xl"
              >
                <PackageCheck className="w-3.5 h-3.5" />
                Ir para Recebimento na Satélite
                <ArrowRight className="w-3.5 h-3.5 ml-auto" />
              </Button>
            )}
            {pendingPedidos.length > 0 && isCentral && (
              <Button
                size="sm"
                onClick={handleNavigateToCentral}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold gap-1.5 h-8 rounded-xl"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                Ir para Separação na Central
                <ArrowRight className="w-3.5 h-3.5 ml-auto" />
              </Button>
            )}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
