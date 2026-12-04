/**
 * Configuração do servidor PostgreSQL no lado do renderer.
 *
 * A senha do banco não fica mais no `localStorage`: ela é entregue ao processo
 * Rust, que a guarda no cofre do sistema operacional. Este módulo mantém apenas
 * um cache em memória dos dados não sensíveis (`ip`, banco e usuário) e o token
 * de sessão do usuário (em `sessionStorage`, some ao fechar a janela).
 */

import { invoke } from "@tauri-apps/api/core";

const CHAVE_SESSAO = "zorion_session_token";

function lerLocal(chave, padrao = "") {
  try {
    return localStorage.getItem(chave) || padrao;
  } catch {
    return padrao;
  }
}

function gravarLocal(chave, valor) {
  try {
    if (valor) localStorage.setItem(chave, valor);
  } catch {
    /* localStorage indisponível */
  }
}

// Hidratação síncrona com dados não sensíveis para que os efeitos do React
// saibam que existe servidor configurado antes da chamada assíncrona ao Rust.
let cache = {
  ip: lerLocal("pg_ip"),
  dbName: lerLocal("pg_db", "zorionv2"),
  user: lerLocal("pg_user", "postgres"),
  temSenha: false,
};

export function getPgConfig() {
  if (!cache.ip) {
    throw new Error("PostgreSQL não configurado.");
  }
  return {
    ip: cache.ip,
    dbName: cache.dbName || "zorionv2",
    user: cache.user || "postgres",
    // A senha nunca é necessária no renderer: o Rust resolve no cofre.
    password: "",
  };
}

export function isConfigured() {
  return Boolean(cache.ip);
}

export function configuracaoAtual() {
  return { ...cache };
}

/**
 * Migra a senha legada do `localStorage` para o cofre e carrega o resumo atual.
 * Deve rodar uma vez no boot, antes das consultas ao banco.
 */
export async function carregarConfiguracaoBanco() {
  const ipLegado = lerLocal("pg_ip");
  const dbLegado = lerLocal("pg_db", "zorionv2");
  const userLegado = lerLocal("pg_user", "postgres");
  const senhaLegada = lerLocal("pg_pass");

  let migrou = false;
  if (ipLegado && senhaLegada) {
    try {
      await invoke("salvar_configuracao_servidor", {
        ip: ipLegado,
        dbName: dbLegado,
        user: userLegado,
        password: senhaLegada,
      });
      migrou = true;
    } catch (erro) {
      console.warn("[dbConfig] Falha ao migrar senha para o cofre:", erro);
    }
  }

  try {
    const resumo = await invoke("carregar_configuracao_servidor");
    if (resumo) {
      cache = {
        ip: resumo.ip || "",
        dbName: resumo.dbName || "zorionv2",
        user: resumo.user || "postgres",
        temSenha: Boolean(resumo.temSenha),
      };
      gravarLocal("pg_ip", cache.ip);
      gravarLocal("pg_db", cache.dbName);
      gravarLocal("pg_user", cache.user);
    }
  } catch (erro) {
    console.warn("[dbConfig] Falha ao carregar configuração do servidor:", erro);
  }

  // A senha só sai do localStorage depois de estar no cofre.
  if (migrou) {
    try {
      localStorage.removeItem("pg_pass");
    } catch {
      /* localStorage indisponível */
    }
  }

  return { ...cache };
}

/** Salva a conexão (senha no cofre do SO) e atualiza o cache local. */
export async function salvarConfiguracaoBanco({ ip, dbName, user, password }) {
  await invoke("salvar_configuracao_servidor", {
    ip,
    dbName,
    user: user || "postgres",
    password: password || "",
  });

  cache = {
    ip,
    dbName: dbName || "zorionv2",
    user: user || "postgres",
    temSenha: true,
  };

  gravarLocal("pg_ip", cache.ip);
  gravarLocal("pg_db", cache.dbName);
  gravarLocal("pg_user", cache.user);
  try {
    localStorage.removeItem("pg_pass");
  } catch {
    /* localStorage indisponível */
  }

  return { ...cache };
}

// ─── Sessão do usuário ────────────────────────────────────────────────────────

export function getSessionToken() {
  try {
    return sessionStorage.getItem(CHAVE_SESSAO) || "";
  } catch {
    return "";
  }
}

export function setSessionToken(token) {
  try {
    if (token) sessionStorage.setItem(CHAVE_SESSAO, token);
    else sessionStorage.removeItem(CHAVE_SESSAO);
  } catch {
    /* sessionStorage indisponível */
  }
}

export async function validarSessao() {
  const token = getSessionToken();
  if (!token) return false;
  try {
    return await invoke("validar_sessao", { token });
  } catch {
    return false;
  }
}

export async function encerrarSessao() {
  const token = getSessionToken();
  setSessionToken("");
  if (!token) return;
  try {
    await invoke("encerrar_sessao", { token });
  } catch {
    /* sessão já expirada */
  }
}
