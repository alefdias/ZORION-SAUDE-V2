/**
 * AppInitializer.jsx
 * Componente de inicialização inteligente.
 * Exibe tela de loading enquanto o sistema decide entre:
 *   - Usar dados locais SQLite (abre instantaneamente)
 *   - Baixar dados iniciais do Nuvem (primeira execução)
 */

import { useEffect, useState, createContext, useContext } from "react";
import { initializeApp, initSyncManager } from "@/api/syncManager";
import { carregarConfiguracaoBanco } from "@/api/dbConfig";
import { getEdition } from "@/config/editions";
import { ZorionLogo } from "@/components/ZorionLogo";
import {
  ALL_THEME_CLASSES,
  THEMES_LIST,
  updateFaviconForTheme,
} from "@/components/layout/navigationConfig";
import { WelcomeScreen } from "./WelcomeScreen";

// ─── Contexto global para controle da WelcomeScreen ───────────────────────────
export const WelcomeContext = createContext({ showWelcome: () => {} });
export const useWelcome = () => useContext(WelcomeContext);

// ─── Toque suave de inicialização (Web Audio API, 100% offline) ──────────────

function playStartupChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime + 0.06;
    // Acorde ascendente suave e elegante (C5 -> E5 -> G5 -> C6)
    const notes = [
      { freq: 523.25, start: 0.0, dur: 0.55, gain: 0.075 },
      { freq: 659.25, start: 0.11, dur: 0.55, gain: 0.075 },
      { freq: 783.99, start: 0.22, dur: 0.65, gain: 0.08 },
      { freq: 1046.5, start: 0.34, dur: 0.85, gain: 0.065 },
    ];

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.9, now);
    master.connect(ctx.destination);

    notes.forEach(({ freq, start, dur, gain }) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + start);

      env.gain.setValueAtTime(0.0001, now + start);
      env.gain.exponentialRampToValueAtTime(gain, now + start + 0.035);
      env.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);

      osc.connect(env);
      env.connect(master);

      osc.start(now + start);
      osc.stop(now + start + dur + 0.05);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1500);
  } catch {
    // Navegador/WebView pode bloquear autoplay sem interação; ignora silenciosamente
  }
}

// ─── Tela de abertura / loading v2 com animação da logo ───────────────────────

function LoadingScreen({ message, progress, mode, fadingOut }) {
  const edition = getEdition();

  useEffect(() => {
    try {
      const saved = localStorage.getItem("zorion_theme") || "theme-ocean";
      const safeTheme = THEMES_LIST.some((t) => t.id === saved) ? saved : "theme-ocean";
      document.documentElement.classList.remove(...ALL_THEME_CLASSES);
      document.documentElement.classList.add(safeTheme);
      updateFaviconForTheme(safeTheme);
    } catch {
      // ignore
    }
    playStartupChime();
  }, []);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background:
          "radial-gradient(circle at 50% 35%, #ffffff 0%, var(--theme-50, #eff6ff) 55%, #f8fafc 100%)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
        color: "#0f172a",
        overflow: "hidden",
        opacity: fadingOut ? 0 : 1,
        transform: fadingOut ? "scale(1.02)" : "scale(1)",
        transition: "opacity 0.4s ease, transform 0.4s ease",
      }}
    >
      {/* Brilhos ambientais suaves com a cor do tema */}
      <div
        style={{
          position: "absolute",
          top: "-18%",
          right: "-10%",
          width: 460,
          height: 460,
          borderRadius: "9999px",
          background: "var(--theme-200, #bfdbfe)",
          opacity: 0.35,
          filter: "blur(90px)",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: "-20%",
          left: "-12%",
          width: 440,
          height: 440,
          borderRadius: "9999px",
          background: "var(--theme-100, #dbeafe)",
          opacity: 0.45,
          filter: "blur(90px)",
          pointerEvents: "none",
        }}
      />

      {/* Container central com Logo animada */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        <div
          style={{
            position: "relative",
            width: 112,
            height: 112,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 28,
          }}
        >
          {/* Anel de pulso suave */}
          <div
            style={{
              position: "absolute",
              inset: -10,
              borderRadius: 34,
              border: "2px solid var(--theme-400, #60a5fa)",
              animation: "zorionPulseRing 2s cubic-bezier(0.22, 1, 0.36, 1) infinite",
              pointerEvents: "none",
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: -4,
              borderRadius: 30,
              background: "var(--theme-200, #bfdbfe)",
              opacity: 0.35,
              filter: "blur(14px)",
              animation: "zorionGlow 2.4s ease-in-out infinite",
              pointerEvents: "none",
            }}
          />

          {/* Logo oficial ZORION v2 com entrada giratória suave + flutuação */}
          <div
            style={{
              width: 96,
              height: 96,
              animation:
                "zorionLogoEnter 0.85s cubic-bezier(0.22, 1, 0.36, 1) forwards, zorionFloat 3s ease-in-out 0.85s infinite",
              filter: "drop-shadow(0 18px 30px rgba(15, 23, 42, 0.16))",
            }}
          >
            <ZorionLogo style={{ width: "100%", height: "100%" }} />
          </div>
        </div>

        {/* Nome do aplicativo + selo v2 */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginBottom: 8,
            animation: "zorionFadeUp 0.65s ease-out 0.15s both",
          }}
        >
          <h1
            style={{
              fontSize: 28,
              fontWeight: 900,
              margin: 0,
              letterSpacing: "-0.02em",
              color: "#0f172a",
            }}
          >
            ZORION SAÚDE
          </h1>
          <span
            style={{
              fontSize: 12,
              fontWeight: 800,
              padding: "3px 9px",
              borderRadius: 9999,
              background: "var(--theme-600, #2563eb)",
              color: "#ffffff",
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              boxShadow: "0 4px 12px rgba(37, 99, 235, 0.25)",
            }}
          >
            v2
          </span>
        </div>

        {/* Subtítulo da edição */}
        <p
          style={{
            fontSize: 13,
            fontWeight: 600,
            color: "var(--theme-700, #1d4ed8)",
            margin: "0 0 28px",
            letterSpacing: "0.01em",
            animation: "zorionFadeUp 0.65s ease-out 0.25s both",
          }}
        >
          {edition?.name || "Gestão Farmacêutica & Clínica Hospitalar"}
        </p>

        {/* Barra de progresso moderna com brilho */}
        <div
          style={{
            width: 260,
            height: 6,
            borderRadius: 9999,
            background: "rgba(15, 23, 42, 0.08)",
            overflow: "hidden",
            position: "relative",
            animation: "zorionFadeUp 0.65s ease-out 0.35s both",
          }}
        >
          <div
            style={{
              height: "100%",
              borderRadius: 9999,
              background:
                "linear-gradient(90deg, var(--theme-700, #1d4ed8), var(--theme-500, #3b82f6), var(--theme-400, #60a5fa))",
              width: `${Math.max(progress, 12)}%`,
              transition: "width 0.35s cubic-bezier(0.22, 1, 0.36, 1)",
              position: "relative",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                position: "absolute",
                inset: 0,
                background:
                  "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.55) 50%, transparent 100%)",
                animation: "zorionShimmer 1.3s ease-in-out infinite",
              }}
            />
          </div>
        </div>

        <p
          style={{
            fontSize: 12,
            fontWeight: 500,
            color: "#64748b",
            marginTop: 14,
            maxWidth: 320,
            textAlign: "center",
            animation: "zorionFadeUp 0.65s ease-out 0.4s both",
          }}
        >
          {mode === "Nuvem"
            ? "Sincronizando dados do servidor…"
            : message}
        </p>
      </div>
    </div>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────

export function AppInitializer({ children }) {
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [fadingOut, setFadingOut] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [message, setMessage] = useState("Preparando ambiente clínico…");
  const [progress, setProgress] = useState(15);
  const [mode, setMode] = useState(null);

  useEffect(() => {
    // Modo somente DEV usado pelo gerador automatizado de POP (scripts/gerar-pop.mjs)
    if (
      import.meta.env.DEV &&
      typeof window !== "undefined" &&
      window.location.search.includes("pop_capture=1")
    ) {
      setLoading(false);
      setShowWelcome(false);
      setReady(true);
      return;
    }

    let cancelled = false;
    const startedAt = Date.now();
    const MIN_SPLASH_MS = 1350;

    const finishSplash = () => {
      const elapsed = Date.now() - startedAt;
      const wait = Math.max(0, MIN_SPLASH_MS - elapsed);
      setTimeout(() => {
        if (cancelled) return;
        setFadingOut(true);
        setTimeout(() => {
          if (cancelled) return;
          setLoading(false);
          if (getEdition().id === "sentinela") {
            try {
              sessionStorage.setItem("zorion_active_section", "sentinela");
              sessionStorage.setItem("zorion_selected_module", "sentinela");
              if (!sessionStorage.getItem("zorion_active_user")) {
                sessionStorage.setItem(
                  "zorion_active_user",
                  JSON.stringify({
                    id: "sentinela-tv",
                    full_name: "Painel TV Sentinela",
                    nome: "Painel TV Sentinela",
                    role: "visualizador",
                    modulos: ["sentinela"],
                  })
                );
              }
            } catch {
              // ignore
            }
            window.location.hash = "#/Sentinela";
            setShowWelcome(false);
            setReady(true);
          } else {
            setShowWelcome(true);
          }
        }, 380);
      }, wait);
    };

    async function start() {
      try {
        // Carrega a configuração do servidor (e migra a senha legada para o
        // cofre do SO) antes de qualquer consulta ao banco.
        await carregarConfiguracaoBanco();

        // A edição Diretoria usa usuário PostgreSQL somente leitura.
        // Não executa DDL/UPDATE de inicialização.
        if (getEdition().readOnly) {
          setMessage("Abrindo painel executivo…");
          setProgress(100);
          finishSplash();
          return;
        }

        setMessage("Verificando banco de dados local…");
        setProgress(35);

        const result = await initializeApp();

        if (cancelled) return;

        if (result.mode === "local") {
          setMessage("Sistema pronto. Abrindo acesso…");
          setProgress(100);
          setMode("local");
          finishSplash();
        } else if (result.mode === "Nuvem") {
          setMessage("Carga inicial concluída. Abrindo acesso…");
          setProgress(100);
          setMode("Nuvem");
          finishSplash();
        } else {
          setMessage("Iniciando em modo local…");
          setProgress(100);
          finishSplash();
        }

        // Inicia listeners de rede
        initSyncManager();
      } catch (e) {
        console.error("[AppInitializer] Erro:", e);
        setMessage("Abrindo sistema em modo local…");
        setProgress(100);
        finishSplash();
      }
    }

    start();
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return (
      <LoadingScreen
        message={message}
        progress={progress}
        mode={mode}
        fadingOut={fadingOut}
      />
    );
  }

  if (showWelcome) {
    return (
      <WelcomeScreen
        onEnter={(modKey) => {
          setShowWelcome(false);
          setReady(true);
          
          // Mapeamento de modulos para rotas
          const routeMap = {
            carrinho_enfermagem: "#/CarrinhoParada",
            carrinho_farmacia: "#/CarrinhoParada",
            carrinho_parada: "#/CarrinhoParada",
            estoque_farmacia: "#/Dashboard",
            pacientes_medicao: "#/PacientesMedicao",
            farmacia_satelite: "#/Satelite",
            responsavel_tecnico: "#/ResponsavelTecnico",
            diretoria: "#/Diretoria",
            rh: "#/RH",
            medico: "#/Medico",
            recepcao: "#/Recepcao",
            enfermagem: "#/Enfermagem",
            terapia_ocupacional: "#/TerapiaOcupacional",
            servico_social: "#/ServicoSocial",
            nir: "#/NIR",
            sentinela: "#/Sentinela",
            etiquetadora: "#/Etiquetadora"
          };

          const sectionMap = {
            carrinho_enfermagem: "carrinho",
            carrinho_farmacia: "carrinho",
            carrinho_parada: "carrinho",
            estoque_farmacia: "estoque",
            pacientes_medicao: "satelite",
            farmacia_satelite: "satelite",
            responsavel_tecnico: "rt",
            diretoria: "diretoria",
            rh: "rh",
            medico: "medico",
            recepcao: "recepcao",
            enfermagem: "enfermagem",
            terapia_ocupacional: "terapia_ocupacional",
            servico_social: "servico_social",
            nir: "nir",
            sentinela: "sentinela",
            etiquetadora: "etiquetadora"
          };
          if (sectionMap[modKey]) {
            try {
              sessionStorage.setItem("zorion_active_section", sectionMap[modKey]);
              sessionStorage.setItem("zorion_selected_module", modKey);
            } catch (e) {}
          }
          
          if (routeMap[modKey]) {
            window.location.hash = routeMap[modKey];
          }
        }}
      />
    );
  }

  return (
    <WelcomeContext.Provider value={{ showWelcome: () => setShowWelcome(true) }}>
      {children}
    </WelcomeContext.Provider>
  );
}
