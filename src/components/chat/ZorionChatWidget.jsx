import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  MessagesSquare,
  X,
  Send,
  Users,
  Search,
  ArrowLeft,
  Check,
  CheckCheck,
  Lock,
  Trash2,
  Megaphone,
  MessageCircle,
  Circle,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  ChatService,
  CHAT_CHANNELS,
  HOSPITAL_MODULES,
  normalizeModuleLabel,
} from "@/api/chatService";
import { listen } from "@tauri-apps/api/event";
import { cn } from "@/lib/utils";
import { normalizeSearch } from "@/utils/searchUtils";

function playMessageSentSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(820, now + 0.08);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
    setTimeout(() => ctx.close().catch(() => {}), 300);
  } catch {
    // ignore
  }
}

function playMessageReceivedSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [
      { freq: 659.25, start: 0, dur: 0.16, vol: 0.14 },
      { freq: 880, start: 0.08, dur: 0.28, vol: 0.16 },
    ].forEach(({ freq, start, dur, vol }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(vol, now + start);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    });
    setTimeout(() => ctx.close().catch(() => {}), 500);
  } catch {
    // ignore
  }
}

function formatTime(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function getInitials(name) {
  const parts = String(name || "U").trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
}

const STATUS_META = {
  online: { label: "Online", dot: "bg-emerald-500", text: "text-emerald-700" },
  ocupado: { label: "Em atendimento", dot: "bg-rose-500", text: "text-rose-700" },
  ausente: { label: "Ausente", dot: "bg-amber-500", text: "text-amber-700" },
  offline: { label: "Offline", dot: "bg-slate-300", text: "text-slate-500" },
};

const SECTION_TO_MODULE = {
  estoque: "Central",
  satelite: "Satélite",
  rt: "RT",
  medico: "Médico",
  enfermagem: "Enfermagem",
  terapia_ocupacional: "Terapia Ocupacional",
  recepcao: "Recepção",
  diretoria: "Diretoria",
  rh: "RH",
  carrinho: "Carrinho",
};

export function ZorionChatWidget({ activeSection, currentUser: propUser }) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("conversas"); // "conversas" | "equipe" | "canais" | "dm" | "canal_aberto"
  const [selectedChannelId, setSelectedChannelId] = useState("farmacia_recepcao");
  const [activeContact, setActiveContact] = useState(null);

  const [myStatus, setMyStatus] = useState(
    () => localStorage.getItem("zorion_my_status") || "online"
  );
  const [manualModule, setManualModule] = useState(
    () => localStorage.getItem("zorion_chat_selected_module") || ""
  );
  const [moduloMenuOpen, setModuloMenuOpen] = useState(false);
  const moduloMenuRef = useRef(null);

  const [userConversations, setUserConversations] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [searchStaff, setSearchStaff] = useState("");
  const [staffModuleFilter, setStaffModuleFilter] = useState("todos");
  const [unreadDms, setUnreadDms] = useState({ total: 0, bySender: {} });
  const [channelUnread, setChannelUnread] = useState({ total: 0, byChannel: {} });

  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState("");
  const [isSending, setIsSending] = useState(false);

  const messagesEndRef = useRef(null);
  const lastMsgIdRef = useRef(null);

  const currentUser = useMemo(() => {
    let u = propUser;
    if (!u || (!u.id && !u.login)) {
      try {
        const stored =
          sessionStorage.getItem("zorion_active_user") ||
          localStorage.getItem("pharma_user") ||
          sessionStorage.getItem("zorion_medico_user") ||
          sessionStorage.getItem("zorion_recepcao_user");
        if (stored) u = JSON.parse(stored);
      } catch {
        // ignore
      }
    }
    if (u) {
      const login = String(u.login || u.username || "").trim();
      const id = String(u.id || login || "user-temp-id").trim();
      return {
        id,
        login: login || id,
        nome: u.nome || u.full_name || u.username || login || "Usuário",
        cargo: u.cargo || u.perfil || "Colaborador",
      };
    }
    return { id: "user-default", login: "default", nome: "Usuário", cargo: "Colaborador" };
  }, [propUser]);

  const currentUserId = currentUser.id;
  const currentUserLogin = currentUser.login;

  const currentModulo = useMemo(() => {
    if (manualModule) return normalizeModuleLabel(manualModule);
    if (activeSection?.id && SECTION_TO_MODULE[activeSection.id]) {
      return SECTION_TO_MODULE[activeSection.id];
    }
    return "Geral";
  }, [manualModule, activeSection]);

  const activePartnerIds = useMemo(() => {
    if (!activeContact) return [];
    return [activeContact.id, activeContact.login, activeContact.partnerId].filter(Boolean);
  }, [activeContact]);

  const currentCanal = useMemo(() => {
    if (activeTab === "dm" && activeContact) {
      return ChatService.getDmChannel(
        currentUserId || currentUserLogin,
        activeContact.id || activeContact.partnerId || activeContact.login
      );
    }
    if (activeTab === "canal_aberto") {
      return selectedChannelId || "farmacia_recepcao";
    }
    return null;
  }, [activeTab, activeContact, currentUserId, currentUserLogin, selectedChannelId]);

  const activeChannelMeta = useMemo(
    () => CHAT_CHANNELS.find((c) => c.id === selectedChannelId) || CHAT_CHANNELS[0],
    [selectedChannelId]
  );

  const isMessageFromMe = useCallback(
    (msg) => {
      const rem = String(msg?.remetente_id || "").toLowerCase().trim();
      const myIds = [currentUserId, currentUserLogin]
        .filter(Boolean)
        .map((x) => String(x).toLowerCase().trim());
      if (rem && myIds.includes(rem)) return true;
      return (
        !rem &&
        String(msg?.remetente_usuario || "").toLowerCase().trim() ===
          String(currentUser.nome || "").toLowerCase().trim()
      );
    },
    [currentUserId, currentUserLogin, currentUser.nome]
  );

  // Abrir DM com um colaborador (vindos da lista de equipe ou de conversas)
  const handleStartDm = useCallback(
    (contact) => {
      if (!contact) return;
      const partnerId = contact.id || contact.partnerId || contact.login;
      const staffMatch = staffList.find(
        (s) =>
          String(s.id).toLowerCase() === String(partnerId).toLowerCase() ||
          String(s.login).toLowerCase() === String(partnerId).toLowerCase()
      );
      setActiveContact(
        staffMatch || {
          id: partnerId,
          login: contact.login || partnerId,
          nome: contact.nome || contact.partnerNome || "Colaborador",
          perfil: contact.perfil || contact.partnerCargo || "",
          modulo_ativo: contact.modulo_ativo || contact.partnerModulo || "Geral",
          status_online: contact.status_online || "offline",
          vistoTexto: contact.vistoTexto || "Offline",
        }
      );
      lastMsgIdRef.current = null;
      setActiveTab("dm");
    },
    [staffList]
  );

  // Listener externo (ex.: botão "Abrir chat" em outras telas)
  useEffect(() => {
    const handleExternalOpen = (e) => {
      setIsOpen(true);
      if (e?.detail?.canal) {
        setSelectedChannelId(e.detail.canal);
        setActiveTab("canal_aberto");
        setActiveContact(null);
      } else if (e?.detail?.contact) {
        handleStartDm(e.detail.contact);
      }
    };
    window.addEventListener("open_zorion_chat", handleExternalOpen);
    return () => window.removeEventListener("open_zorion_chat", handleExternalOpen);
  }, [handleStartDm]);

  // Heartbeat de presença online
  useEffect(() => {
    if (!currentUserId && !currentUserLogin) return;
    const ping = () => {
      ChatService.updatePresence(currentUserId, myStatus, currentModulo, currentUserLogin);
    };
    ping();
    const interval = setInterval(ping, 20000);
    const onUnload = () => {
      ChatService.updatePresence(currentUserId, "offline", currentModulo, currentUserLogin);
    };
    window.addEventListener("beforeunload", onUnload);
    return () => {
      clearInterval(interval);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [currentUserId, currentUserLogin, myStatus, currentModulo]);

  const refreshMetadata = useCallback(async () => {
    try {
      const [staff, dms, chUnread, convs] = await Promise.all([
        ChatService.listStaff(currentUserId, currentUserLogin),
        ChatService.countUnreadDmsBySender(currentUserId, currentUserLogin),
        ChatService.countUnreadByChannels(currentUserId, currentUserLogin),
        ChatService.listUserConversations(currentUserId, currentUserLogin),
      ]);
      setStaffList(staff);
      setUnreadDms(dms);
      setChannelUnread(chUnread);
      setUserConversations(convs);
    } catch {
      // ignore
    }
  }, [currentUserId, currentUserLogin]);

  const fetchMessages = useCallback(async () => {
    if (!currentCanal) return;
    try {
      const list = await ChatService.list(
        currentCanal,
        120,
        currentUserId,
        currentUserLogin,
        activePartnerIds
      );
      setMessages(list);
      if (list.length > 0) {
        const last = list[list.length - 1];
        if (last && last.id !== lastMsgIdRef.current) {
          if (lastMsgIdRef.current !== null && !isMessageFromMe(last)) {
            playMessageReceivedSound();
          }
          lastMsgIdRef.current = last.id;
          setTimeout(() => {
            messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
          }, 50);
        }
      }
      if (isOpen) {
        await ChatService.markAllAsRead(
          currentCanal,
          currentUserId,
          currentUserLogin,
          activePartnerIds
        );
      }
    } catch {
      // ignore
    }
  }, [
    currentCanal,
    currentUserId,
    currentUserLogin,
    activePartnerIds,
    isOpen,
    isMessageFromMe,
  ]);

  // Polling + escuta em tempo real do Tauri/PostgreSQL
  useEffect(() => {
    refreshMetadata();
    if (isOpen && currentCanal) {
      fetchMessages();
    }

    const pollMs = isOpen ? 4000 : 12000;
    const timer = setInterval(() => {
      refreshMetadata();
      if (isOpen && currentCanal) fetchMessages();
    }, pollMs);

    let unlistenTable = null;
    let unlistenApp = null;
    try {
      listen("table_change", () => {
        refreshMetadata();
        if (isOpen && currentCanal) fetchMessages();
      }).then((fn) => {
        unlistenTable = fn;
      });
      listen("app_update", () => {
        refreshMetadata();
        if (isOpen && currentCanal) fetchMessages();
      }).then((fn) => {
        unlistenApp = fn;
      });
    } catch {
      // ambiente web sem Tauri
    }

    return () => {
      clearInterval(timer);
      if (unlistenTable) unlistenTable();
      if (unlistenApp) unlistenApp();
    };
  }, [isOpen, currentCanal, refreshMetadata, fetchMessages]);

  const handleSend = async (e) => {
    e?.preventDefault?.();
    const texto = inputText.trim();
    if (!texto || !currentCanal || isSending) return;

    setIsSending(true);
    try {
      const sent = await ChatService.send({
        canal: currentCanal,
        mensagem: texto,
        remetente_id: currentUserId,
        remetente_modulo: currentModulo,
        remetente_usuario: currentUser.nome,
        remetente_cargo: currentUser.cargo,
        destinatario_id: activeTab === "dm" ? activeContact?.id || activeContact?.login : null,
        destinatario_nome: activeTab === "dm" ? activeContact?.nome : null,
        destinatario_modulo: activeTab === "dm" ? activeContact?.modulo_ativo : null,
      });
      if (sent) {
        setInputText("");
        lastMsgIdRef.current = sent.id;
        setMessages((prev) => [...prev, sent]);
        playMessageSentSound();
        setTimeout(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
        }, 40);
        refreshMetadata();
      }
    } catch (err) {
      toast.error(`Não foi possível enviar a mensagem: ${err?.message || err}`);
    } finally {
      setIsSending(false);
    }
  };

  const handleDeleteMsg = async (msgId) => {
    try {
      await ChatService.deleteMessage(msgId);
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
      toast.success("Mensagem removida.");
    } catch {
      toast.error("Erro ao remover mensagem.");
    }
  };

  const handleChangeStatus = (nextStatus) => {
    setMyStatus(nextStatus);
    localStorage.setItem("zorion_my_status", nextStatus);
    ChatService.updatePresence(currentUserId, nextStatus, currentModulo, currentUserLogin);
  };

  const handleChangeModulo = (mod) => {
    setManualModule(mod);
    if (mod) {
      localStorage.setItem("zorion_chat_selected_module", mod);
    } else {
      localStorage.removeItem("zorion_chat_selected_module");
    }
    ChatService.updatePresence(currentUserId, myStatus, mod || currentModulo, currentUserLogin);
  };

  const staffOutros = useMemo(() => {
    const q = normalizeSearch(searchStaff);
    return staffList.filter((u) => {
      if (u.isSelf) return false;
      if (staffModuleFilter !== "todos" && u.modulo_ativo !== staffModuleFilter) {
        return false;
      }
      if (!q) return true;
      return [u.nome, u.login, u.perfil, u.modulo_ativo, u.especialidade].some((c) =>
        normalizeSearch(c).includes(q)
      );
    });
  }, [staffList, searchStaff, staffModuleFilter]);

  const onlineCount = useMemo(
    () => staffList.filter((u) => !u.isSelf && u.status_online === "online").length,
    [staffList]
  );

  const totalUnread = (unreadDms.total || 0) + (channelUnread.total || 0);
  const inConversation = activeTab === "dm" || activeTab === "canal_aberto";

  useEffect(() => {
    if (!moduloMenuOpen) return undefined;
    const onDown = (e) => {
      if (moduloMenuRef.current && !moduloMenuRef.current.contains(e.target)) {
        setModuloMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [moduloMenuOpen]);

  const [isTvFullscreen, setIsTvFullscreen] = useState(
    () =>
      typeof document !== "undefined" &&
      (Boolean(document.fullscreenElement) ||
        document.body?.dataset?.sentinelaTv === "true")
  );

  useEffect(() => {
    const syncTv = () => {
      setIsTvFullscreen(
        Boolean(document.fullscreenElement) ||
          document.body?.dataset?.sentinelaTv === "true"
      );
    };
    document.addEventListener("fullscreenchange", syncTv);
    window.addEventListener("zorion_tv_mode_change", syncTv);
    return () => {
      document.removeEventListener("fullscreenchange", syncTv);
      window.removeEventListener("zorion_tv_mode_change", syncTv);
    };
  }, []);

  if (isTvFullscreen) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 print:hidden">
      {/* Botão flutuante redondo v2 com cor dinâmica do tema */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          title={
            onlineCount > 0
              ? `Abrir ZORION Chat (${onlineCount} online)`
              : "Abrir ZORION Chat — Comunicação entre todos os setores"
          }
          className="group relative w-14 h-14 rounded-full bg-gradient-to-br from-blue-500 via-blue-600 to-blue-700 hover:from-blue-500 hover:to-blue-800 text-white border border-white/25 ring-4 ring-blue-500/20 shadow-xl shadow-blue-900/30 flex items-center justify-center transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer"
        >
          <span className="absolute inset-0 rounded-full bg-gradient-to-t from-transparent via-white/5 to-white/25 pointer-events-none" />
          <MessagesSquare className="w-6 h-6 relative z-10 transition-transform duration-200 group-hover:scale-110" />
          <span
            className={cn(
              "absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full ring-2 ring-white shadow-xs",
              onlineCount > 0 ? "bg-emerald-400" : "bg-slate-300"
            )}
          />
          {totalUnread > 0 && (
            <span className="absolute -top-1 -right-1 min-w-5.5 h-5.5 px-1.5 rounded-full bg-rose-600 text-white text-[10.5px] font-black flex items-center justify-center ring-2 ring-white shadow-md">
              {totalUnread > 99 ? "99+" : totalUnread}
            </span>
          )}
        </button>
      )}

      {/* Janela do Chat v2 */}
      {isOpen && (
        <div className="w-[380px] sm:w-[410px] max-w-[calc(100vw-2rem)] h-[580px] max-h-[calc(100vh-5rem)] rounded-2xl bg-white border border-slate-200/90 shadow-2xl shadow-slate-900/20 flex flex-col overflow-hidden">
          {/* Header v2 com cor dinâmica do tema */}
          <div className="bg-gradient-to-r from-blue-600 to-blue-700 text-white px-4 py-3 shrink-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {inConversation && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab(activeTab === "dm" ? "conversas" : "canais");
                      setActiveContact(null);
                      setMessages([]);
                    }}
                    className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer"
                    title="Voltar"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-black tracking-tight truncate flex items-center gap-1.5">
                    {activeTab === "dm" && activeContact ? (
                      <>
                        <Lock className="w-3.5 h-3.5 opacity-80 shrink-0" />
                        <span className="truncate">{activeContact.nome}</span>
                      </>
                    ) : activeTab === "canal_aberto" ? (
                      <>
                        <Megaphone className="w-3.5 h-3.5 opacity-80 shrink-0" />
                        <span className="truncate">{activeChannelMeta.nome}</span>
                      </>
                    ) : (
                      <>
                        <MessagesSquare className="w-4 h-4 shrink-0" />
                        <span>ZORION Chat</span>
                        <span className="px-1.5 py-0.5 rounded bg-white/20 text-[9px] font-extrabold uppercase">
                          v2
                        </span>
                      </>
                    )}
                  </p>
                  <p className="text-[11px] text-white/80 truncate">
                    {activeTab === "dm" && activeContact
                      ? `${activeContact.modulo_ativo || "Hospital"} · ${activeContact.vistoTexto || "Offline"}`
                      : activeTab === "canal_aberto"
                      ? activeChannelMeta.descricao
                      : `${currentUser.nome} · ${currentModulo}`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer"
                title="Fechar chat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Presença e Setor (somente na tela principal) */}
            {!inConversation && (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/15 text-[11px]">
                <div className="flex items-center gap-1">
                  {["online", "ocupado", "ausente"].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleChangeStatus(st)}
                      className={cn(
                        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full transition-colors cursor-pointer font-semibold",
                        myStatus === st
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "bg-white/10 text-white/85 hover:bg-white/20"
                      )}
                    >
                      <span className={cn("w-2 h-2 rounded-full", STATUS_META[st].dot)} />
                      {st === "online" ? "Online" : st === "ocupado" ? "Ocupado" : "Ausente"}
                    </button>
                  ))}
                </div>

                <div className="relative" ref={moduloMenuRef}>
                  <button
                    type="button"
                    onClick={() => setModuloMenuOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1 bg-white text-slate-900 text-[10.5px] font-bold rounded-lg px-2.5 py-1 shadow-xs hover:bg-slate-50 transition-colors cursor-pointer max-w-[140px]"
                    title="Selecionar seu setor atual no chat"
                  >
                    <span className="truncate">{currentModulo}</span>
                    <ChevronDown
                      className={cn(
                        "w-3 h-3 text-slate-600 shrink-0 transition-transform",
                        moduloMenuOpen && "rotate-180"
                      )}
                    />
                  </button>

                  {moduloMenuOpen && (
                    <div className="absolute right-0 mt-1.5 w-48 max-h-60 overflow-y-auto zorion-scrollbar rounded-xl bg-white border border-slate-200 shadow-xl py-1 z-50">
                      <p className="px-2.5 py-1 text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400">
                        Selecionar setor
                      </p>
                      {HOSPITAL_MODULES.map((m) => {
                        const selected = currentModulo === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              handleChangeModulo(m);
                              setModuloMenuOpen(false);
                            }}
                            className={cn(
                              "w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs font-semibold transition-colors cursor-pointer",
                              selected
                                ? "bg-blue-50 text-blue-700 font-bold"
                                : "text-slate-800 hover:bg-slate-100"
                            )}
                          >
                            <span className="truncate">{m}</span>
                            {selected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Barra de Abas (Conversas | Equipe | Canais) */}
          {!inConversation && (
            <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50/80 p-1 gap-1 shrink-0">
              {[
                { id: "conversas", label: "Conversas", icon: MessageCircle, badge: unreadDms.total },
                { id: "equipe", label: `Equipe (${staffOutros.length})`, icon: Users, badge: 0 },
                { id: "canais", label: "Canais", icon: Megaphone, badge: channelUnread.total },
              ].map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={cn(
                      "flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer relative",
                      active
                        ? "bg-white text-blue-700 shadow-2xs border border-slate-200/80"
                        : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="truncate">{t.label}</span>
                    {t.badge > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[9px] font-black">
                        {t.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* CORPO DO CHAT */}
          <div className="flex-1 overflow-y-auto zorion-scrollbar bg-slate-50/40">
            {/* ABA 1: MINHAS CONVERSAS PRIVADAS */}
            {activeTab === "conversas" && (
              <div className="p-2.5 space-y-1.5">
                {userConversations.length === 0 ? (
                  <div className="py-12 px-4 text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
                      <MessageCircle className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800">
                        Nenhuma conversa privada ainda
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Escolha qualquer colega na aba <strong>Equipe</strong> para iniciar uma conversa direta ou acesse um canal em <strong>Canais</strong>.
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => setActiveTab("equipe")}
                      className="rounded-xl h-8 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white"
                    >
                      Ver toda a equipe
                    </Button>
                  </div>
                ) : (
                  userConversations.map((conv) => {
                    const staffMatch = staffList.find(
                      (s) =>
                        String(s.id).toLowerCase() === String(conv.partnerId).toLowerCase() ||
                        String(s.login).toLowerCase() === String(conv.partnerId).toLowerCase()
                    );
                    const st = STATUS_META[staffMatch?.status_online || "offline"];
                    return (
                      <button
                        key={conv.partnerId}
                        type="button"
                        onClick={() => handleStartDm(staffMatch || conv)}
                        className="w-full flex items-center gap-3 p-2.5 rounded-xl bg-white hover:bg-blue-50/60 border border-slate-200/70 transition-colors text-left cursor-pointer"
                      >
                        <div className="relative shrink-0">
                          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 font-black text-xs flex items-center justify-center border border-blue-200/70">
                            {getInitials(conv.partnerNome)}
                          </div>
                          <span
                            className={cn(
                              "absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-white",
                              st.dot
                            )}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {conv.partnerNome}
                            </p>
                            <span className="text-[10px] text-slate-400 font-mono shrink-0">
                              {formatTime(conv.lastMessageTime)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-0.5">
                            <p className="text-[11px] text-slate-500 truncate">
                              {conv.lastMessageFromMe ? "Você: " : ""}
                              {conv.lastMessage}
                            </p>
                            {conv.unreadCount > 0 && (
                              <span className="min-w-5 h-5 px-1.5 rounded-full bg-blue-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                                {conv.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {/* ABA 2: TODA A EQUIPE DO HOSPITAL */}
            {activeTab === "equipe" && (
              <div className="p-2.5 space-y-2.5">
                <div className="space-y-1.5 sticky top-0 bg-slate-50/95 backdrop-blur-xs pb-1 z-10">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={searchStaff}
                      onChange={(e) => setSearchStaff(e.target.value)}
                      placeholder="Buscar por nome, cargo ou setor..."
                      className="w-full h-9 pl-8 pr-3 rounded-xl bg-white border border-slate-300 text-xs font-medium text-slate-900 placeholder:text-slate-500 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                    />
                  </div>
                  <div className="flex gap-1 overflow-x-auto no-scrollbar pb-0.5">
                    {["todos", ...HOSPITAL_MODULES].map((mod) => (
                      <button
                        key={mod}
                        type="button"
                        onClick={() => setStaffModuleFilter(mod)}
                        className={cn(
                          "px-2.5 py-1 rounded-lg text-[10.5px] font-bold whitespace-nowrap border transition-colors cursor-pointer",
                          staffModuleFilter === mod
                            ? "bg-blue-600 text-white border-blue-600 shadow-2xs"
                            : "bg-white text-slate-700 border-slate-300/90 hover:bg-blue-50 hover:text-blue-700"
                        )}
                      >
                        {mod === "todos" ? "Todos" : mod}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  {staffOutros.map((u) => {
                    const st = STATUS_META[u.status_online] || STATUS_META.offline;
                    const unread =
                      unreadDms.bySender[u.id] ||
                      unreadDms.bySender[String(u.id).toLowerCase()] ||
                      unreadDms.bySender[String(u.login || "").toLowerCase()] ||
                      0;
                    return (
                      <button
                        key={u.id || u.login}
                        type="button"
                        onClick={() => handleStartDm(u)}
                        className="w-full flex items-center gap-3 p-2.5 rounded-xl bg-white hover:bg-blue-50/60 border border-slate-200/70 transition-colors text-left cursor-pointer"
                      >
                        <div className="relative shrink-0">
                          <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 font-black text-xs flex items-center justify-center">
                            {getInitials(u.nome)}
                          </div>
                          <span
                            className={cn(
                              "absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white",
                              st.dot
                            )}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {u.nome}
                            </p>
                            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[9.5px] font-bold shrink-0">
                              {u.modulo_ativo}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-0.5">
                            <p className="text-[10.5px] text-slate-500 truncate">
                              {u.perfil || "Colaborador"} ·{" "}
                              <span className={st.text}>{u.vistoTexto}</span>
                            </p>
                            {unread > 0 && (
                              <span className="min-w-5 h-5 px-1.5 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                                {unread}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                  {staffOutros.length === 0 && (
                    <p className="py-10 text-center text-xs text-slate-500">
                      Nenhum colaborador encontrado para este filtro.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* ABA 3: CANAIS POR SETOR */}
            {activeTab === "canais" && (
              <div className="p-2.5 space-y-1.5">
                {CHAT_CHANNELS.map((ch) => {
                  const unread = channelUnread.byChannel[ch.id] || 0;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setSelectedChannelId(ch.id);
                        lastMsgIdRef.current = null;
                        setActiveTab("canal_aberto");
                      }}
                      className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-white hover:bg-blue-50/60 border border-slate-200/70 transition-colors text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-slate-900 truncate">
                            {ch.nome}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9.5px] font-bold shrink-0">
                            {ch.tag}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {ch.descricao}
                        </p>
                      </div>
                      {unread > 0 && (
                        <span className="min-w-5 h-5 px-1.5 rounded-full bg-blue-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                          {unread}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* CONVERSA ATIVA (DM OU CANAL) */}
            {inConversation && (
              <div className="p-3 space-y-2.5">
                {messages.length === 0 ? (
                  <div className="py-14 text-center space-y-1.5">
                    <Circle className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-xs font-bold text-slate-600">
                      Nenhuma mensagem ainda
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Envie a primeira mensagem abaixo.
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const mine = isMessageFromMe(msg);
                    return (
                      <div
                        key={msg.id}
                        className={cn(
                          "flex flex-col max-w-[84%] group",
                          mine ? "ml-auto items-end" : "mr-auto items-start"
                        )}
                      >
                        {!mine && (
                          <span className="text-[10px] font-bold text-slate-500 mb-0.5 px-1">
                            {msg.remetente_usuario} · {msg.remetente_modulo}
                          </span>
                        )}
                        <div
                          className={cn(
                            "relative rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-2xs whitespace-pre-wrap break-words",
                            mine
                              ? "bg-blue-600 text-white rounded-br-sm"
                              : "bg-white text-slate-800 border border-slate-200/80 rounded-bl-sm"
                          )}
                        >
                          {msg.mensagem}
                          <div
                            className={cn(
                              "flex items-center justify-end gap-1 mt-1 text-[9.5px]",
                              mine ? "text-white/75" : "text-slate-400"
                            )}
                          >
                            <span className="font-mono">{formatTime(msg.created_at)}</span>
                            {mine &&
                              (msg.lida ? (
                                <CheckCheck className="w-3 h-3 text-sky-200" />
                              ) : (
                                <Check className="w-3 h-3" />
                              ))}
                            {mine && (
                              <button
                                type="button"
                                onClick={() => handleDeleteMsg(msg.id)}
                                title="Excluir mensagem"
                                className="opacity-0 group-hover:opacity-100 transition-opacity ml-1 hover:text-rose-200 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Campo de digitação (somente em conversa ativa) */}
          {inConversation && (
            <form
              onSubmit={handleSend}
              className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0"
            >
              <input
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Digite sua mensagem..."
                className="flex-1 h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500"
              />
              <Button
                type="submit"
                size="icon"
                disabled={!inputText.trim() || isSending}
                className="h-9 w-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white shrink-0"
                title="Enviar mensagem"
              >
                <Send className="w-4 h-4" />
              </Button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

export default ZorionChatWidget;
