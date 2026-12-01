import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { db } from "@/api/db";
import { normalizeSearch } from "@/utils/searchUtils";
import {
  TIPOS_RISCO,
  getTurnoAtualInfo,
  getCienciaNoTurnoAtual,
  getReavaliacaoStatus,
} from "@/utils/sentinelaConfig";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Info,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { cn } from "@/lib/utils";

const INTERVALOS_OPCOES = [
  { seg: 15, label: "15s" },
  { seg: 30, label: "30s" },
  { seg: 60, label: "1 min" },
  { seg: 120, label: "2 min" },
  { seg: 180, label: "3 min" },
  { seg: 240, label: "4 min" },
  { seg: 300, label: "5 min" },
];

const CARDS_POR_PAGINA = 8; // 2 fileiras x 4 colunas para caber na TV junto com o banner inferior sem rolagem
const STORAGE_PREFS_KEY = "zorion_sentinela_prefs_v2";

function formatCountdown(seg) {
  const s = Math.max(0, Number(seg) || 0);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

// ─── Web Audio API (Aviso Sonoro Hospitalar) ─────────────────────────────────
let sentinelaAudioCtx = null;
function getAudioContext() {
  if (typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sentinelaAudioCtx || sentinelaAudioCtx.state === "closed") {
    sentinelaAudioCtx = new AudioCtx();
  }
  if (sentinelaAudioCtx.state === "suspended") {
    sentinelaAudioCtx.resume().catch(() => {});
  }
  return sentinelaAudioCtx;
}

function playAlertChime(nivel = "vermelho") {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = nivel === "vermelho" ? [880, 1174.66, 880] : [659.25, 783.99];

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = nivel === "vermelho" ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.22);

      gain.gain.setValueAtTime(0.001, now + idx * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.22 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.22 + 0.19);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.22);
      osc.stop(now + idx * 0.22 + 0.2);
    });
  } catch {
    // Web Audio indisponível
  }
}

let cachedVoices = [];
function loadSpeechVoices() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  const list = window.speechSynthesis.getVoices?.() || [];
  if (list.length > 0) cachedVoices = list;
  return cachedVoices;
}

if (typeof window !== "undefined" && "speechSynthesis" in window) {
  loadSpeechVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", loadSpeechVoices);
}

function findPortugueseVoice(voices = []) {
  const normLang = (v) => String(v?.lang || "").replace("_", "-").toLowerCase();
  const normName = (v) => String(v?.name || "").toLowerCase();

  return (
    voices.find(
      (v) =>
        normLang(v).startsWith("pt-br") &&
        /(francisca|maria|antonio|google|luciana|daniel|heloisa)/i.test(normName(v))
    ) ||
    voices.find((v) => normLang(v).startsWith("pt-br")) ||
    voices.find(
      (v) =>
        normName(v).includes("brazil") ||
        normName(v).includes("brasil") ||
        normName(v).includes("portuguese_(brazil)") ||
        normName(v).includes("portuguese (brazil)")
    ) ||
    voices.find((v) => normLang(v).startsWith("pt")) ||
    voices.find((v) => normName(v).includes("portug")) ||
    null
  );
}

function stopAllSpeech() {
  try {
    window.speechSynthesis?.cancel();
  } catch {
    // ignore
  }
  invoke("stop_speak_pt_br").catch(() => {});
}

async function speakAlertText(texto, onStart, onEnd) {
  try {
    try {
      onStart?.();
      await invoke("speak_pt_br", { text: texto });
      setTimeout(() => onEnd?.(), 3500);
      return;
    } catch {
      // No Windows/macOS ou browser, segue para speechSynthesis nativo
    }

    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      onEnd?.();
      return;
    }

    const doSpeak = (voices) => {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(texto);
      const ptVoice = findPortugueseVoice(voices);
      if (ptVoice) {
        utter.voice = ptVoice;
        utter.lang = ptVoice.lang || "pt-BR";
      } else {
        utter.lang = "pt-BR";
      }
      utter.rate = 0.96;
      utter.pitch = 1.0;
      utter.onstart = () => onStart?.();
      utter.onend = () => onEnd?.();
      utter.onerror = () => onEnd?.();
      window.speechSynthesis.speak(utter);
    };

    const voices = loadSpeechVoices();
    if (voices.length > 0) {
      doSpeak(voices);
    } else {
      let spoken = false;
      const onVoicesReady = () => {
        if (spoken) return;
        spoken = true;
        window.speechSynthesis.removeEventListener?.("voiceschanged", onVoicesReady);
        doSpeak(loadSpeechVoices());
      };
      window.speechSynthesis.addEventListener?.("voiceschanged", onVoicesReady);
      setTimeout(() => {
        if (!spoken) {
          spoken = true;
          window.speechSynthesis.removeEventListener?.("voiceschanged", onVoicesReady);
          doSpeak(loadSpeechVoices());
        }
      }, 500);
    }
  } catch {
    onEnd?.();
  }
}

function parseJsonArray(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function inferSexoAla(alaNome = "", sexoAla = "") {
  const s = normalizeSearch(sexoAla || alaNome);
  if (s.includes("fem")) return "feminina";
  if (s.includes("masc")) return "masculina";
  return "outra";
}

function formatDataHora(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    const data = d.toLocaleDateString("pt-BR");
    const hora = d.toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    });
    return `${data} às ${hora}`;
  } catch {
    return "—";
  }
}

function formatNomeCurto(nome = "", modoPrivacidade = false) {
  const partes = String(nome).trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "Paciente";
  if (partes.length === 1) return partes[0];
  if (modoPrivacidade) {
    return `${partes[0]} ${partes
      .slice(1)
      .map((p) => `${p[0].toUpperCase()}.`)
      .join(" ")}`;
  }
  if (partes.length === 2) return `${partes[0]} ${partes[1]}`;
  return `${partes[0]} ${partes[1][0].toUpperCase()}. ${partes[partes.length - 1][0].toUpperCase()}.`;
}

function getIniciaisAvatar(nome = "") {
  const partes = String(nome).trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "P";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
}

function buildNarrationText(item) {
  const idPac = item.prontuario
    ? `Paciente ${item.prontuario}`
    : `Paciente ${item.paciente_nome}`;
  const alaTxt = item.ala_nome ? `, ${item.ala_nome}` : "";
  const riscosTxt = (item.riscosObjs || [])
    .map((r) => r.labelCompleto)
    .join(". ");
  const orientacaoTxt = item.orientacao ? ` ${item.orientacao}` : "";
  return `Atenção, equipe de enfermagem. ${idPac}${alaTxt}. ${riscosTxt}.${orientacaoTxt}`;
}

export default function Sentinela() {
  const tvContainerRef = useRef(null);

  const [prefs, setPrefs] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || "{}");
      return {
        intervaloSeg: saved.intervaloSeg || 60,
        somAtivo: saved.somAtivo ?? true,
        vozAtiva: saved.vozAtiva ?? true,
        repetirGraves: saved.repetirGraves ?? true,
        filtroAla: saved.filtroAla || "todas",
        alaEspecifica: saved.alaEspecifica || "todas",
        modoPrivacidade: saved.modoPrivacidade ?? true,
        silencioNoturno: saved.silencioNoturno ?? true,
      };
    } catch {
      return {
        intervaloSeg: 60,
        somAtivo: true,
        vozAtiva: true,
        repetirGraves: true,
        filtroAla: "todas",
        alaEspecifica: "todas",
        modoPrivacidade: true,
        silencioNoturno: true,
      };
    }
  });

  const updatePref = (patch) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const [isPaused, setIsPaused] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [gridPage, setGridPage] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(prefs.intervaloSeg);
  const [clockNow, setClockNow] = useState(() => new Date());

  // Atualiza relógio/turno da barra TV a cada 15 segundos
  useEffect(() => {
    const t = setInterval(() => setClockNow(new Date()), 15000);
    return () => clearInterval(t);
  }, []);

  const turnoAtual = useMemo(() => getTurnoAtualInfo(clockNow), [clockNow]);
  const emSilencioNoturnoAgora =
    prefs.silencioNoturno && turnoAtual.isSilencioNoturno;

  useEffect(() => {
    const unlock = () => getAudioContext();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    const onKeyDown = (e) => {
      if (e.key === "Escape" && isFullscreen) {
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
        setIsFullscreen(false);
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isFullscreen]);

  useEffect(() => {
    try {
      document.body.dataset.sentinelaTv = isFullscreen ? "true" : "false";
      window.dispatchEvent(new Event("zorion_tv_mode_change"));
    } catch {
      // ignore
    }
    return () => {
      try {
        delete document.body.dataset.sentinelaTv;
        window.dispatchEvent(new Event("zorion_tv_mode_change"));
      } catch {
        // ignore
      }
    };
  }, [isFullscreen]);

  const { data: alertasRaw = [], isLoading: loadingAlertas } = useQuery({
    queryKey: ["sentinela_alertas"],
    queryFn: async () => {
      try {
        const list = await db.entities.AlertaRiscoPaciente.list("-avaliado_em");
        return Array.isArray(list) ? list : [];
      } catch {
        try {
          const list = await db.entities.AlertaRiscoPaciente.list();
          return Array.isArray(list) ? list : [];
        } catch {
          return [];
        }
      }
    },
    refetchInterval: 15000,
    refetchOnWindowFocus: false,
    placeholderData: (prev) => prev,
  });

  const { data: pacientes = [], isLoading: loadingPacientes } = useQuery({
    queryKey: ["pacientes"],
    queryFn: () => db.entities.Paciente.list(),
    refetchInterval: 60000,
    refetchOnWindowFocus: false,
    placeholderData: (prev) => prev,
  });

  const { data: alas = [] } = useQuery({
    queryKey: ["alas"],
    queryFn: () => db.entities.Ala.list(),
    refetchOnWindowFocus: false,
    placeholderData: (prev) => prev,
  });

  const { data: visitasRaw = [] } = useQuery({
    queryKey: ["sentinela_visitas"],
    queryFn: async () => {
      try {
        const list = await db.entities.Visita.list();
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    },
    refetchInterval: 15000,
    refetchOnWindowFocus: false,
    placeholderData: (prev) => prev,
  });

  // Visitas em andamento registradas pela Recepção
  const visitasAtivas = useMemo(
    () =>
      (visitasRaw || []).filter(
        (v) =>
          !v.deleted_at &&
          !v.dataHoraSaida &&
          String(v.status || "") === "Em Andamento"
      ),
    [visitasRaw]
  );

  const visitaAtivaPorPaciente = useMemo(() => {
    const byId = new Map();
    const byPront = new Map();
    visitasAtivas.forEach((v) => {
      if (v.pacienteId != null && String(v.pacienteId).trim()) {
        byId.set(String(v.pacienteId).trim(), v);
      }
      if (v.prontuario != null && String(v.prontuario).trim()) {
        byPront.set(String(v.prontuario).trim(), v);
      }
    });
    return { byId, byPront };
  }, [visitasAtivas]);

  const pacientesAtivos = useMemo(
    () =>
      (pacientes || []).filter(
        (p) => !p.deleted_at && p.status !== "Alta" && p.status !== "Óbito"
      ),
    [pacientes]
  );

  const pacienteById = useMemo(() => {
    const map = new Map();
    (pacientes || []).forEach((p) => {
      if (p?.id != null) map.set(String(p.id), p);
    });
    return map;
  }, [pacientes]);

  const alertasEnriquecidos = useMemo(() => {
    return (alertasRaw || [])
      .filter((a) => !a.deleted_at)
      .map((a) => {
        const pac = a.paciente_id ? pacienteById.get(String(a.paciente_id)) : null;
        const riscosIds = parseJsonArray(a.riscos_json);
        const riscosObjs = riscosIds
          .map((id) => TIPOS_RISCO.find((t) => t.id === id))
          .filter(Boolean);
        const hasVermelho =
          a.nivel === "vermelho" || riscosObjs.some((r) => r.nivel === "vermelho");
        const nivelEfetivo = hasVermelho ? "vermelho" : "laranja";
        const alaNome = pac?.alaNome || a.ala_nome || "Sem ala";
        const sexoAla = inferSexoAla(alaNome, a.sexo_ala);
        const confirmacoes = parseJsonArray(a.confirmacoes_json);
        const [orientacaoPrincipal, obsExtra] = String(a.orientacao || "").split(" || ");

        return {
          ...a,
          paciente_nome: pac?.nome || a.paciente_nome,
          prontuario: pac?.prontuario || a.prontuario || "",
          ala_nome: alaNome,
          leito: pac?.leito || a.leito || "",
          foto: pac?.foto || a.foto || "",
          sexo_ala: sexoAla,
          riscosIds,
          riscosObjs:
            riscosObjs.length > 0
              ? riscosObjs
              : [TIPOS_RISCO[nivelEfetivo === "vermelho" ? 0 : 3]],
          nivelEfetivo,
          orientacao: orientacaoPrincipal || "",
          observacaoClinica: obsExtra || pac?.observacoes || "",
          confirmacoes,
          ativoEfetivo: a.ativo !== false && a.ativo !== 0 && a.ativo !== "false",
        };
      });
  }, [alertasRaw, pacienteById]);

  const alertaAtivoPorPaciente = useMemo(() => {
    const map = new Map();
    alertasEnriquecidos
      .filter((a) => a.ativoEfetivo)
      .forEach((a) => {
        const key = String(a.paciente_id || "");
        if (!key) return;
        const prev = map.get(key);
        if (!prev || (a.nivelEfetivo === "vermelho" && prev.nivelEfetivo !== "vermelho")) {
          map.set(key, a);
        }
      });
    return map;
  }, [alertasEnriquecidos]);

  const cardsGradeTV = useMemo(() => {
    const cards = [];
    const includedAlertIds = new Set();

    pacientesAtivos.forEach((pac) => {
      const alerta = alertaAtivoPorPaciente.get(String(pac.id)) || null;
      if (alerta) includedAlertIds.add(alerta.id);
      const alaNome = pac.alaNome || alerta?.ala_nome || "Sem ala";
      const sexoAla = inferSexoAla(alaNome, alerta?.sexo_ala);
      const pront = pac.prontuario || alerta?.prontuario || "";
      const visitaAtiva =
        visitaAtivaPorPaciente.byId.get(String(pac.id)) ||
        (pront ? visitaAtivaPorPaciente.byPront.get(String(pront).trim()) : null) ||
        null;

      cards.push({
        key: `pac-${pac.id}`,
        paciente_id: String(pac.id),
        paciente_nome: pac.nome || "Paciente",
        prontuario: pront,
        ala_nome: alaNome,
        leito: pac.leito || alerta?.leito || "",
        sexo_ala: sexoAla,
        foto: pac.foto || alerta?.foto || "",
        alerta,
        visitaAtiva,
        nivel: alerta ? alerta.nivelEfetivo : "verde",
        riscosObjs: alerta ? alerta.riscosObjs : [],
        orientacao: alerta?.orientacao || "",
        observacaoClinica: alerta?.observacaoClinica || pac.observacoes || "",
        avaliado_em: alerta?.avaliado_em || null,
        avaliado_por: alerta?.avaliado_por || null,
        confirmacoes: alerta?.confirmacoes || [],
      });
    });

    alertasEnriquecidos
      .filter((a) => a.ativoEfetivo && !includedAlertIds.has(a.id))
      .forEach((alerta) => {
        const visitaAtiva =
          visitaAtivaPorPaciente.byId.get(String(alerta.paciente_id)) ||
          (alerta.prontuario
            ? visitaAtivaPorPaciente.byPront.get(String(alerta.prontuario).trim())
            : null) ||
          null;
        cards.push({
          key: `alerta-${alerta.id}`,
          paciente_id: alerta.paciente_id,
          paciente_nome: alerta.paciente_nome,
          prontuario: alerta.prontuario,
          ala_nome: alerta.ala_nome,
          leito: alerta.leito,
          sexo_ala: alerta.sexo_ala,
          foto: alerta.foto,
          alerta,
          visitaAtiva,
          nivel: alerta.nivelEfetivo,
          riscosObjs: alerta.riscosObjs,
          orientacao: alerta.orientacao,
          observacaoClinica: alerta.observacaoClinica,
          avaliado_em: alerta.avaliado_em,
          avaliado_por: alerta.avaliado_por,
          confirmacoes: alerta.confirmacoes,
        });
      });

    const filtrados = cards.filter((c) => {
      if (prefs.alaEspecifica && prefs.alaEspecifica !== "todas") {
        if (normalizeSearch(c.ala_nome) !== normalizeSearch(prefs.alaEspecifica)) {
          return false;
        }
      } else {
        if (prefs.filtroAla === "masculina" && c.sexo_ala !== "masculina") return false;
        if (prefs.filtroAla === "feminina" && c.sexo_ala !== "feminina") return false;
      }
      return true;
    });

    const peso = { vermelho: 0, laranja: 1, verde: 2 };
    return filtrados.sort((a, b) => {
      if (peso[a.nivel] !== peso[b.nivel]) return peso[a.nivel] - peso[b.nivel];
      return String(a.prontuario || a.paciente_nome).localeCompare(
        String(b.prontuario || b.paciente_nome)
      );
    });
  }, [
    pacientesAtivos,
    alertaAtivoPorPaciente,
    alertasEnriquecidos,
    visitaAtivaPorPaciente,
    prefs.filtroAla,
    prefs.alaEspecifica,
  ]);

  const playlist = useMemo(() => {
    const comRisco = cardsGradeTV.filter(
      (c) => c.nivel === "vermelho" || c.nivel === "laranja"
    );
    if (!prefs.repetirGraves) return comRisco;

    const graves = comRisco.filter((c) => c.nivel === "vermelho");
    const laranjas = comRisco.filter((c) => c.nivel === "laranja");
    if (graves.length === 0 || laranjas.length === 0) return comRisco;

    const interleaved = [];
    let lIdx = 0;
    graves.forEach((g) => {
      interleaved.push(g);
      if (lIdx < laranjas.length) {
        interleaved.push(laranjas[lIdx]);
        lIdx++;
      }
    });
    while (lIdx < laranjas.length) {
      interleaved.push(laranjas[lIdx]);
      lIdx++;
    }
    return interleaved;
  }, [cardsGradeTV, prefs.repetirGraves]);

  const safeIndex = playlist.length > 0 ? currentIndex % playlist.length : 0;
  const destaqueAtual = playlist[safeIndex] || null;

  const totalGridPages = Math.max(
    1,
    Math.ceil(cardsGradeTV.length / CARDS_POR_PAGINA)
  );
  const safeGridPage = gridPage % totalGridPages;
  const cardsPaginaAtual = useMemo(() => {
    const start = safeGridPage * CARDS_POR_PAGINA;
    return cardsGradeTV.slice(start, start + CARDS_POR_PAGINA);
  }, [cardsGradeTV, safeGridPage]);

  useEffect(() => {
    setGridPage(0);
  }, [prefs.filtroAla, prefs.alaEspecifica]);

  useEffect(() => {
    if (!destaqueAtual) return;
    const idxNaGrade = cardsGradeTV.findIndex((c) => c.key === destaqueAtual.key);
    if (idxNaGrade >= 0) {
      setGridPage(Math.floor(idxNaGrade / CARDS_POR_PAGINA));
    }
  }, [destaqueAtual, cardsGradeTV]);

  useEffect(() => {
    if (isPaused || totalGridPages <= 1 || playlist.length > 0) return;
    const pageIntervalMs = Math.min(20000, Math.max(10000, prefs.intervaloSeg * 1000));
    const timer = setInterval(() => {
      setGridPage((p) => (p + 1) % totalGridPages);
    }, pageIntervalMs);
    return () => clearInterval(timer);
  }, [isPaused, totalGridPages, playlist.length, prefs.intervaloSeg]);

  const announceCard = useCallback(
    (card, { forceAudio = false } = {}) => {
      if (!card || !card.alerta) return;
      // Em Silêncio Noturno (22h–06h), só toca/narra se for clique manual ou novo alerta vermelho de emergência
      if (!forceAudio && emSilencioNoturnoAgora) return;

      if (prefs.somAtivo) {
        playAlertChime(card.nivel);
      }
      if (prefs.vozAtiva) {
        const texto = buildNarrationText(card);
        setTimeout(
          () =>
            speakAlertText(
              texto,
              () => setIsSpeaking(true),
              () => setIsSpeaking(false)
            ),
          prefs.somAtivo ? 650 : 100
        );
      }
    },
    [prefs.somAtivo, prefs.vozAtiva, emSilencioNoturnoAgora]
  );

  // Interrupção imediata quando Médico ou Enfermagem cadastrar um NOVO alerta Vermelho
  const knownAlertIdsRef = useRef(null);
  useEffect(() => {
    const ativosVermelhos = playlist.filter((c) => c.nivel === "vermelho" && c.alerta?.id);
    if (knownAlertIdsRef.current === null) {
      knownAlertIdsRef.current = new Set(ativosVermelhos.map((c) => c.alerta.id));
      return;
    }
    const novoGrave = ativosVermelhos.find(
      (c) => !knownAlertIdsRef.current.has(c.alerta.id)
    );
    ativosVermelhos.forEach((c) => knownAlertIdsRef.current.add(c.alerta.id));

    if (novoGrave) {
      const idx = playlist.findIndex((c) => c.key === novoGrave.key);
      if (idx >= 0) {
        lastAnnouncedKeyRef.current = `${novoGrave.key}_${idx}`;
        setCurrentIndex(idx);
        setSecondsLeft(prefs.intervaloSeg);
        announceCard(novoGrave, { forceAudio: true });
      }
    }
  }, [playlist, prefs.intervaloSeg, announceCard]);

  const lastAnnouncedKeyRef = useRef("");
  useEffect(() => {
    if (!destaqueAtual || isPaused) return;
    const key = `${destaqueAtual.key}_${safeIndex}`;
    if (lastAnnouncedKeyRef.current !== key) {
      lastAnnouncedKeyRef.current = key;
      announceCard(destaqueAtual);
    }
  }, [destaqueAtual, safeIndex, isPaused, announceCard]);

  useEffect(() => {
    return () => {
      stopAllSpeech();
    };
  }, []);

  useEffect(() => {
    setSecondsLeft(prefs.intervaloSeg);
  }, [prefs.intervaloSeg, safeIndex]);

  useEffect(() => {
    if (isPaused || playlist.length === 0) return;

    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (playlist.length === 1) {
            if (prefs.repetirGraves && destaqueAtual?.nivel === "vermelho") {
              announceCard(destaqueAtual);
            }
            return prefs.intervaloSeg;
          }
          setCurrentIndex((idx) => (idx + 1) % playlist.length);
          return prefs.intervaloSeg;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isPaused, playlist.length, prefs.intervaloSeg, prefs.repetirGraves, destaqueAtual, announceCard]);

  const handlePrev = () => {
    if (playlist.length === 0) return;
    lastAnnouncedKeyRef.current = "";
    setCurrentIndex((idx) => (idx - 1 + playlist.length) % playlist.length);
    setSecondsLeft(prefs.intervaloSeg);
  };

  const handleNext = () => {
    if (playlist.length === 0) return;
    lastAnnouncedKeyRef.current = "";
    setCurrentIndex((idx) => (idx + 1) % playlist.length);
    setSecondsLeft(prefs.intervaloSeg);
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  };

  // Anúncio suave único quando a Recepção registra uma NOVA visita para paciente desta ala
  const knownVisitaIdsRef = useRef(null);
  useEffect(() => {
    const cardsComVisita = cardsGradeTV.filter((c) => c.visitaAtiva?.id);
    if (knownVisitaIdsRef.current === null) {
      knownVisitaIdsRef.current = new Set(cardsComVisita.map((c) => c.visitaAtiva.id));
      return;
    }
    const novaVisitaCard = cardsComVisita.find(
      (c) => !knownVisitaIdsRef.current.has(c.visitaAtiva.id)
    );
    cardsComVisita.forEach((c) => knownVisitaIdsRef.current.add(c.visitaAtiva.id));

    if (novaVisitaCard && !emSilencioNoturnoAgora) {
      if (prefs.somAtivo) playAlertChime("laranja");
      if (prefs.vozAtiva) {
        const idPac = novaVisitaCard.prontuario
          ? `Paciente ${novaVisitaCard.prontuario}`
          : `Paciente ${novaVisitaCard.paciente_nome}`;
        const alaTxt = novaVisitaCard.ala_nome ? `, ${novaVisitaCard.ala_nome}` : "";
        const textoVisita = `Aviso à equipe de enfermagem. ${idPac}${alaTxt}, recebeu visita.`;
        setTimeout(
          () =>
            speakAlertText(
              textoVisita,
              () => setIsSpeaking(true),
              () => setIsSpeaking(false)
            ),
          prefs.somAtivo ? 600 : 100
        );
      }
    }
  }, [cardsGradeTV, emSilencioNoturnoAgora, prefs.somAtivo, prefs.vozAtiva]);

  const stats = useMemo(
    () => ({
      vermelhos: cardsGradeTV.filter((c) => c.nivel === "vermelho").length,
      laranjas: cardsGradeTV.filter((c) => c.nivel === "laranja").length,
      verdes: cardsGradeTV.filter((c) => c.nivel === "verde").length,
      emVisita: cardsGradeTV.filter((c) => Boolean(c.visitaAtiva)).length,
    }),
    [cardsGradeTV]
  );

  const riscoPrincipalDestaque = destaqueAtual?.riscosObjs?.[0] || null;
  const cienciaNoTurnoDestaque = useMemo(
    () =>
      destaqueAtual
        ? getCienciaNoTurnoAtual(destaqueAtual.confirmacoes, clockNow)
        : null,
    [destaqueAtual, clockNow]
  );
  const reavaliacaoDestaque = useMemo(
    () =>
      destaqueAtual
        ? getReavaliacaoStatus(destaqueAtual.avaliado_em, 24, clockNow)
        : { vencida: false, horasAtras: 0 },
    [destaqueAtual, clockNow]
  );

  const labelAlaAtiva =
    prefs.alaEspecifica && prefs.alaEspecifica !== "todas"
      ? prefs.alaEspecifica
      : prefs.filtroAla === "masculina"
      ? "Ala Masculina"
      : prefs.filtroAla === "feminina"
      ? "Ala Feminina"
      : "Todas as Alas";

  const horaRelogio = clockNow.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div
      ref={tvContainerRef}
      className={cn(
        "p-4 space-y-3 min-h-screen bg-slate-100/90 flex flex-col",
        isFullscreen && "fixed inset-0 z-[999] p-3 bg-slate-100 overflow-hidden"
      )}
    >
      {/* Barra de Status Discreta exclusiva do Modo TV (sem botões — só Ala, Contadores, Turno e Relógio) */}
      {isFullscreen && (
        <div className="bg-white/95 rounded-xl border border-slate-200/90 px-4 py-1.5 flex items-center justify-between gap-3 shrink-0 shadow-2xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse shrink-0" />
            <span className="text-xs font-black text-slate-900 uppercase tracking-wide shrink-0">
              ZORION Sentinela
            </span>
            <span className="text-slate-300">•</span>
            <span className="text-xs font-extrabold text-blue-900 truncate">
              {labelAlaAtiva}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Badge className="bg-rose-600 text-white text-[10px] font-bold">
              {stats.vermelhos} Alto
            </Badge>
            <Badge className="bg-amber-500 text-white text-[10px] font-bold">
              {stats.laranjas} Médio
            </Badge>
            <Badge className="bg-emerald-600 text-white text-[10px] font-bold">
              {stats.verdes} Estável
            </Badge>
            {stats.emVisita > 0 && (
              <Badge className="bg-sky-600 text-white text-[10px] font-bold gap-1">
                <Users className="w-3 h-3" />
                {stats.emVisita} Em Visita
              </Badge>
            )}
            {emSilencioNoturnoAgora && (
              <Badge
                variant="outline"
                className="border-indigo-200 bg-indigo-50 text-indigo-800 text-[10px] font-bold gap-1"
              >
                <Moon className="w-3 h-3" />
                Silêncio Noturno
              </Badge>
            )}
            <span className="text-slate-300">|</span>
            <span className="text-xs font-bold text-slate-600">
              Plantão {turnoAtual.labelCurto}
            </span>
            <span className="font-mono text-sm font-black text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
              {horaRelogio}
            </span>
          </div>
        </div>
      )}

      {/* Barra Superior (100% visualização — oculta no Modo TV, sair com ESC) */}
      {!isFullscreen && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base font-black text-slate-900 tracking-tight">
                ZORION Sentinela
              </h1>
              <Badge className="bg-rose-600 text-white font-bold text-[10px] uppercase gap-1">
                <Radio className="w-3 h-3 animate-pulse" />
                {stats.vermelhos} Alto
              </Badge>
              <Badge className="bg-amber-500 text-white font-bold text-[10px] uppercase">
                {stats.laranjas} Médio
              </Badge>
              <Badge className="bg-emerald-600 text-white font-bold text-[10px] uppercase">
                {stats.verdes} Estável
              </Badge>
              {stats.emVisita > 0 && (
                <Badge className="bg-sky-600 text-white font-bold text-[10px] uppercase gap-1">
                  <Users className="w-3 h-3" />
                  {stats.emVisita} Em Visita
                </Badge>
              )}
            </div>

            <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200 ml-1">
              {[
                { id: "todas", label: "Todas" },
                { id: "masculina", label: "Masculina" },
                { id: "feminina", label: "Feminina" },
              ].map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => {
                    updatePref({ filtroAla: op.id, alaEspecifica: "todas" });
                    setCurrentIndex(0);
                  }}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer",
                    prefs.alaEspecifica === "todas" && prefs.filtroAla === op.id
                      ? "bg-blue-600 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  {op.label}
                </button>
              ))}
            </div>

            <select
              value={prefs.alaEspecifica}
              onChange={(e) => {
                updatePref({ alaEspecifica: e.target.value, filtroAla: "todas" });
                setCurrentIndex(0);
              }}
              className="h-8 px-2.5 rounded-xl border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-800 outline-none cursor-pointer max-w-[210px]"
              title="Escolher uma ala específica"
            >
              <option value="todas">Escolher Ala específica...</option>
              {Array.from(
                new Set([
                  ...(alas || []).map((a) => a.nome).filter(Boolean),
                  ...pacientesAtivos.map((p) => p.alaNome).filter(Boolean),
                ])
              )
                .sort((a, b) => a.localeCompare(b))
                .map((nomeAla) => (
                  <option key={nomeAla} value={nomeAla}>
                    {nomeAla}
                  </option>
                ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant={isPaused ? "default" : "outline"}
              onClick={() => setIsPaused((p) => !p)}
              className={cn(
                "h-8 text-[11px] font-bold gap-1",
                isPaused
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "border-slate-200 bg-white text-slate-700"
              )}
            >
              {isPaused ? (
                <>
                  <Play className="w-3.5 h-3.5" /> Retomar
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" /> Pausar
                </>
              )}
            </Button>

            <div className="flex items-center gap-0.5 bg-slate-50 border border-slate-200 rounded-lg px-1 h-8">
              <button
                type="button"
                onClick={handlePrev}
                disabled={playlist.length <= 1}
                className="p-1 text-slate-600 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
                title="Anterior"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono font-bold text-slate-700 px-1">
                {playlist.length > 0 ? `${safeIndex + 1}/${playlist.length}` : "0/0"}
              </span>
              <button
                type="button"
                onClick={handleNext}
                disabled={playlist.length <= 1}
                className="p-1 text-slate-600 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
                title="Próximo"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 h-8">
              <Clock className="w-3 h-3 text-blue-600" />
              <select
                value={prefs.intervaloSeg}
                onChange={(e) =>
                  updatePref({ intervaloSeg: Number(e.target.value) })
                }
                className="bg-transparent text-[11px] font-bold text-slate-800 outline-none cursor-pointer"
              >
                {INTERVALOS_OPCOES.map((op) => (
                  <option key={op.seg} value={op.seg}>
                    {op.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => updatePref({ repetirGraves: !prefs.repetirGraves })}
              className={cn(
                "h-8 px-2 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer",
                prefs.repetirGraves
                  ? "bg-rose-50 border-rose-200 text-rose-700"
                  : "bg-white border-slate-200 text-slate-500"
              )}
              title="Repetição automática dos alertas graves"
            >
              <RefreshCw className="w-3 h-3" />
              Graves
            </button>

            <button
              type="button"
              onClick={() => updatePref({ somAtivo: !prefs.somAtivo })}
              className={cn(
                "h-8 px-2 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer",
                prefs.somAtivo
                  ? "bg-blue-50 border-blue-200 text-blue-800"
                  : "bg-white border-slate-200 text-slate-500"
              )}
              title="Ativar/Desativar aviso sonoro"
            >
              {prefs.somAtivo ? (
                <Bell className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !prefs.vozAtiva;
                updatePref({ vozAtiva: next });
                if (!next) stopAllSpeech();
              }}
              className={cn(
                "h-8 px-2 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer",
                prefs.vozAtiva
                  ? "bg-blue-50 border-blue-200 text-blue-800"
                  : "bg-white border-slate-200 text-slate-500"
              )}
              title="Ativar/Desativar narração por voz"
            >
              {prefs.vozAtiva ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              Voz
            </button>

            <button
              type="button"
              onClick={() => updatePref({ silencioNoturno: !prefs.silencioNoturno })}
              className={cn(
                "h-8 px-2 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer",
                prefs.silencioNoturno
                  ? "bg-indigo-50 border-indigo-200 text-indigo-800"
                  : "bg-white border-slate-200 text-slate-500"
              )}
              title="Silencia a narração automática de rotina entre 22h e 06h (mantém alertas novos de emergência)"
            >
              <Moon className="w-3.5 h-3.5" />
              22h–06h
            </button>

            <button
              type="button"
              onClick={() => updatePref({ modoPrivacidade: !prefs.modoPrivacidade })}
              className={cn(
                "h-8 px-2 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer",
                prefs.modoPrivacidade
                  ? "bg-slate-800 border-slate-800 text-white"
                  : "bg-white border-slate-200 text-slate-600"
              )}
              title="Abrevia sobrenomes na TV (LGPD)"
            >
              {prefs.modoPrivacidade ? (
                <EyeOff className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
              LGPD
            </button>

            <Button
              size="sm"
              onClick={toggleFullscreen}
              className="h-8 text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white gap-1 shadow-xs"
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
              Modo TV
            </Button>
          </div>
        </div>
      )}

      {/* PAINEL TV (SOMENTE VISUALIZAÇÃO) */}
      <div className="flex-1 flex flex-col gap-3 min-h-0">
        {loadingAlertas && loadingPacientes ? (
          <div className="flex-1 bg-white rounded-2xl border border-slate-200 p-10 flex items-center justify-center text-slate-500 text-sm font-semibold">
            Carregando pacientes e alertas de segurança...
          </div>
        ) : cardsGradeTV.length === 0 ? (
          <div className="flex-1 bg-white rounded-3xl border border-slate-200 shadow-xs p-10 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
              <ShieldCheck className="w-9 h-9" />
            </div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Nenhum paciente internado encontrado neste filtro
            </h2>
            <p className="text-xs text-slate-500 max-w-md">
              Este painel é somente visualização. As avaliações de risco são registradas pelos módulos <strong>Médico</strong> e <strong>Enfermagem</strong>.
            </p>
          </div>
        ) : (
          <>
            {/* GRADE SUPERIOR DE PACIENTES (2 FILEIRAS x 4 COLUNAS POR PÁGINA) */}
            <div className="flex-1 flex flex-col justify-between gap-2 min-h-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 auto-rows-min">
                {cardsPaginaAtual.map((card) => {
                  const isFocused = destaqueAtual?.key === card.key;
                  const riscoTop = card.riscosObjs[0];

                  return (
                    <div
                      key={card.key}
                      onClick={() => {
                        if (card.alerta) {
                          const idx = playlist.findIndex((p) => p.key === card.key);
                          if (idx >= 0) {
                            lastAnnouncedKeyRef.current = "";
                            setCurrentIndex(idx);
                            setSecondsLeft(prefs.intervaloSeg);
                          }
                        }
                      }}
                      className={cn(
                        "relative bg-white rounded-2xl border-2 p-2.5 flex items-stretch gap-3 transition-all shadow-xs",
                        card.alerta && "cursor-pointer",
                        isFocused && card.nivel === "vermelho"
                          ? "border-rose-600 ring-4 ring-rose-500/20 shadow-lg shadow-rose-500/15"
                          : isFocused && card.nivel === "laranja"
                          ? "border-amber-500 ring-4 ring-amber-500/20 shadow-lg shadow-amber-500/15"
                          : card.nivel === "vermelho"
                          ? "border-rose-200"
                          : card.nivel === "laranja"
                          ? "border-amber-200"
                          : "border-slate-200/90"
                      )}
                    >
                      {/* Foto do Paciente + Selo EM VISITA (quando há visita ativa na Recepção) */}
                      <div className="w-20 sm:w-24 aspect-[4/5] rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0 flex items-center justify-center relative">
                        {card.foto ? (
                          <img
                            src={card.foto}
                            alt={card.paciente_nome}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-slate-100 to-slate-200 flex flex-col items-center justify-center text-slate-500">
                            <span className="text-xl font-black tracking-tight text-slate-400">
                              {getIniciaisAvatar(card.paciente_nome)}
                            </span>
                            <span className="text-[9px] font-semibold text-slate-400 mt-0.5">
                              Sem foto
                            </span>
                          </div>
                        )}
                        {card.visitaAtiva && (
                          <div className="absolute inset-x-0 bottom-0 bg-sky-600/95 text-white text-[9px] font-black uppercase tracking-wider py-0.5 px-1 flex items-center justify-center gap-1">
                            <Users className="w-2.5 h-2.5 shrink-0" />
                            <span>Em Visita</span>
                          </div>
                        )}
                      </div>

                      {/* Dados e Badge de Risco */}
                      <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
                        <div>
                          <div className="bg-blue-900 text-white font-mono font-black text-sm px-2.5 py-0.5 rounded-lg tracking-wide truncate">
                            {card.prontuario || "S/P"}
                          </div>

                          <p className="text-sm font-black text-slate-900 truncate mt-1 leading-tight">
                            {formatNomeCurto(
                              card.paciente_nome,
                              prefs.modoPrivacidade
                            )}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-500 truncate">
                            {card.ala_nome}
                            {card.leito ? ` · L${card.leito}` : ""}
                          </p>
                        </div>

                        {card.nivel === "vermelho" ? (
                          <div className="bg-gradient-to-r from-red-600 to-rose-600 text-white rounded-xl px-2.5 py-1.5 flex items-center gap-2 shadow-xs">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <div className="min-w-0 leading-tight">
                              <p className="text-[10px] font-bold opacity-95 truncate">
                                {riscoTop?.label || "Risco Grave"}
                              </p>
                              <p className="text-xs font-black tracking-wider uppercase">
                                ALTO
                              </p>
                            </div>
                          </div>
                        ) : card.nivel === "laranja" ? (
                          <div className="bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-xl px-2.5 py-1.5 flex items-center gap-2 shadow-xs">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <div className="min-w-0 leading-tight">
                              <p className="text-[10px] font-bold opacity-95 truncate">
                                {riscoTop?.label || "Observação"}
                              </p>
                              <p className="text-xs font-black tracking-wider uppercase">
                                MÉDIO
                              </p>
                            </div>
                          </div>
                        ) : (
                          <div className="bg-emerald-600 text-white rounded-xl px-2.5 py-2 flex items-center justify-center gap-1.5 shadow-xs">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span className="text-[11px] font-extrabold tracking-tight">
                              Sem Risco Grave
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Indicador de Página da Grade (ex: 1/2) */}
              {totalGridPages > 1 && (
                <div className="flex items-center justify-between px-1 pt-0.5">
                  <span className="text-[11px] font-bold text-slate-500">
                    Exibindo{" "}
                    <strong>
                      {safeGridPage * CARDS_POR_PAGINA + 1}–
                      {Math.min(
                        (safeGridPage + 1) * CARDS_POR_PAGINA,
                        cardsGradeTV.length
                      )}
                    </strong>{" "}
                    de <strong>{cardsGradeTV.length}</strong> pacientes
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setGridPage(
                          (p) => (p - 1 + totalGridPages) % totalGridPages
                        )
                      }
                      className="h-7 w-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700 cursor-pointer shadow-xs"
                      title="Página anterior"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    <div className="flex items-center gap-1 px-2.5 h-7 rounded-lg bg-white border border-slate-200 shadow-xs">
                      {Array.from({ length: totalGridPages }).map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setGridPage(idx)}
                          className={cn(
                            "h-2 rounded-full transition-all cursor-pointer",
                            idx === safeGridPage
                              ? "w-5 bg-blue-600"
                              : "w-2 bg-slate-300 hover:bg-slate-400"
                          )}
                          title={`Ir para página ${idx + 1}`}
                        />
                      ))}
                      <span className="text-[11px] font-mono font-black text-slate-700 ml-1.5">
                        {safeGridPage + 1}/{totalGridPages}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setGridPage((p) => (p + 1) % totalGridPages)
                      }
                      className="h-7 w-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700 cursor-pointer shadow-xs"
                      title="Próxima página"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* BANNER INFERIOR DE DESTAQUE DO ALERTA EM FOCO */}
            {destaqueAtual && (
              <div
                className={cn(
                  "bg-white rounded-3xl border-[3px] shadow-md overflow-hidden shrink-0 transition-all",
                  destaqueAtual.nivel === "vermelho"
                    ? "border-rose-600"
                    : "border-amber-500"
                )}
              >
                <div className="h-1.5 w-full bg-slate-100">
                  <div
                    className={cn(
                      "h-full transition-all duration-1000 linear",
                      destaqueAtual.nivel === "vermelho"
                        ? "bg-rose-600"
                        : "bg-amber-500"
                    )}
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, (secondsLeft / prefs.intervaloSeg) * 100)
                      )}%`,
                    }}
                  />
                </div>

                <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                  {/* 1. Foto Grande */}
                  <div className="lg:col-span-2 flex justify-center">
                    <div className="w-32 h-36 sm:w-36 sm:h-40 rounded-2xl overflow-hidden border-2 border-slate-200 bg-slate-100 shadow-xs flex items-center justify-center">
                      {destaqueAtual.foto ? (
                        <img
                          src={destaqueAtual.foto}
                          alt={destaqueAtual.paciente_nome}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-slate-400">
                          <span className="text-3xl font-black">
                            {getIniciaisAvatar(destaqueAtual.paciente_nome)}
                          </span>
                          <span className="text-[10px] font-semibold mt-1">
                            Sem foto
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 2. Alerta Gigante + Identificação */}
                  <div className="lg:col-span-4 space-y-2 text-center lg:text-left">
                    <div
                      className={cn(
                        "rounded-2xl px-4 py-2 text-white inline-flex items-center justify-center gap-2 w-full shadow-xs",
                        destaqueAtual.nivel === "vermelho"
                          ? "bg-gradient-to-r from-red-600 to-rose-600"
                          : "bg-gradient-to-r from-amber-500 to-orange-500"
                      )}
                    >
                      <AlertTriangle className="w-6 h-6 shrink-0" />
                      <span className="text-base sm:text-lg font-black uppercase tracking-wide truncate">
                        {riscoPrincipalDestaque?.label || "ALERTA DE RISCO"}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-center lg:justify-between gap-2 flex-wrap">
                      <span
                        className={cn(
                          "text-4xl sm:text-5xl font-black tracking-tight leading-none",
                          destaqueAtual.nivel === "vermelho"
                            ? "text-rose-600"
                            : "text-amber-600"
                        )}
                      >
                        {destaqueAtual.nivel === "vermelho" ? "ALTO" : "MÉDIO"}
                      </span>
                      {destaqueAtual.riscosObjs.length > 1 && (
                        <div className="flex flex-wrap gap-1">
                          {destaqueAtual.riscosObjs.slice(1).map((r) => (
                            <Badge
                              key={r.id}
                              className={cn(
                                "text-[10px] font-bold text-white",
                                r.nivel === "vermelho"
                                  ? "bg-rose-600"
                                  : "bg-amber-500"
                              )}
                            >
                              + {r.label}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-1 border-t border-slate-200">
                      <p className="text-base sm:text-lg font-black text-slate-900 leading-tight">
                        Paciente: {destaqueAtual.prontuario || "S/P"} –{" "}
                        {formatNomeCurto(
                          destaqueAtual.paciente_nome,
                          prefs.modoPrivacidade
                        )}
                      </p>
                      <div className="flex items-center justify-center lg:justify-start gap-2 flex-wrap mt-0.5">
                        <p className="text-xs sm:text-sm font-semibold text-slate-600">
                          Ala: {destaqueAtual.ala_nome}
                          {destaqueAtual.leito
                            ? ` · Leito ${destaqueAtual.leito}`
                            : ""}
                        </p>
                        {destaqueAtual.visitaAtiva && (
                          <Badge className="bg-sky-600 text-white text-[10px] font-bold gap-1">
                            <Users className="w-3 h-3" />
                            Em visita
                            {!prefs.modoPrivacidade && destaqueAtual.visitaAtiva.parentesco
                              ? ` (${destaqueAtual.visitaAtiva.parentesco})`
                              : ""}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 3. Observações + Última Avaliação + Ciência */}
                  <div className="lg:col-span-3 lg:border-l lg:border-slate-200 lg:pl-4 space-y-2.5">
                    <div className="bg-blue-900 text-white rounded-xl px-3 py-1.5 inline-flex items-center gap-1.5 text-xs font-extrabold w-full">
                      <Info className="w-4 h-4 shrink-0" />
                      Observações
                    </div>

                    <p className="text-xs sm:text-sm font-semibold text-slate-700 leading-snug line-clamp-2 min-h-[2.25rem]">
                      {destaqueAtual.observacaoClinica ||
                        destaqueAtual.orientacao ||
                        "Paciente sob monitoramento prioritário da equipe assistencial."}
                    </p>

                    <div className="flex items-start gap-2 text-xs text-slate-600">
                      <Calendar className="w-4 h-4 text-blue-800 shrink-0 mt-0.5" />
                      <div className="leading-tight">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-extrabold text-slate-800">
                            Última Avaliação
                          </p>
                          {reavaliacaoDestaque.vencida && (
                            <Badge className="bg-amber-100 text-amber-900 border border-amber-300 text-[9.5px] font-bold py-0 h-4">
                              Reavaliar (&gt;24h)
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] font-semibold">
                          {formatDataHora(destaqueAtual.avaliado_em)}
                        </p>
                        <p className="text-[10.5px] text-slate-500">
                          Por: {destaqueAtual.avaliado_por || "Equipe"}
                        </p>
                      </div>
                    </div>

                    {cienciaNoTurnoDestaque ? (
                      <div className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">
                          Ciência ({turnoAtual.labelCurto}):{" "}
                          {cienciaNoTurnoDestaque.profissional}
                        </span>
                      </div>
                    ) : (
                      <div className="text-[11px] font-semibold text-amber-800 flex items-center gap-1.5 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                        <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="truncate">
                          Aguardando ciência no plantão {turnoAtual.labelCurto.toLowerCase()}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 4. Áudio / Chamada Enfermagem */}
                  <div className="lg:col-span-3">
                    <div className="rounded-2xl bg-blue-50/90 border border-blue-200 p-3.5 flex flex-col items-center text-center justify-between gap-2.5 h-full">
                      <button
                        type="button"
                        onClick={() => announceCard(destaqueAtual, { forceAudio: true })}
                        className={cn(
                          "w-12 h-12 rounded-2xl bg-white border border-blue-200 shadow-xs flex items-center justify-center text-blue-900 hover:bg-blue-100 transition-all cursor-pointer",
                          isSpeaking && "ring-4 ring-blue-400/40 scale-105"
                        )}
                        title="Repetir aviso sonoro e narração"
                      >
                        <Volume2
                          className={cn(
                            "w-7 h-7",
                            isSpeaking && "animate-pulse text-blue-600"
                          )}
                        />
                      </button>

                      <div>
                        <p className="text-sm sm:text-base font-black text-blue-950 leading-tight">
                          Atenção, equipe de enfermagem!
                        </p>
                        <p className="text-[10px] font-bold text-blue-700/80 mt-0.5 font-mono">
                          {isPaused
                            ? "APRESENTAÇÃO PAUSADA"
                            : `PRÓXIMO EM ${formatCountdown(secondsLeft)}`}
                        </p>
                      </div>

                      <div className="w-full bg-blue-900 text-white rounded-xl px-3 py-2 text-xs sm:text-sm font-extrabold leading-snug shadow-xs">
                        {destaqueAtual.orientacao ||
                          riscoPrincipalDestaque?.orientacaoPadrao ||
                          "Manter vigilância contínua."}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
