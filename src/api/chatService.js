import { invoke } from "@tauri-apps/api/core";

function getPgConfig() {
  const ip = localStorage.getItem("pg_ip");
  const dbName = localStorage.getItem("pg_db") || "zorionv2";
  const password = localStorage.getItem("pg_pass");
  if (!ip || !password) {
    throw new Error("PostgreSQL não configurado.");
  }
  return { ip, dbName, user: localStorage.getItem("pg_user") || "postgres", password };
}

function esc(val) {
  return String(val ?? "").replace(/'/g, "''");
}

let tableEnsured = false;

export const HOSPITAL_MODULES = [
  "Central",
  "Satélite",
  "Médico",
  "Enfermagem",
  "Terapia Ocupacional",
  "Serviço Social",
  "NIR",
  "Recepção",
  "RT",
  "Diretoria",
  "RH",
];

export const CHAT_CHANNELS = [
  {
    id: "farmacia_recepcao",
    nome: "Geral (Todo o Hospital)",
    descricao: "Canal aberto e integrado entre todos os setores e profissionais",
    categoria: "geral",
    cor: "blue",
    tag: "Geral",
  },
  {
    id: "central_satelite",
    nome: "Satélite ⇄ Central",
    descricao: "Linha direta de reposição, pedidos e urgências de estoque",
    categoria: "direto",
    cor: "sky",
    tag: "Farmácia",
  },
  {
    id: "medico_farmacia",
    nome: "Médico ⇄ Farmácia",
    descricao: "Dúvidas de prescrição, substituições e compras especiais",
    categoria: "direto",
    cor: "teal",
    tag: "Clínico",
  },
  {
    id: "enfermagem_medico",
    nome: "Enfermagem ⇄ Médico",
    descricao: "Intercorrências de plantão, aprazamento e condutas",
    categoria: "direto",
    cor: "emerald",
    tag: "Plantão",
  },
  {
    id: "modulo_central",
    nome: "Farmácia Central",
    descricao: "Comunicação e avisos da Farmácia Central",
    categoria: "modulo",
    cor: "blue",
    tag: "Central",
  },
  {
    id: "modulo_satelite",
    nome: "Farmácia Satélite",
    descricao: "Comunicação da Farmácia Satélite e dispensação",
    categoria: "modulo",
    cor: "emerald",
    tag: "Satélite",
  },
  {
    id: "modulo_medico",
    nome: "Corpo Clínico (Médico)",
    descricao: "Canal da equipe médica e prescrição",
    categoria: "modulo",
    cor: "indigo",
    tag: "Médico",
  },
  {
    id: "modulo_enfermagem",
    nome: "Enfermagem",
    descricao: "Equipe de enfermagem, técnicos e passagens de plantão",
    categoria: "modulo",
    cor: "teal",
    tag: "Enfermagem",
  },
  {
    id: "modulo_to",
    nome: "Terapia Ocupacional",
    descricao: "Equipe de Terapia Ocupacional, grupos e altas",
    categoria: "modulo",
    cor: "violet",
    tag: "TO",
  },
  {
    id: "modulo_ss",
    nome: "Serviço Social",
    descricao: "Equipe de Serviço Social, benefícios, rede e altas",
    categoria: "modulo",
    cor: "teal",
    tag: "Serviço Social",
  },
  {
    id: "modulo_nir",
    nome: "NIR — Regulação",
    descricao: "Núcleo Interno de Regulação: leitos, fila, transferências e altas",
    categoria: "modulo",
    cor: "sky",
    tag: "NIR",
  },
  {
    id: "modulo_recepcao",
    nome: "Recepção / Internação",
    descricao: "Internações, leitos, altas e visitas",
    categoria: "modulo",
    cor: "purple",
    tag: "Recepção",
  },
  {
    id: "modulo_gestao",
    nome: "RT · Diretoria · RH",
    descricao: "Gestão técnica, administrativa e recursos humanos",
    categoria: "modulo",
    cor: "amber",
    tag: "Gestão",
  },
];

export function normalizeModuleLabel(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return "Geral";
  if (s.includes("satel") || s.includes("satél")) return "Satélite";
  if (s.includes("central") || s.includes("estoque")) return "Central";
  if (s.includes("medic") || s.includes("médic")) return "Médico";
  if (s.includes("enferm")) return "Enfermagem";
  if (s.includes("terapia") || s === "to") return "Terapia Ocupacional";
  if (s.includes("social") || s === "ss") return "Serviço Social";
  if (s.includes("nir") || s.includes("regul")) return "NIR";
  if (s.includes("recep")) return "Recepção";
  if (s === "rt" || s.includes("responsavel") || s.includes("técnic")) return "RT";
  if (s.includes("diretor")) return "Diretoria";
  if (s === "rh" || s.includes("recursos")) return "RH";
  if (s.includes("carrinho")) return "Carrinho";
  return raw;
}

export async function ensureChatTable() {
  if (tableEnsured) return;
  try {
    const { ip, dbName, user, password } = getPgConfig();
    const query = `
      CREATE TABLE IF NOT EXISTS "ChatMessage" (
          "id" TEXT PRIMARY KEY,
          "canal" TEXT DEFAULT 'farmacia_recepcao',
          "remetente_id" TEXT,
          "remetente_modulo" TEXT NOT NULL,
          "remetente_usuario" TEXT NOT NULL,
          "remetente_cargo" TEXT,
          "destinatario_id" TEXT,
          "destinatario_nome" TEXT,
          "destinatario_modulo" TEXT,
          "mensagem" TEXT NOT NULL,
          "lida" BOOLEAN DEFAULT false,
          "created_at" TEXT NOT NULL,
          "deleted_at" TEXT
      );
      ALTER TABLE "ChatMessage" ADD COLUMN IF NOT EXISTS "remetente_id" TEXT;
      ALTER TABLE "ChatMessage" ADD COLUMN IF NOT EXISTS "destinatario_id" TEXT;
      ALTER TABLE "ChatMessage" ADD COLUMN IF NOT EXISTS "destinatario_nome" TEXT;
      ALTER TABLE "ChatMessage" ADD COLUMN IF NOT EXISTS "destinatario_modulo" TEXT;
      CREATE INDEX IF NOT EXISTS "idx_chat_canal_created" ON "ChatMessage" ("canal", "created_at");
      CREATE INDEX IF NOT EXISTS "idx_chat_remetente" ON "ChatMessage" ("remetente_id");
      CREATE INDEX IF NOT EXISTS "idx_chat_destinatario" ON "ChatMessage" ("destinatario_id");

      ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "status_online" TEXT DEFAULT 'offline';
      ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "ultimo_acesso" TEXT;
      ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "modulo_ativo" TEXT;
      ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "crm" TEXT;
      ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "coren" TEXT;
      ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "crf" TEXT;
      ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "crefito" TEXT;
      ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "cress" TEXT;
      ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "especialidade" TEXT;
    `;
    await invoke("execute_postgres", { ip, dbName, user, password, query });
    tableEnsured = true;
  } catch (e) {
    console.warn("Aviso ao verificar tabela ChatMessage:", e);
  }
}

export const ChatService = {
  getChannels() {
    return CHAT_CHANNELS;
  },

  getDmChannel(idA, idB) {
    if (!idA || !idB) return null;
    const a = String(idA).toLowerCase().trim();
    const b = String(idB).toLowerCase().trim();
    if (!a || !b) return null;
    const sorted = [a, b].sort();
    return `dm_${sorted[0]}_${sorted[1]}`;
  },

  async updatePresence(userId, status = "online", modulo = "Geral", userLogin = null) {
    if (!userId && !userLogin) return;
    try {
      await ensureChatTable();
      const { ip, dbName, user, password } = getPgConfig();
      const now = new Date().toISOString();
      const keys = [userId, userLogin].filter(Boolean).map((k) => `'${esc(String(k).toLowerCase().trim())}'`);
      if (keys.length === 0) return;

      const safeStatus = esc(status || "online");
      const safeModulo = esc(normalizeModuleLabel(modulo || "Geral"));

      const query = `
        UPDATE "Usuario"
        SET "status_online" = '${safeStatus}',
            "ultimo_acesso" = '${now}',
            "modulo_ativo" = '${safeModulo}'
        WHERE LOWER(COALESCE("id", '')) IN (${keys.join(", ")})
           OR LOWER(COALESCE("login", '')) IN (${keys.join(", ")});
      `;
      await invoke("execute_postgres", { ip, dbName, user, password, query });
    } catch (e) {
      console.warn("Erro ao atualizar presença:", e);
    }
  },

  async listStaff(currentUserId = null, currentUserLogin = null) {
    try {
      await ensureChatTable();
      const { ip, dbName, user, password } = getPgConfig();
      const query = `
        SELECT "id", "nome", "login", "perfil", "crm", "coren", "crf", "crefito", "cress", "especialidade",
               COALESCE("status_online", 'offline') as status_online,
               "ultimo_acesso", "modulo_ativo"
        FROM "Usuario"
        WHERE "deleted_at" IS NULL
        ORDER BY "nome" ASC;
      `;
      const rows = await invoke("query_postgres", { ip, dbName, user, password, query });
      const now = Date.now();
      const myKeys = [currentUserId, currentUserLogin]
        .filter(Boolean)
        .map((x) => String(x).toLowerCase().trim());

      const processed = (rows || []).map((u) => {
        let effectiveStatus = u.status_online || "offline";
        let vistoTexto = "Offline";

        if (u.ultimo_acesso) {
          const lastSeenTime = new Date(u.ultimo_acesso).getTime();
          const diffSeconds = Math.floor((now - lastSeenTime) / 1000);

          if (diffSeconds > 150) {
            effectiveStatus = "offline";
            const diffMinutes = Math.floor(diffSeconds / 60);
            if (diffMinutes < 60) {
              vistoTexto = `Visto há ${diffMinutes} min`;
            } else {
              const diffHours = Math.floor(diffMinutes / 60);
              vistoTexto = diffHours < 24 ? `Visto há ${diffHours}h` : "Offline";
            }
          } else {
            vistoTexto =
              effectiveStatus === "online"
                ? "Online agora"
                : effectiveStatus === "ausente"
                ? "Ausente"
                : "Em atendimento";
          }
        }

        const moduloLimpo = normalizeModuleLabel(u.modulo_ativo || u.perfil || "Geral");
        const uIdLow = String(u.id || "").toLowerCase().trim();
        const uLoginLow = String(u.login || "").toLowerCase().trim();

        return {
          ...u,
          modulo_ativo: moduloLimpo,
          status_online: effectiveStatus,
          vistoTexto,
          isSelf: myKeys.some((k) => k && (k === uIdLow || k === uLoginLow)),
        };
      });

      const rank = { online: 1, ocupado: 2, ausente: 3, offline: 4 };
      return processed.sort((a, b) => {
        const rankA = rank[a.status_online] || 5;
        const rankB = rank[b.status_online] || 5;
        if (rankA !== rankB) return rankA - rankB;
        return (a.nome || "").localeCompare(b.nome || "", "pt-BR");
      });
    } catch (e) {
      console.warn("Erro ao listar funcionários:", e);
      return [];
    }
  },

  async list(
    canal = "farmacia_recepcao",
    limit = 120,
    currentUserId = null,
    currentUserLogin = null,
    partnerIds = []
  ) {
    try {
      await ensureChatTable();
      const { ip, dbName, user, password } = getPgConfig();
      const safeCanal = esc(canal || "farmacia_recepcao");

      if (safeCanal.startsWith("dm_")) {
        const myIds = [currentUserId, currentUserLogin]
          .filter(Boolean)
          .map((x) => `'${esc(String(x).toLowerCase().trim())}'`);
        if (myIds.length === 0) return [];

        const otherIds = (Array.isArray(partnerIds) ? partnerIds : [])
          .filter(Boolean)
          .map((x) => `'${esc(String(x).toLowerCase().trim())}'`);

        let whereClause = `"canal" = '${safeCanal}' AND (
          LOWER(COALESCE("remetente_id", '')) IN (${myIds.join(", ")})
          OR LOWER(COALESCE("destinatario_id", '')) IN (${myIds.join(", ")})
        )`;

        // Garante que mensagens enviadas usando id OU login entre os mesmos 2 usuários apareçam juntas
        if (otherIds.length > 0) {
          whereClause = `("canal" LIKE 'dm_%' AND (
            (LOWER(COALESCE("remetente_id", '')) IN (${myIds.join(", ")}) AND LOWER(COALESCE("destinatario_id", '')) IN (${otherIds.join(", ")}))
            OR
            (LOWER(COALESCE("remetente_id", '')) IN (${otherIds.join(", ")}) AND LOWER(COALESCE("destinatario_id", '')) IN (${myIds.join(", ")}))
          ))`;
        }

        const query = `
          SELECT * FROM "ChatMessage"
          WHERE "deleted_at" IS NULL AND ${whereClause}
          ORDER BY "created_at" DESC
          LIMIT ${limit};
        `;
        const rows = await invoke("query_postgres", { ip, dbName, user, password, query });
        return (rows || []).reverse();
      }

      const query = `
        SELECT * FROM "ChatMessage"
        WHERE "canal" = '${safeCanal}' AND "deleted_at" IS NULL
        ORDER BY "created_at" DESC
        LIMIT ${limit};
      `;
      const rows = await invoke("query_postgres", { ip, dbName, user, password, query });
      return (rows || []).reverse();
    } catch (e) {
      console.warn("Erro ao buscar mensagens do chat:", e);
      return [];
    }
  },

  async send({
    canal = "farmacia_recepcao",
    mensagem,
    remetente_id = null,
    remetente_modulo = "Geral",
    remetente_usuario = "Usuário",
    remetente_cargo = "",
    destinatario_id = null,
    destinatario_nome = null,
    destinatario_modulo = null,
  }) {
    if (!mensagem || !mensagem.trim()) return null;
    await ensureChatTable();
    const { ip, dbName, user, password } = getPgConfig();

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const safeCanal = esc(canal || "farmacia_recepcao");
    const safeMsg = esc(mensagem.trim());
    const safeRemId = remetente_id ? `'${esc(remetente_id)}'` : "NULL";
    const safeMod = esc(normalizeModuleLabel(remetente_modulo || "Geral"));
    const safeUser = esc(remetente_usuario || "Usuário");
    const safeCargo = esc(remetente_cargo || "");
    const safeDestId = destinatario_id ? `'${esc(destinatario_id)}'` : "NULL";
    const safeDestNome = destinatario_nome ? `'${esc(destinatario_nome)}'` : "NULL";
    const safeDestMod = destinatario_modulo
      ? `'${esc(normalizeModuleLabel(destinatario_modulo))}'`
      : "NULL";

    const query = `
      INSERT INTO "ChatMessage" (
        "id", "canal", "remetente_id", "remetente_modulo", "remetente_usuario", "remetente_cargo",
        "destinatario_id", "destinatario_nome", "destinatario_modulo", "mensagem", "lida", "created_at"
      ) VALUES (
        '${id}', '${safeCanal}', ${safeRemId}, '${safeMod}', '${safeUser}', '${safeCargo}',
        ${safeDestId}, ${safeDestNome}, ${safeDestMod}, '${safeMsg}', false, '${now}'
      );
      NOTIFY app_update;
      NOTIFY table_change;
    `;

    await invoke("execute_postgres", { ip, dbName, user, password, query });
    return {
      id,
      canal: safeCanal,
      remetente_id,
      remetente_modulo: safeMod,
      remetente_usuario: safeUser,
      remetente_cargo: safeCargo,
      destinatario_id,
      destinatario_nome,
      destinatario_modulo,
      mensagem: mensagem.trim(),
      lida: false,
      created_at: now,
    };
  },

  async countUnreadByChannels(currentUserId = null, currentUserLogin = null) {
    try {
      await ensureChatTable();
      const { ip, dbName, user, password } = getPgConfig();

      const ids = [currentUserId, currentUserLogin]
        .filter(Boolean)
        .map((x) => `'${esc(String(x).toLowerCase().trim())}'`);
      const filter =
        ids.length > 0
          ? `AND ("remetente_id" IS NULL OR LOWER(COALESCE("remetente_id", '')) NOT IN (${ids.join(", ")}))`
          : "";

      const query = `
        SELECT "canal", COUNT(*) as count
        FROM "ChatMessage"
        WHERE "canal" NOT LIKE 'dm_%'
          ${filter}
          AND "lida" = false
          AND "deleted_at" IS NULL
        GROUP BY "canal";
      `;
      const rows = await invoke("query_postgres", { ip, dbName, user, password, query });
      const byChannel = {};
      let total = 0;
      for (const r of rows || []) {
        const c = parseInt(r.count, 10) || 0;
        if (r.canal) {
          byChannel[r.canal] = c;
          total += c;
        }
      }
      return { total, byChannel };
    } catch (e) {
      console.warn("Erro ao contar mensagens por canal:", e);
      return { total: 0, byChannel: {} };
    }
  },

  async countUnreadDmsBySender(currentUserId, currentUserLogin = null) {
    if (!currentUserId && !currentUserLogin) return { total: 0, bySender: {} };
    try {
      await ensureChatTable();
      const { ip, dbName, user, password } = getPgConfig();
      const ids = [currentUserId, currentUserLogin]
        .filter(Boolean)
        .map((x) => `'${esc(String(x).toLowerCase().trim())}'`);

      const query = `
        SELECT "remetente_id", COUNT(*) as count
        FROM "ChatMessage"
        WHERE "canal" LIKE 'dm_%'
          AND LOWER(COALESCE("destinatario_id", '')) IN (${ids.join(", ")})
          AND LOWER(COALESCE("remetente_id", '')) NOT IN (${ids.join(", ")})
          AND "lida" = false
          AND "deleted_at" IS NULL
        GROUP BY "remetente_id";
      `;
      const rows = await invoke("query_postgres", { ip, dbName, user, password, query });
      const bySender = {};
      let total = 0;
      for (const r of rows || []) {
        const c = parseInt(r.count, 10) || 0;
        if (r.remetente_id) {
          bySender[r.remetente_id] = c;
          bySender[String(r.remetente_id).toLowerCase()] = c;
        }
        total += c;
      }
      return { total, bySender };
    } catch {
      return { total: 0, bySender: {} };
    }
  },

  async listUserConversations(currentUserId, currentUserLogin = null) {
    if (!currentUserId && !currentUserLogin) return [];
    try {
      await ensureChatTable();
      const { ip, dbName, user, password } = getPgConfig();
      const myIds = [currentUserId, currentUserLogin]
        .filter(Boolean)
        .map((x) => String(x).toLowerCase().trim());
      const idsClause = myIds.map((x) => `'${esc(x)}'`).join(", ");

      const query = `
        SELECT * FROM "ChatMessage"
        WHERE "canal" LIKE 'dm_%'
          AND "deleted_at" IS NULL
          AND (
            LOWER(COALESCE("remetente_id", '')) IN (${idsClause})
            OR LOWER(COALESCE("destinatario_id", '')) IN (${idsClause})
          )
        ORDER BY "created_at" DESC;
      `;
      const rows = await invoke("query_postgres", { ip, dbName, user, password, query });
      if (!rows || rows.length === 0) return [];

      const conversationsMap = new Map();

      for (const msg of rows) {
        const remLower = String(msg.remetente_id || "").toLowerCase().trim();
        const isFromMe = myIds.includes(remLower);
        const partnerKey = isFromMe
          ? String(msg.destinatario_id || "").toLowerCase().trim()
          : remLower;

        if (!partnerKey) continue;

        if (!conversationsMap.has(partnerKey)) {
          conversationsMap.set(partnerKey, {
            partnerId: partnerKey,
            partnerNome: isFromMe
              ? msg.destinatario_nome || "Colaborador"
              : msg.remetente_usuario || "Colaborador",
            partnerModulo: normalizeModuleLabel(
              isFromMe
                ? msg.destinatario_modulo || "Geral"
                : msg.remetente_modulo || "Geral"
            ),
            partnerCargo: isFromMe ? "" : msg.remetente_cargo || "",
            lastMessage: msg.mensagem,
            lastMessageTime: msg.created_at,
            lastMessageFromMe: isFromMe,
            unreadCount: !msg.lida && !isFromMe ? 1 : 0,
          });
        } else {
          const conv = conversationsMap.get(partnerKey);
          if (!msg.lida && !isFromMe) {
            conv.unreadCount += 1;
          }
        }
      }

      return Array.from(conversationsMap.values());
    } catch (e) {
      console.warn("Erro ao buscar conversas do usuário:", e);
      return [];
    }
  },

  async markAllAsRead(
    canal = "farmacia_recepcao",
    currentUserId = null,
    currentUserLogin = null,
    partnerIds = []
  ) {
    try {
      await ensureChatTable();
      const { ip, dbName, user, password } = getPgConfig();
      const safeCanal = esc(canal || "farmacia_recepcao");
      const myIds = [currentUserId, currentUserLogin]
        .filter(Boolean)
        .map((x) => `'${esc(String(x).toLowerCase().trim())}'`);

      let whereClause = `"canal" = '${safeCanal}'`;
      if (safeCanal.startsWith("dm_") && myIds.length > 0 && partnerIds.length > 0) {
        const otherIds = partnerIds
          .filter(Boolean)
          .map((x) => `'${esc(String(x).toLowerCase().trim())}'`);
        whereClause = `"canal" LIKE 'dm_%' AND LOWER(COALESCE("remetente_id", '')) IN (${otherIds.join(", ")}) AND LOWER(COALESCE("destinatario_id", '')) IN (${myIds.join(", ")})`;
      } else if (myIds.length > 0) {
        whereClause += ` AND ("remetente_id" IS NULL OR LOWER(COALESCE("remetente_id", '')) NOT IN (${myIds.join(", ")}))`;
      }

      const query = `
        UPDATE "ChatMessage"
        SET "lida" = true
        WHERE ${whereClause}
          AND "lida" = false
          AND "deleted_at" IS NULL;
        NOTIFY app_update;
        NOTIFY table_change;
      `;
      await invoke("execute_postgres", { ip, dbName, user, password, query });
    } catch (e) {
      console.warn("Aviso ao marcar mensagens como lidas:", e);
    }
  },

  async deleteMessage(messageId) {
    try {
      await ensureChatTable();
      const { ip, dbName, user, password } = getPgConfig();
      const safeId = esc(messageId);
      const now = new Date().toISOString();
      const query = `
        UPDATE "ChatMessage"
        SET "deleted_at" = '${now}'
        WHERE "id" = '${safeId}';
        NOTIFY app_update;
        NOTIFY table_change;
      `;
      await invoke("execute_postgres", { ip, dbName, user, password, query });
      return true;
    } catch (e) {
      console.warn("Erro ao excluir mensagem:", e);
      throw e;
    }
  },
};
