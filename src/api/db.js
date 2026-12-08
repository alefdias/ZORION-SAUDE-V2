import { invoke } from "@tauri-apps/api/core";
import { getPgConfig, isConfigured, setSessionToken } from "@/api/dbConfig";
import { ehErroDeSchema } from "@/utils/dbErros";

// Escapa um valor para uso seguro em literal SQL (evita injeção em campos de texto).
function sqlLit(value) {
    if (value === null || value === undefined) return "NULL";
    return `'${String(value).replace(/'/g, "''")}'`;
}

// Remove credenciais antes de gravar qualquer coisa na Auditoria.
function semCamposSensiveis(detalhes) {
    const camposSensiveis = new Set(["senha", "password", "novaSenha", "confirmarSenha"]);
    if (Array.isArray(detalhes)) return detalhes.map(semCamposSensiveis);
    if (detalhes && typeof detalhes === "object") {
        return Object.fromEntries(
            Object.entries(detalhes)
                .filter(([chave]) => !camposSensiveis.has(chave))
                .map(([chave, valor]) => [chave, semCamposSensiveis(valor)])
        );
    }
    return detalhes;
}

function serializarDetalhes(detalhes) {
    if (detalhes === null || detalhes === undefined) return "";
    if (typeof detalhes !== "object") return String(detalhes);
    try {
        return JSON.stringify(semCamposSensiveis(detalhes));
    } catch {
        return "Objeto modificado";
    }
}

// Helper to get Postgres credentials
function pgUser() {
    return localStorage.getItem("pg_user") || "postgres";
}

// Colunas de usuário que podem ser enviadas ao renderer. A senha nunca sai do banco.
const USUARIO_COLUNAS_SEGURAS = [
    "id",
    "nome",
    "login",
    "perfil",
    "cargo",
    "matricula",
    "matricula_empresa",
    "coren",
    "crf",
    "crefito",
    "cress",
    "crm",
    "modulos",
    "permissoes",
    "primeiro_acesso",
    "status_funcionario",
    "created_at",
].map((coluna) => `"${coluna}"`).join(", ");

const BOOTSTRAP_ADMIN_LOGIN = "admin";
const BOOTSTRAP_ADMIN_STORAGE_KEY = "zorion_bootstrap_admin_password";

function gerarSenhaProvisoria() {
    // 12 caracteres sem ambiguidade visual (sem 0/O, 1/l/I).
    const alfabeto = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    const bytes = new Uint32Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => alfabeto[b % alfabeto.length]).join("");
}

/**
 * Valida credenciais no banco e devolve o usuário SEM a coluna senha.
 * A comparação acontece no Rust (Argon2id), com bloqueio após 5 falhas.
 */
export async function autenticarUsuario(login, senha) {
    const termo = String(login || "").trim();
    const senhaInformada = String(senha || "");
    if (!termo || !senhaInformada) return null;

    const resposta = await invoke("autenticar_usuario", {
        login: termo,
        senha: senhaInformada,
    });

    if (!resposta || !resposta.usuario) return null;

    if (resposta.token) setSessionToken(resposta.token);
    return resposta.usuario;
}

/**
 * Cria o administrador inicial apenas quando a tabela Usuario está vazia.
 * A senha é aleatória por instalação (nunca uma senha padrão conhecida) e fica disponível
 * em localStorage somente até a troca de senha no primeiro acesso.
 */
export async function ensureBootstrapAdmin() {
    const existentes = await invoke("query_postgres_params", {
        query: `SELECT "id" FROM "Usuario" WHERE "login" = $1 LIMIT 1`,
        params: [BOOTSTRAP_ADMIN_LOGIN],
    });
    if (Array.isArray(existentes) && existentes.length > 0) return null;

    const senhaProvisoria = gerarSenhaProvisoria();
    const hash = await invoke("hash_password", { senha: senhaProvisoria });
    const agora = new Date().toISOString();

    await invoke("execute_postgres_params", {
        query: `INSERT INTO "Usuario" ("id", "nome", "login", "senha", "perfil", "cargo", "primeiro_acesso", "created_at")
      VALUES ($1, 'Administrador', $2, $3, 'admin', 'administrador', true, $4)`,
        params: [crypto.randomUUID(), BOOTSTRAP_ADMIN_LOGIN, hash, agora],
    });

    try {
        localStorage.setItem(BOOTSTRAP_ADMIN_STORAGE_KEY, senhaProvisoria);
    } catch {
        /* localStorage indisponível */
    }
    return senhaProvisoria;
}

async function logAuditoria(entityName, acao, entidadeId, detalhes) {
    try {
        const user = JSON.parse(localStorage.getItem("pharma_user") || "null");
        const userName = user ? (user.nome || user.login || "Sistema") : "Sistema";
        const auditId = crypto.randomUUID();
        const now = new Date().toISOString();
        const safeDetalhes = serializarDetalhes(detalhes);

        await invoke("execute_postgres_params", {
            query: `INSERT INTO "Auditoria" ("id", "acao", "entidade", "entidade_id", "detalhes", "usuario", "data_hora", "created_at")
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            params: [
                auditId,
                acao,
                entityName,
                entidadeId,
                safeDetalhes,
                userName,
                now,
                now,
            ],
        });
    } catch (e) {
        console.warn("[db.js] Falha ao registrar auditoria silenciosamente:", e);
    }
}

const ensureTableQuery = {
    Medicamento: `
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "estoque_satelite" INTEGER DEFAULT 0;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "origem" TEXT;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "grupo_terapeutico" TEXT;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "forma_farmaceutica" TEXT;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "via_administracao" TEXT;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "portaria_344" BOOLEAN DEFAULT false;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "antimicrobiano" BOOLEAN DEFAULT false;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "alto_risco_mav" BOOLEAN DEFAULT false;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "ccih" BOOLEAN DEFAULT false;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "apresentacao" TEXT;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "concentracao" TEXT;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "padronizado" BOOLEAN DEFAULT false;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "is_mav" BOOLEAN DEFAULT false;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "codigo_base" TEXT;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "nome_comercial" TEXT;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "principio_ativo" TEXT;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "categoria" TEXT;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "unidade_medida" TEXT;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "localizacao" TEXT;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "observacoes" TEXT;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "is_adiantamento" BOOLEAN DEFAULT false;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "nota_fiscal" TEXT;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "valor_compra" REAL;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "fornecedor_nome" TEXT;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "volume_frasco_ml" NUMERIC;
    ALTER TABLE "Medicamento" ADD COLUMN IF NOT EXISTS "is_liquido" BOOLEAN DEFAULT false;
    UPDATE "Medicamento" SET "grupo_terapeutico" = 'IMUNOSSUPRESSOR (PORTARIA 344)' WHERE UPPER("nome") ~* '(TALIDOMIDA|LENALIDOMIDA|CICLOSPORINA|TACROLIMO|SIROLIMO|EVEROLIMO|AZATIOPRINA|MICOFENOLATO|LEFLUNOMIDA|METOTREXATO)';
    UPDATE "Medicamento" SET "grupo_terapeutico" = 'PSICOTRÓPICO / CONTROLADO (PORTARIA 344)' WHERE UPPER("nome") ~* '(MORFINA|TRAMADOL|METADONA|FENTANILA|ALPRAZOLAM|BROMAZEPAM|CLONAZEPAM|DIAZEPAM|LORAZEPAM|MIDAZOLAM|ZOLPIDEM|FENOBARBITAL|METILFENIDATO|RISPERIDONA|HALOPERIDOL|QUETIAPINA|OLANZAPINA|AMITRIPTILINA|FLUOXETINA|SERTRALINA|ESCITALOPRAM|PAROXETINA|VENLAFAXINA|DULOXETINA|CARBAMAZEPINA|VALPROATO|LAMOTRIGINA|TOPIRAMATO|GABAPENTINA|PREGABALINA)';
    UPDATE "Medicamento" SET "grupo_terapeutico" = 'ANTIBIÓTICO / ANTIMICROBIANO' WHERE UPPER("nome") ~* '(AMOXICILINA|AMPICILINA|AZITROMICINA|CLARITROMICINA|CEFALEXINA|CEFTRIAXONA|CEFAZOLINA|CIPROFLOXACINO|LEVOFLOXACINO|METRONIDAZOL|VANCOMICINA|MEROPENEM|PIPERACILINA|GENTAMICINA|AMIKACINA|CLINDAMICINA|SULFAMETOXAZOL)' AND ("grupo_terapeutico" IS NULL OR "grupo_terapeutico" = '');
    UPDATE "Medicamento" SET "grupo_terapeutico" = 'CLÍNICOS - MUCOLÍTICO E EXPECTORANTE' WHERE UPPER("nome") ~* '(ACETILCISTEINA|ACETILCISTEÍNA|AMBROXOL|ACEBROFILINA|CARBOCISTEINA|BROMEXINA)';
    UPDATE "Medicamento" SET "apresentacao" = 'AMPOLA 10 ML' WHERE UPPER("apresentacao") IN ('AMPOLA 10ML', 'AMPOLA 10 ML');
    UPDATE "Medicamento" SET "apresentacao" = 'AMPOLA 1 ML' WHERE UPPER("apresentacao") IN ('AMPOLA 1ML', 'AMPOLA 1 ML');
    UPDATE "Medicamento" SET "apresentacao" = 'AMPOLA 2 ML' WHERE UPPER("apresentacao") IN ('AMPOLA 2ML', 'AMPOLA 2 ML');
    UPDATE "Medicamento" SET "apresentacao" = 'AMPOLA 5 ML' WHERE UPPER("apresentacao") IN ('AMPOLA 5ML', 'AMPOLA 5 ML');
    UPDATE "Medicamento" SET "apresentacao" = 'AMPOLA 20 ML' WHERE UPPER("apresentacao") IN ('AMPOLA 20ML', 'AMPOLA 20 ML');
    UPDATE "Medicamento" SET "apresentacao" = 'AMPOLA 0,25 ML' WHERE UPPER("apresentacao") IN ('AMPOLA 0.25 ML', 'AMPOLA 0,25ML', 'AMPOLA 0.25ML', 'AMPOLA 0,25 ML');
    UPDATE "Medicamento" SET "apresentacao" = 'AMPOLA 2,5 ML' WHERE UPPER("apresentacao") IN ('AMPOLA 2.5 ML', 'AMPOLA 2,5ML', 'AMPOLA 2.5ML', 'AMPOLA 2,5 ML');
    UPDATE "Medicamento" SET "apresentacao" = 'FRASCO 100 ML' WHERE UPPER("apresentacao") IN ('FRASCO 100ML', 'FRASCO 100 ML');
    UPDATE "Medicamento" SET "apresentacao" = 'FRASCO 5 ML' WHERE UPPER("apresentacao") IN ('FRASCO 5ML', 'FRASCO 5 ML');
    UPDATE "Medicamento" SET "apresentacao" = 'FRASCO 10 ML' WHERE UPPER("apresentacao") IN ('FRASCO 10ML', 'FRASCO 10 ML');
    UPDATE "Medicamento" SET "concentracao" = TRIM("unidade_medida") WHERE ("concentracao" IS NULL OR TRIM("concentracao") = '') AND "unidade_medida" IS NOT NULL AND LOWER(TRIM("unidade_medida")) NOT IN ('', '-', 'un', 'unidade', 'unid');
    UPDATE "Medicamento" SET "grupo_terapeutico" = TRIM("categoria") WHERE ("grupo_terapeutico" IS NULL OR TRIM("grupo_terapeutico") = '') AND "categoria" IS NOT NULL AND TRIM("categoria") != '';
    UPDATE "Medicamento" SET "is_mav" = true WHERE "alto_risco_mav" = true AND ("is_mav" IS NULL OR "is_mav" = false);
    UPDATE "Medicamento" SET "alto_risco_mav" = true WHERE "is_mav" = true AND ("alto_risco_mav" IS NULL OR "alto_risco_mav" = false);
    UPDATE "Medicamento" SET "apresentacao" = 'COMPRIMIDO' WHERE "apresentacao" IS NULL OR TRIM("apresentacao") = '';
    WITH base AS (
      SELECT COALESCE(MAX(CASE WHEN "codigo" ~ '^(MED-)?[0-9]+$' THEN CAST(REGEXP_REPLACE("codigo", '^MED-', '') AS INTEGER) ELSE 0 END), 0) AS max_num
      FROM "Medicamento"
    ),
    sem_cod AS (
      SELECT "id", ROW_NUMBER() OVER (ORDER BY "nome", "id") AS rn
      FROM "Medicamento"
      WHERE "codigo" IS NULL OR TRIM("codigo") = ''
    )
    UPDATE "Medicamento" m
    SET "codigo" = LPAD((GREATEST((SELECT max_num FROM base), 5000) + sc.rn)::TEXT, 4, '0')
    FROM sem_cod sc
    WHERE m."id" = sc."id";
    UPDATE "Medicamento" SET "codigo_base" = LPAD(
        CASE WHEN "codigo" ~ '^MED-[0-9]+$' THEN SUBSTRING("codigo" FROM 5) ELSE "codigo" END, 4, '0')
      WHERE ("codigo_base" IS NULL OR TRIM("codigo_base") = '')
        AND ("codigo" ~ '^MED-[0-9]+$' OR "codigo" ~ '^[0-9]+$');
    WITH base AS (
      SELECT COALESCE(MAX(CASE WHEN "codigo_base" ~ '^[0-9]+$' THEN "codigo_base"::INTEGER ELSE 0 END), 0) AS max_num
      FROM "Medicamento"
    ),
    sem_base AS (
      SELECT "id", ROW_NUMBER() OVER (ORDER BY "nome", "id") AS rn
      FROM "Medicamento"
      WHERE "codigo_base" IS NULL OR TRIM("codigo_base") = ''
    )
    UPDATE "Medicamento" m
    SET "codigo_base" = LPAD(((SELECT max_num FROM base) + sb.rn)::TEXT, 4, '0')
    FROM sem_base sb
    WHERE m."id" = sb."id";
    CREATE UNIQUE INDEX IF NOT EXISTS "ux_medicamento_codigo_base"
      ON "Medicamento" ("codigo_base")
      WHERE "codigo_base" IS NOT NULL AND TRIM("codigo_base") <> '';
  `,
    MedicamentoEtiqueta: `
    CREATE TABLE IF NOT EXISTS "MedicamentoEtiqueta" (
        "id" TEXT PRIMARY KEY,
        "medicamento_id" TEXT,
        "medicamento_nome" TEXT,
        "concentracao" TEXT,
        "codigo_base" TEXT,
        "sequencial" INTEGER,
        "codigo" TEXT,
        "lote_id" TEXT,
        "numero_lote" TEXT,
        "data_validade" TEXT,
        "controlado" BOOLEAN DEFAULT false,
        "mav" BOOLEAN DEFAULT false,
        "status" TEXT DEFAULT 'gerada',
        "impressa_em" TEXT,
        "created_at" TEXT,
        "deleted_at" TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS "ux_medicamento_etiqueta_codigo" ON "MedicamentoEtiqueta" ("codigo");
    CREATE INDEX IF NOT EXISTS "ix_medicamento_etiqueta_med" ON "MedicamentoEtiqueta" ("medicamento_id");
    CREATE INDEX IF NOT EXISTS "ix_medicamento_etiqueta_created" ON "MedicamentoEtiqueta" ("created_at");
    ALTER TABLE "MedicamentoEtiqueta" ADD COLUMN IF NOT EXISTS "situacao" TEXT DEFAULT 'disponivel';
    ALTER TABLE "MedicamentoEtiqueta" ADD COLUMN IF NOT EXISTS "usuario_id" TEXT;
    ALTER TABLE "MedicamentoEtiqueta" ADD COLUMN IF NOT EXISTS "usuario_nome" TEXT;
    ALTER TABLE "MedicamentoEtiqueta" ADD COLUMN IF NOT EXISTS "paciente_id" TEXT;
    ALTER TABLE "MedicamentoEtiqueta" ADD COLUMN IF NOT EXISTS "paciente_nome" TEXT;
    ALTER TABLE "MedicamentoEtiqueta" ADD COLUMN IF NOT EXISTS "separacao_id" TEXT;
    ALTER TABLE "MedicamentoEtiqueta" ADD COLUMN IF NOT EXISTS "horario" TEXT;
    ALTER TABLE "MedicamentoEtiqueta" ADD COLUMN IF NOT EXISTS "utilizada_em" TEXT;
    ALTER TABLE "MedicamentoEtiqueta" ADD COLUMN IF NOT EXISTS "retirada_em" TEXT;
    ALTER TABLE "MedicamentoEtiqueta" ADD COLUMN IF NOT EXISTS "cancelada_em" TEXT;
    ALTER TABLE "MedicamentoEtiqueta" ADD COLUMN IF NOT EXISTS "impresso_por_id" TEXT;
    ALTER TABLE "MedicamentoEtiqueta" ADD COLUMN IF NOT EXISTS "impresso_por_nome" TEXT;
    UPDATE "MedicamentoEtiqueta" SET "situacao" = 'disponivel' WHERE "situacao" IS NULL OR TRIM("situacao") = '';
  `,
    EtiquetaImpressao: `
    CREATE TABLE IF NOT EXISTS "EtiquetaImpressao" (
        "id" TEXT PRIMARY KEY,
        "medicamento_id" TEXT,
        "medicamento_nome" TEXT,
        "codigo_base" TEXT,
        "primeiro_codigo" TEXT,
        "ultimo_codigo" TEXT,
        "quantidade" INTEGER DEFAULT 0,
        "etiqueta_ids" TEXT,
        "numero_lote" TEXT,
        "data_validade" TEXT,
        "canal" TEXT,
        "destino" TEXT,
        "usuario_id" TEXT,
        "usuario_nome" TEXT,
        "data_hora" TEXT,
        "created_at" TEXT,
        "deleted_at" TEXT
    );
    CREATE INDEX IF NOT EXISTS "ix_etiqueta_impressao_data" ON "EtiquetaImpressao" ("data_hora");
    CREATE INDEX IF NOT EXISTS "ix_etiqueta_impressao_usuario" ON "EtiquetaImpressao" ("usuario_id");
    CREATE INDEX IF NOT EXISTS "ix_etiqueta_impressao_med" ON "EtiquetaImpressao" ("medicamento_id");
  `,
    SeparacaoPaciente: `
    CREATE TABLE IF NOT EXISTS "SeparacaoPaciente" (
        "id" TEXT PRIMARY KEY,
        "paciente_id" TEXT,
        "paciente_nome" TEXT,
        "prontuario" TEXT,
        "ala_nome" TEXT,
        "leito" TEXT,
        "data_separacao" TEXT,
        "status" TEXT DEFAULT 'Aguardando',
        "snapshot_prescricao" TEXT,
        "prescricao_hash" TEXT,
        "alterada" BOOLEAN DEFAULT false,
        "pendencias_inclusao" INTEGER DEFAULT 0,
        "pendencias_retirada" INTEGER DEFAULT 0,
        "total_previsto" INTEGER DEFAULT 0,
        "total_separado" INTEGER DEFAULT 0,
        "usuario_id" TEXT,
        "usuario_nome" TEXT,
        "conferido_por" TEXT,
        "conferido_em" TEXT,
        "concluida_em" TEXT,
        "created_at" TEXT,
        "updated_at" TEXT,
        "deleted_at" TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS "ux_separacao_pac_data" ON "SeparacaoPaciente" ("paciente_id", "data_separacao") WHERE "deleted_at" IS NULL;
  `,
    SeparacaoUnidade: `
    CREATE TABLE IF NOT EXISTS "SeparacaoUnidade" (
        "id" TEXT PRIMARY KEY,
        "separacao_id" TEXT,
        "paciente_id" TEXT,
        "paciente_nome" TEXT,
        "prescricao_id" TEXT,
        "medicamento_id" TEXT,
        "medicamento_nome" TEXT,
        "codigo_base" TEXT,
        "etiqueta_id" TEXT,
        "etiqueta_codigo" TEXT,
        "horario" TEXT,
        "tipo" TEXT DEFAULT 'separacao',
        "situacao" TEXT DEFAULT 'separada',
        "numero_lote" TEXT,
        "data_validade" TEXT,
        "usuario_id" TEXT,
        "usuario_nome" TEXT,
        "created_at" TEXT,
        "updated_at" TEXT,
        "deleted_at" TEXT
    );
    CREATE INDEX IF NOT EXISTS "ix_separacao_unidade_sep" ON "SeparacaoUnidade" ("separacao_id");
    CREATE INDEX IF NOT EXISTS "ix_separacao_unidade_cod" ON "SeparacaoUnidade" ("etiqueta_codigo");
  `,
    SeparacaoMovimentacao: `
    CREATE TABLE IF NOT EXISTS "SeparacaoMovimentacao" (
        "id" TEXT PRIMARY KEY,
        "paciente_id" TEXT,
        "paciente_nome" TEXT,
        "medicamento_id" TEXT,
        "medicamento_nome" TEXT,
        "codigo_base" TEXT,
        "etiqueta_codigo" TEXT,
        "tipo" TEXT,
        "horario_administracao" TEXT,
        "data_operacao" TEXT,
        "hora_operacao" TEXT,
        "usuario_id" TEXT,
        "usuario_nome" TEXT,
        "prescricao_id" TEXT,
        "separacao_id" TEXT,
        "numero_lote" TEXT,
        "data_validade" TEXT,
        "situacao" TEXT,
        "detalhes" TEXT,
        "created_at" TEXT,
        "deleted_at" TEXT
    );
    CREATE INDEX IF NOT EXISTS "ix_separacao_mov_data" ON "SeparacaoMovimentacao" ("data_operacao");
    CREATE INDEX IF NOT EXISTS "ix_separacao_mov_cod" ON "SeparacaoMovimentacao" ("etiqueta_codigo");
  `,
    SeparacaoImpressao: `
    CREATE TABLE IF NOT EXISTS "SeparacaoImpressao" (
        "id" TEXT PRIMARY KEY,
        "paciente_id" TEXT,
        "paciente_nome" TEXT,
        "prontuario" TEXT,
        "data_referencia" TEXT,
        "tipo" TEXT DEFAULT 'diaria',
        "eh_reimpressao" BOOLEAN DEFAULT false,
        "status" TEXT DEFAULT 'enviada',
        "erro" TEXT,
        "tentativas" INTEGER DEFAULT 1,
        "prescricao_hash" TEXT,
        "conteudo_resumo" TEXT,
        "usuario_id" TEXT,
        "usuario_nome" TEXT,
        "impressa_em" TEXT,
        "created_at" TEXT,
        "deleted_at" TEXT
    );
    CREATE INDEX IF NOT EXISTS "ix_separacao_imp_data" ON "SeparacaoImpressao" ("data_referencia", "paciente_id");
  `,
    Entrada: `
    CREATE TABLE IF NOT EXISTS "Entrada" (
        "id" TEXT PRIMARY KEY,
        "medicamento_id" TEXT,
        "medicamento_nome" TEXT,
        "lote_id" TEXT,
        "numero_lote" TEXT,
        "data_validade" TEXT,
        "quantidade" INTEGER,
        "fornecedor_id" TEXT,
        "fornecedor_nome" TEXT,
        "nota_fiscal" TEXT,
        "numero_nota_fiscal" TEXT,
        "tipo" TEXT,
        "data_entrada" TEXT,
        "created_at" TEXT,
        "deleted_at" TEXT
    );
    ALTER TABLE "Entrada" ADD COLUMN IF NOT EXISTS "numero_lote" TEXT;
    ALTER TABLE "Entrada" ADD COLUMN IF NOT EXISTS "data_validade" TEXT;
    ALTER TABLE "Entrada" ADD COLUMN IF NOT EXISTS "fornecedor_nome" TEXT;
    ALTER TABLE "Entrada" ADD COLUMN IF NOT EXISTS "numero_nota_fiscal" TEXT;
    ALTER TABLE "Entrada" ADD COLUMN IF NOT EXISTS "tipo" TEXT;
    ALTER TABLE "Entrada" ADD COLUMN IF NOT EXISTS "medicamento_nome" TEXT;
    ALTER TABLE "Entrada" ADD COLUMN IF NOT EXISTS "data_entrada" TEXT;
    ALTER TABLE "Entrada" ALTER COLUMN "lote_id" DROP NOT NULL;
    ALTER TABLE "Entrada" ALTER COLUMN "fornecedor_id" DROP NOT NULL;
    ALTER TABLE "Entrada" ALTER COLUMN "nota_fiscal" DROP NOT NULL;
    ALTER TABLE "Entrada" ADD COLUMN IF NOT EXISTS "volume_frasco_ml" NUMERIC;
    ALTER TABLE "Entrada" ADD COLUMN IF NOT EXISTS "responsavel" TEXT;
    ALTER TABLE "Entrada" ADD COLUMN IF NOT EXISTS "responsavel_crf" TEXT;
    ALTER TABLE "Entrada" ADD COLUMN IF NOT EXISTS "usuario_nome" TEXT;
    ALTER TABLE "Entrada" ADD COLUMN IF NOT EXISTS "usuario_id" TEXT;
  `,
    Saida: `
    CREATE TABLE IF NOT EXISTS "Saida" (
        "id" TEXT PRIMARY KEY,
        "medicamento_id" TEXT,
        "medicamento_nome" TEXT,
        "lote_id" TEXT,
        "numero_lote" TEXT,
        "quantidade" INTEGER,
        "destino" TEXT,
        "motivo" TEXT,
        "observacao" TEXT,
        "tipo" TEXT,
        "paciente_id" TEXT,
        "paciente_nome" TEXT,
        "ala_id" TEXT,
        "ala_nome" TEXT,
        "responsavel" TEXT,
        "responsavel_crf" TEXT,
        "usuario_nome" TEXT,
        "usuario_id" TEXT,
        "data_saida" TEXT,
        "created_at" TEXT,
        "deleted_at" TEXT
    );
    ALTER TABLE "Saida" ALTER COLUMN "lote_id" DROP NOT NULL;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "numero_lote" TEXT;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "observacao" TEXT;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "tipo" TEXT;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "paciente_id" TEXT;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "paciente_nome" TEXT;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "ala_id" TEXT;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "ala_nome" TEXT;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "responsavel" TEXT;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "responsavel_crf" TEXT;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "usuario_nome" TEXT;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "usuario_id" TEXT;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "prescricao_id" TEXT;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "dias_cobertura" INTEGER;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "data_inicio_cobertura" TEXT;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "data_fim_cobertura" TEXT;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "dose_diaria" NUMERIC;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "is_baixa_lote_paciente" BOOLEAN DEFAULT false;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "baixa_grupo_id" TEXT;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "origem" TEXT;
    ALTER TABLE "Saida" ADD COLUMN IF NOT EXISTS "created_at" TEXT;
  `,
    Lote: `
    CREATE TABLE IF NOT EXISTS "Lote" (
        "id" TEXT PRIMARY KEY,
        "medicamento_id" TEXT,
        "numero_lote" TEXT,
        "data_validade" TEXT,
        "quantidade_inicial" INTEGER,
        "quantidade_atual" INTEGER,
        "volume_frasco_ml" NUMERIC,
        "status" TEXT,
        "created_at" TEXT,
        "deleted_at" TEXT
    );
    ALTER TABLE "Lote" ADD COLUMN IF NOT EXISTS "volume_frasco_ml" NUMERIC;
    ALTER TABLE "Lote" ADD COLUMN IF NOT EXISTS "quantidade_inicial" INTEGER;
    ALTER TABLE "Lote" ADD COLUMN IF NOT EXISTS "quantidade_satelite" INTEGER DEFAULT 0;
  `,
    PedidoSatelite: `
    CREATE TABLE IF NOT EXISTS "PedidoSatelite" (
        "id" TEXT PRIMARY KEY,
        "codigo" TEXT,
        "ala_id" TEXT,
        "ala_nome" TEXT,
        "dias_calculados" INTEGER,
        "solicitante" TEXT,
        "data_solicitacao" TEXT,
        "status" TEXT,
        "data_separacao" TEXT,
        "data_entrega" TEXT,
        "data_recebimento" TEXT,
        "itens_json" TEXT,
        "observacao" TEXT,
        "created_at" TEXT,
        "deleted_at" TEXT
    );
    ALTER TABLE "PedidoSatelite" ADD COLUMN IF NOT EXISTS "data_separacao" TEXT;
    ALTER TABLE "PedidoSatelite" ADD COLUMN IF NOT EXISTS "data_entrega" TEXT;
    ALTER TABLE "PedidoSatelite" ADD COLUMN IF NOT EXISTS "data_recebimento" TEXT;
    ALTER TABLE "PedidoSatelite" ADD COLUMN IF NOT EXISTS "observacao" TEXT;
    ALTER TABLE "PedidoSatelite" ADD COLUMN IF NOT EXISTS "prioridade" TEXT DEFAULT 'Normal';
    ALTER TABLE "PedidoSatelite" ADD COLUMN IF NOT EXISTS "margem_seguranca" INTEGER DEFAULT 0;
    ALTER TABLE "PedidoSatelite" ADD COLUMN IF NOT EXISTS "descontar_estoque" INTEGER DEFAULT 0;
    ALTER TABLE "PedidoSatelite" ADD COLUMN IF NOT EXISTS "motivo_cancelamento" TEXT;
    ALTER TABLE "PedidoSatelite" ADD COLUMN IF NOT EXISTS "data_cancelamento" TEXT;
    ALTER TABLE "PedidoSatelite" ADD COLUMN IF NOT EXISTS "saida_gerada" INTEGER DEFAULT 0;
  `,
    TransferenciaPendente: `
    CREATE TABLE IF NOT EXISTS "TransferenciaPendente" (
        "id" TEXT PRIMARY KEY,
        "medicamento_id" TEXT,
        "medicamento_nome" TEXT,
        "lote_id" TEXT,
        "numero_lote" TEXT,
        "quantidade" INTEGER,
        "direcao" TEXT,
        "status" TEXT,
        "data_solicitacao" TEXT,
        "data_aceite" TEXT,
        "created_at" TEXT,
        "deleted_at" TEXT
    );
    ALTER TABLE "TransferenciaPendente" ADD COLUMN IF NOT EXISTS "created_at" TEXT;
    ALTER TABLE "TransferenciaPendente" ADD COLUMN IF NOT EXISTS "pedido_id" TEXT;
    ALTER TABLE "TransferenciaPendente" ADD COLUMN IF NOT EXISTS "pedido_codigo" TEXT;
    ALTER TABLE "TransferenciaPendente" ADD COLUMN IF NOT EXISTS "origem" TEXT;
    ALTER TABLE "TransferenciaPendente" ADD COLUMN IF NOT EXISTS "observacao" TEXT;
    ALTER TABLE "TransferenciaPendente" ADD COLUMN IF NOT EXISTS "qtd_etiquetada" INTEGER DEFAULT 0;
    ALTER TABLE "TransferenciaPendente" ADD COLUMN IF NOT EXISTS "etiquetado_por" TEXT;
    ALTER TABLE "TransferenciaPendente" ADD COLUMN IF NOT EXISTS "etiquetado_em" TEXT;
    ALTER TABLE "TransferenciaPendente" ADD COLUMN IF NOT EXISTS "data_validade" TEXT;
  `,
    Usuario: `
    CREATE TABLE IF NOT EXISTS "Usuario" (
        "id" TEXT PRIMARY KEY,
        "nome" TEXT,
        "login" TEXT UNIQUE,
        "senha" TEXT,
        "coren" TEXT,
        "crf" TEXT,
        "perfil" TEXT,
        "created_at" TEXT,
        "deleted_at" TEXT
    );
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "coren" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "crf" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "crefito" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "cress" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "crm" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "especialidade" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "cargo" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "modulos" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "permissoes" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "setor" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "turno" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "conselho_uf" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "conselho_valido" BOOLEAN DEFAULT false;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "primeiro_acesso" BOOLEAN DEFAULT true;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "matricula" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "matricula_empresa" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "equipe" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "tipo_vinculo" TEXT DEFAULT 'CLT';
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "data_admissao" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "data_desligamento" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "status_funcionario" TEXT DEFAULT 'Ativo';
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "carga_horaria" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "gestor_id" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "coordenador_id" TEXT;
    ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "observacoes_rh" TEXT;
  `,
    NotificacaoFarmacia: `
    CREATE TABLE IF NOT EXISTS "NotificacaoFarmacia" (
      "id" TEXT PRIMARY KEY,
      "tipo" TEXT NOT NULL,
      "prescricao_id" TEXT,
      "medicamento_id" TEXT,
      "pacienteId" TEXT,
      "pacienteNome" TEXT,
      "prontuario" TEXT,
      "alaNome" TEXT,
      "leito" TEXT,
      "medicamentoNome" TEXT,
      "esquemaPosologico" TEXT,
      "motivo" TEXT,
      "medicoNome" TEXT,
      "crm" TEXT,
      "status" TEXT DEFAULT 'Pendente',
      "prioridade" TEXT DEFAULT 'Normal',
      "created_at" TEXT,
      "deleted_at" TEXT
    );
    ALTER TABLE "NotificacaoFarmacia" ADD COLUMN IF NOT EXISTS "prescricao_id" TEXT;
    ALTER TABLE "NotificacaoFarmacia" ADD COLUMN IF NOT EXISTS "medicamento_id" TEXT;
  `,
    Paciente: `
    CREATE TABLE IF NOT EXISTS "Paciente" (
        "id" TEXT PRIMARY KEY,
        "nome" TEXT NOT NULL,
        "prontuario" TEXT,
        "idade" INTEGER,
        "alaId" TEXT,
        "alaNome" TEXT,
        "leito" TEXT,
        "status" TEXT DEFAULT 'Ativo',
        "observacoes" TEXT,
        "created_at" TEXT,
        "deleted_at" TEXT
    );
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "idade" INTEGER;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "alaId" TEXT;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "alaNome" TEXT;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "leito" TEXT;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "status" TEXT DEFAULT 'Ativo';
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "observacoes" TEXT;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "foto" TEXT;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "ciclo_coberto_ate" TEXT;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "ultimo_ciclo_dias" INTEGER;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "data_ultimo_ciclo" TEXT;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "data_ultimo_ajuste_ciclo" TEXT;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "created_at" TEXT;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "deleted_at" TEXT;
  `,
    PrescricaoPaciente: `
    CREATE TABLE IF NOT EXISTS "PrescricaoPaciente" (
        "id" TEXT PRIMARY KEY,
        "pacienteId" TEXT,
        "pacienteNome" TEXT,
        "prontuario" TEXT,
        "alaNome" TEXT,
        "leito" TEXT,
        "medicamentoId" TEXT,
        "medicamentoNome" TEXT,
        "medicamentoCodigo" TEXT,
        "apresentacao" TEXT,
        "concentracao" TEXT,
        "dose08" TEXT,
        "dose14" TEXT,
        "dose22" TEXT,
        "dose06" TEXT,
        "isMetade08" BOOLEAN DEFAULT false,
        "isMetade14" BOOLEAN DEFAULT false,
        "isMetade22" BOOLEAN DEFAULT false,
        "isMetade06" BOOLEAN DEFAULT false,
        "totalDiario" NUMERIC,
        "esquemaPosologico" TEXT,
        "horarios" TEXT,
        "observacoes" TEXT,
        "dataInicio" TEXT,
        "dataFim" TEXT,
        "status" TEXT DEFAULT 'Ativa',
        "viaAdministracao" TEXT,
        "horarioInicio" TEXT DEFAULT '08:00',
        "created_at" TEXT,
        "deleted_at" TEXT
    );
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "pacienteId" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "pacienteNome" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "prontuario" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "alaNome" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "leito" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "medicamentoId" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "medicamentoNome" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "medicamentoCodigo" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "apresentacao" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "concentracao" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "dose08" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "dose14" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "dose22" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "dose06" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "isMetade08" BOOLEAN DEFAULT false;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "isMetade14" BOOLEAN DEFAULT false;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "isMetade22" BOOLEAN DEFAULT false;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "isMetade06" BOOLEAN DEFAULT false;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "totalDiario" NUMERIC;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "esquemaPosologico" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "horarios" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "observacoes" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "dataInicio" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "dataFim" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "status" TEXT DEFAULT 'Ativa';
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "viaAdministracao" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "via_administracao" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "diasSemana" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "tipoFrequencia" TEXT DEFAULT 'diaria';
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "intervaloDias" INTEGER DEFAULT 1;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "horarioInicio" TEXT DEFAULT '08:00';
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "is_liquido" BOOLEAN DEFAULT false;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "unidade_dose" TEXT DEFAULT 'comp';
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "volume_frasco_ml" NUMERIC;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "duracao_frasco_dias" INTEGER;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "frascos_dispensa" INTEGER DEFAULT 1;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "data_ultimo_frasco" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "data_proximo_frasco" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "medico_nome" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "medico_crm" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "motivo_alteracao" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "medico_alterou" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "data_alteracao" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "historico_alteracoes" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "coberto_ate" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "ultimo_lote_dias" INTEGER;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "data_ultima_dispensacao" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "dias_ultima_dispensacao" INTEGER;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "data_fim_dispensacao" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "dose_diaria_dispensada" NUMERIC;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "lote_id" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "numero_lote" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "data_suspensao" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "quantidade_ultimo_lote" NUMERIC;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "created_at" TEXT;
    ALTER TABLE "PrescricaoPaciente" ADD COLUMN IF NOT EXISTS "deleted_at" TEXT;
  `,
    GavetaPaciente: `
    CREATE TABLE IF NOT EXISTS "GavetaPaciente" (
        "id" TEXT PRIMARY KEY,
        "paciente_id" TEXT,
        "medicamento_id" TEXT,
        "lote_id" TEXT,
        "quantidade" INTEGER,
        "created_at" TEXT,
        "deleted_at" TEXT
    );
  `,
    Auditoria: `
    CREATE TABLE IF NOT EXISTS "Auditoria" (
        "id" TEXT PRIMARY KEY,
        "acao" TEXT,
        "entidade" TEXT,
        "entidade_id" TEXT,
        "detalhes" TEXT,
        "usuario" TEXT,
        "data_hora" TEXT,
        "created_at" TEXT,
        "deleted_at" TEXT
    );
  `,
    ChamadoTI: `
    CREATE TABLE IF NOT EXISTS "ChamadoTI" (
        "id" TEXT PRIMARY KEY,
        "numero" TEXT,
        "titulo" TEXT,
        "descricao" TEXT,
        "categoria" TEXT,
        "prioridade" TEXT DEFAULT 'Normal',
        "status" TEXT DEFAULT 'Aberto',
        "modulo_origem" TEXT,
        "solicitante_id" TEXT,
        "solicitante_nome" TEXT,
        "responsavel_id" TEXT,
        "responsavel_nome" TEXT,
        "contexto_tipo" TEXT,
        "contexto_id" TEXT,
        "contexto_label" TEXT,
        "anexo_nome" TEXT,
        "anexo_data" TEXT,
        "sla_prazo" TEXT,
        "artigo_kb_id" TEXT,
        "resolvido_em" TEXT,
        "fechado_em" TEXT,
        "created_at" TEXT,
        "updated_at" TEXT,
        "deleted_at" TEXT
    );
  `,
    ChamadoTIInteracao: `
    CREATE TABLE IF NOT EXISTS "ChamadoTIInteracao" (
        "id" TEXT PRIMARY KEY,
        "chamado_id" TEXT,
        "autor_id" TEXT,
        "autor_nome" TEXT,
        "tipo" TEXT DEFAULT 'comentario',
        "mensagem" TEXT,
        "status_anterior" TEXT,
        "status_novo" TEXT,
        "created_at" TEXT,
        "deleted_at" TEXT
    );
  `,
    BaseConhecimentoTI: `
    CREATE TABLE IF NOT EXISTS "BaseConhecimentoTI" (
        "id" TEXT PRIMARY KEY,
        "titulo" TEXT,
        "categoria" TEXT,
        "modulo" TEXT,
        "conteudo" TEXT,
        "tags" TEXT,
        "autor_nome" TEXT,
        "visualizacoes" INTEGER DEFAULT 0,
        "util_count" INTEGER DEFAULT 0,
        "ativo" BOOLEAN DEFAULT TRUE,
        "created_at" TEXT,
        "updated_at" TEXT,
        "deleted_at" TEXT
    );
  `,
    ConfigTI: `
    CREATE TABLE IF NOT EXISTS "ConfigTI" (
        "id" TEXT PRIMARY KEY,
        "valor" TEXT,
        "updated_by" TEXT,
        "updated_at" TEXT,
        "created_at" TEXT,
        "deleted_at" TEXT
    );
  `,
    TILogOperacao: `
    CREATE TABLE IF NOT EXISTS "TILogOperacao" (
        "id" TEXT PRIMARY KEY,
        "tipo" TEXT,
        "operacao" TEXT,
        "status" TEXT,
        "detalhes" TEXT,
        "usuario_nome" TEXT,
        "duracao_ms" INTEGER,
        "created_at" TEXT,
        "deleted_at" TEXT
    );
  `,
    Fornecedor: `
    CREATE TABLE IF NOT EXISTS "Fornecedor" (
        "id" TEXT PRIMARY KEY,
        "nome" TEXT,
        "razao_social" TEXT,
        "cnpj" TEXT,
        "municipio" TEXT,
        "uf" TEXT,
        "situacao" TEXT DEFAULT 'ATIVA',
        "cnae" TEXT DEFAULT '4644-3/01',
        "telefone" TEXT,
        "email" TEXT,
        "endereco" TEXT,
        "contato" TEXT,
        "created_at" TEXT,
        "deleted_at" TEXT
    );
    ALTER TABLE "Fornecedor" ADD COLUMN IF NOT EXISTS "razao_social" TEXT;
    ALTER TABLE "Fornecedor" ADD COLUMN IF NOT EXISTS "municipio" TEXT;
    ALTER TABLE "Fornecedor" ADD COLUMN IF NOT EXISTS "uf" TEXT;
    ALTER TABLE "Fornecedor" ADD COLUMN IF NOT EXISTS "situacao" TEXT DEFAULT 'ATIVA';
    ALTER TABLE "Fornecedor" ADD COLUMN IF NOT EXISTS "cnae" TEXT DEFAULT '4644-3/01';
    ALTER TABLE "Fornecedor" ADD COLUMN IF NOT EXISTS "endereco" TEXT;
    ALTER TABLE "Fornecedor" ADD COLUMN IF NOT EXISTS "contato" TEXT;
  `,
    Ala: `
    CREATE TABLE IF NOT EXISTS "Ala" (
        "id" TEXT PRIMARY KEY,
        "nome" TEXT NOT NULL,
        "descricao" TEXT,
        "responsavel" TEXT,
        "leitos" INTEGER DEFAULT 10,
        "created_at" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        "deleted_at" TIMESTAMP WITH TIME ZONE
    );
    ALTER TABLE "Ala" ADD COLUMN IF NOT EXISTS "leitos" INTEGER DEFAULT 10;
    ALTER TABLE "Ala" ADD COLUMN IF NOT EXISTS "descricao" TEXT;
    ALTER TABLE "Ala" ADD COLUMN IF NOT EXISTS "responsavel" TEXT;
  `,
    PlantaoOcorrencia: `
    CREATE TABLE IF NOT EXISTS "PlantaoOcorrencia" (
        "id" TEXT PRIMARY KEY,
        "data_plantao" TEXT,
        "turno" TEXT,
        "tipo" TEXT,
        "titulo" TEXT,
        "descricao" TEXT,
        "farmaceutico_nome" TEXT,
        "farmaceutico_crf" TEXT,
        "created_at" TEXT,
        "deleted_at" TEXT
    );
  `,
    Visita: `
    CREATE TABLE IF NOT EXISTS "Visita" (
      "id" TEXT PRIMARY KEY,
      "pacienteId" TEXT NOT NULL,
      "pacienteNome" TEXT NOT NULL,
      "prontuario" TEXT,
      "alaNome" TEXT,
      "leito" TEXT,
      "visitanteNome" TEXT NOT NULL,
      "tipoDocumento" TEXT NOT NULL DEFAULT 'RG',
      "documentoNumero" TEXT NOT NULL,
      "parentesco" TEXT,
      "dataHoraEntrada" TEXT NOT NULL,
      "dataHoraSaida" TEXT,
      "status" TEXT DEFAULT 'Em Andamento',
      "observacoes" TEXT,
      "recepcionista" TEXT,
      "created_at" TEXT,
      "deleted_at" TEXT
    );
    ALTER TABLE "Visita" ADD COLUMN IF NOT EXISTS "tipoDocumento" TEXT DEFAULT 'RG';
    ALTER TABLE "Visita" ADD COLUMN IF NOT EXISTS "documentoNumero" TEXT;
    ALTER TABLE "Visita" ADD COLUMN IF NOT EXISTS "parentesco" TEXT;
    ALTER TABLE "Visita" ADD COLUMN IF NOT EXISTS "dataHoraEntrada" TEXT;
    ALTER TABLE "Visita" ADD COLUMN IF NOT EXISTS "dataHoraSaida" TEXT;
    ALTER TABLE "Visita" ADD COLUMN IF NOT EXISTS "status" TEXT DEFAULT 'Em Andamento';
    ALTER TABLE "Visita" ADD COLUMN IF NOT EXISTS "observacoes" TEXT;
    ALTER TABLE "Visita" ADD COLUMN IF NOT EXISTS "recepcionista" TEXT;
    ALTER TABLE "Visita" ADD COLUMN IF NOT EXISTS "foto" TEXT;
    ALTER TABLE "Visita" ADD COLUMN IF NOT EXISTS "foto_recusada" BOOLEAN DEFAULT false;
    ALTER TABLE "Visita" ADD COLUMN IF NOT EXISTS "foto_recusada_motivo" TEXT;
    ALTER TABLE "Visita" ADD COLUMN IF NOT EXISTS "created_at" TEXT;
    ALTER TABLE "Visita" ADD COLUMN IF NOT EXISTS "deleted_at" TEXT;
  `,
    HistoricoSeparacaoConsolidada: `
    CREATE TABLE IF NOT EXISTS "HistoricoSeparacaoConsolidada" (
      "id" TEXT PRIMARY KEY,
      "baixa_grupo_id" TEXT,
      "data_separacao" TEXT,
      "dias_ciclo" INTEGER DEFAULT 8,
      "data_inicio_cobertura" TEXT,
      "data_fim_cobertura" TEXT,
      "total_medicamentos" INTEGER DEFAULT 0,
      "total_unidades" NUMERIC DEFAULT 0,
      "total_pacientes" INTEGER DEFAULT 0,
      "alas_atendidas" TEXT,
      "categoria" TEXT DEFAULT 'todos',
      "responsavel" TEXT,
      "responsavel_crf" TEXT,
      "status" TEXT DEFAULT 'CONCLUIDA',
      "created_at" TEXT,
      "revertido_em" TEXT,
      "revertido_por" TEXT
    );
    ALTER TABLE "HistoricoSeparacaoConsolidada" ADD COLUMN IF NOT EXISTS "baixa_grupo_id" TEXT;
    ALTER TABLE "HistoricoSeparacaoConsolidada" ADD COLUMN IF NOT EXISTS "data_separacao" TEXT;
    ALTER TABLE "HistoricoSeparacaoConsolidada" ADD COLUMN IF NOT EXISTS "dias_ciclo" INTEGER DEFAULT 8;
    ALTER TABLE "HistoricoSeparacaoConsolidada" ADD COLUMN IF NOT EXISTS "data_inicio_cobertura" TEXT;
    ALTER TABLE "HistoricoSeparacaoConsolidada" ADD COLUMN IF NOT EXISTS "data_fim_cobertura" TEXT;
    ALTER TABLE "HistoricoSeparacaoConsolidada" ADD COLUMN IF NOT EXISTS "total_medicamentos" INTEGER DEFAULT 0;
    ALTER TABLE "HistoricoSeparacaoConsolidada" ADD COLUMN IF NOT EXISTS "total_unidades" NUMERIC DEFAULT 0;
    ALTER TABLE "HistoricoSeparacaoConsolidada" ADD COLUMN IF NOT EXISTS "total_pacientes" INTEGER DEFAULT 0;
    ALTER TABLE "HistoricoSeparacaoConsolidada" ADD COLUMN IF NOT EXISTS "alas_atendidas" TEXT;
    ALTER TABLE "HistoricoSeparacaoConsolidada" ADD COLUMN IF NOT EXISTS "categoria" TEXT DEFAULT 'todos';
    ALTER TABLE "HistoricoSeparacaoConsolidada" ADD COLUMN IF NOT EXISTS "responsavel" TEXT;
    ALTER TABLE "HistoricoSeparacaoConsolidada" ADD COLUMN IF NOT EXISTS "responsavel_crf" TEXT;
    ALTER TABLE "HistoricoSeparacaoConsolidada" ADD COLUMN IF NOT EXISTS "status" TEXT DEFAULT 'CONCLUIDA';
    ALTER TABLE "HistoricoSeparacaoConsolidada" ADD COLUMN IF NOT EXISTS "created_at" TEXT;
    ALTER TABLE "HistoricoSeparacaoConsolidada" ADD COLUMN IF NOT EXISTS "revertido_em" TEXT;
    ALTER TABLE "HistoricoSeparacaoConsolidada" ADD COLUMN IF NOT EXISTS "revertido_por" TEXT;
  `,
    SSEstudoSocial: `
    CREATE TABLE IF NOT EXISTS "SSEstudoSocial" (
      "id" TEXT PRIMARY KEY,
      "paciente_id" TEXT NOT NULL,
      "paciente_nome" TEXT,
      "prontuario" TEXT,
      "data" TEXT NOT NULL,
      "demanda" TEXT,
      "composicao_familiar" TEXT,
      "moradia" TEXT,
      "renda" TEXT,
      "escolaridade" TEXT,
      "trabalho" TEXT,
      "saude" TEXT,
      "rede_apoio" TEXT,
      "vulnerabilidades" TEXT,
      "riscos" TEXT,
      "analise" TEXT,
      "parecer" TEXT,
      "status" TEXT DEFAULT 'Concluído',
      "profissional" TEXT,
      "profissional_cress" TEXT,
      "created_at" TEXT NOT NULL,
      "deleted_at" TEXT
    );
  `,
    SSAtendimento: `
    CREATE TABLE IF NOT EXISTS "SSAtendimento" (
      "id" TEXT PRIMARY KEY,
      "paciente_id" TEXT NOT NULL,
      "paciente_nome" TEXT,
      "prontuario" TEXT,
      "tipo" TEXT,
      "modalidade" TEXT,
      "demanda" TEXT,
      "data" TEXT NOT NULL,
      "duracao" INTEGER DEFAULT 50,
      "objetivo" TEXT,
      "relato" TEXT,
      "analise" TEXT,
      "encaminhamentos" TEXT,
      "status" TEXT DEFAULT 'Realizado',
      "profissional" TEXT,
      "profissional_cress" TEXT,
      "created_at" TEXT NOT NULL,
      "deleted_at" TEXT
    );
  `,
    SSVisita: `
    CREATE TABLE IF NOT EXISTS "SSVisita" (
      "id" TEXT PRIMARY KEY,
      "paciente_id" TEXT NOT NULL,
      "paciente_nome" TEXT,
      "prontuario" TEXT,
      "tipo" TEXT,
      "data" TEXT NOT NULL,
      "contexto" TEXT,
      "composicao_familiar" TEXT,
      "condicoes_moradia" TEXT,
      "renda" TEXT,
      "vulnerabilidades" TEXT,
      "riscos" TEXT,
      "orientacoes" TEXT,
      "encaminhamentos" TEXT,
      "participantes" TEXT,
      "status" TEXT DEFAULT 'Realizada',
      "profissional" TEXT,
      "profissional_cress" TEXT,
      "created_at" TEXT NOT NULL,
      "deleted_at" TEXT
    );
  `,
    SSEncaminhamento: `
    CREATE TABLE IF NOT EXISTS "SSEncaminhamento" (
      "id" TEXT PRIMARY KEY,
      "paciente_id" TEXT NOT NULL,
      "paciente_nome" TEXT,
      "prontuario" TEXT,
      "destino" TEXT,
      "motivo" TEXT NOT NULL,
      "prioridade" TEXT DEFAULT 'Normal',
      "status" TEXT DEFAULT 'Pendente',
      "data" TEXT NOT NULL,
      "retorno" TEXT,
      "profissional" TEXT,
      "profissional_cress" TEXT,
      "created_at" TEXT NOT NULL,
      "deleted_at" TEXT
    );
  `,
    SSBeneficio: `
    CREATE TABLE IF NOT EXISTS "SSBeneficio" (
      "id" TEXT PRIMARY KEY,
      "paciente_id" TEXT NOT NULL,
      "paciente_nome" TEXT,
      "prontuario" TEXT,
      "tipo" TEXT NOT NULL,
      "numero" TEXT,
      "status" TEXT DEFAULT 'Avaliação',
      "data_solicitacao" TEXT,
      "data_concessao" TEXT,
      "observacoes" TEXT,
      "profissional" TEXT,
      "profissional_cress" TEXT,
      "created_at" TEXT NOT NULL,
      "deleted_at" TEXT
    );
  `,
    SSAlta: `
    CREATE TABLE IF NOT EXISTS "SSAlta" (
      "id" TEXT PRIMARY KEY,
      "paciente_id" TEXT NOT NULL,
      "paciente_nome" TEXT,
      "prontuario" TEXT,
      "data_prevista" TEXT NOT NULL,
      "resumo" TEXT,
      "rede_apoio" TEXT,
      "orientacoes" TEXT,
      "status" TEXT DEFAULT 'Em preparação',
      "profissional" TEXT,
      "profissional_cress" TEXT,
      "created_at" TEXT NOT NULL,
      "deleted_at" TEXT
    );
  `,
    NIRSolicitacao: `
    CREATE TABLE IF NOT EXISTS "NIRSolicitacao" (
      "id" TEXT PRIMARY KEY,
      "paciente_id" TEXT,
      "paciente_nome" TEXT,
      "prontuario" TEXT,
      "origem" TEXT,
      "tipo" TEXT,
      "prioridade" TEXT DEFAULT 'Prioritária',
      "especialidade" TEXT,
      "ala_solicitada" TEXT,
      "leito_sugerido" TEXT,
      "status" TEXT DEFAULT 'Pendente',
      "data_solicitacao" TEXT,
      "motivo_negativa" TEXT,
      "observacoes" TEXT,
      "profissional" TEXT,
      "created_at" TEXT NOT NULL,
      "deleted_at" TEXT
    );
  `,
    NIRFila: `
    CREATE TABLE IF NOT EXISTS "NIRFila" (
      "id" TEXT PRIMARY KEY,
      "paciente_id" TEXT,
      "paciente_nome" TEXT,
      "prontuario" TEXT,
      "tipo_vaga" TEXT DEFAULT 'Enfermaria',
      "prioridade" TEXT DEFAULT 'Prioritária',
      "status" TEXT DEFAULT 'Aguardando',
      "data_entrada" TEXT,
      "observacoes" TEXT,
      "profissional" TEXT,
      "created_at" TEXT NOT NULL,
      "deleted_at" TEXT
    );
  `,
    NIRTransferencia: `
    CREATE TABLE IF NOT EXISTS "NIRTransferencia" (
      "id" TEXT PRIMARY KEY,
      "paciente_id" TEXT,
      "paciente_nome" TEXT,
      "prontuario" TEXT,
      "tipo" TEXT DEFAULT 'Interna',
      "origem" TEXT,
      "destino" TEXT,
      "motivo" TEXT,
      "prioridade" TEXT DEFAULT 'Prioritária',
      "status" TEXT DEFAULT 'Solicitada',
      "data_solicitacao" TEXT,
      "data_conclusao" TEXT,
      "observacoes" TEXT,
      "profissional" TEXT,
      "created_at" TEXT NOT NULL,
      "deleted_at" TEXT
    );
  `,
    NIRAlta: `
    CREATE TABLE IF NOT EXISTS "NIRAlta" (
      "id" TEXT PRIMARY KEY,
      "paciente_id" TEXT,
      "paciente_nome" TEXT,
      "prontuario" TEXT,
      "ala_nome" TEXT,
      "leito" TEXT,
      "tipo" TEXT DEFAULT 'Alta Médica / Melhorada',
      "data_prevista" TEXT,
      "dias_programados" INTEGER,
      "status" TEXT DEFAULT 'Prevista',
      "resumo" TEXT,
      "observacoes" TEXT,
      "orientacoes_saida" TEXT,
      "numero_processo" TEXT,
      "solicitante_nome" TEXT,
      "solicitante_documento" TEXT,
      "solicitante_parentesco" TEXT,
      "destino_transferencia" TEXT,
      "profissional" TEXT,
      "crm_profissional" TEXT,
      "origem_registro" TEXT DEFAULT 'Médico',
      "created_at" TEXT NOT NULL,
      "updated_at" TEXT,
      "deleted_at" TEXT
    );
    ALTER TABLE "NIRAlta" ADD COLUMN IF NOT EXISTS "ala_nome" TEXT;
    ALTER TABLE "NIRAlta" ADD COLUMN IF NOT EXISTS "leito" TEXT;
    ALTER TABLE "NIRAlta" ADD COLUMN IF NOT EXISTS "dias_programados" INTEGER;
    ALTER TABLE "NIRAlta" ADD COLUMN IF NOT EXISTS "orientacoes_saida" TEXT;
    ALTER TABLE "NIRAlta" ADD COLUMN IF NOT EXISTS "numero_processo" TEXT;
    ALTER TABLE "NIRAlta" ADD COLUMN IF NOT EXISTS "solicitante_nome" TEXT;
    ALTER TABLE "NIRAlta" ADD COLUMN IF NOT EXISTS "solicitante_documento" TEXT;
    ALTER TABLE "NIRAlta" ADD COLUMN IF NOT EXISTS "solicitante_parentesco" TEXT;
    ALTER TABLE "NIRAlta" ADD COLUMN IF NOT EXISTS "destino_transferencia" TEXT;
    ALTER TABLE "NIRAlta" ADD COLUMN IF NOT EXISTS "crm_profissional" TEXT;
    ALTER TABLE "NIRAlta" ADD COLUMN IF NOT EXISTS "origem_registro" TEXT;
    ALTER TABLE "NIRAlta" ADD COLUMN IF NOT EXISTS "updated_at" TEXT;
  `,
    NIRBloqueio: `
    CREATE TABLE IF NOT EXISTS "NIRBloqueio" (
      "id" TEXT PRIMARY KEY,
      "ala_nome" TEXT,
      "leito" TEXT,
      "motivo" TEXT DEFAULT 'Limpeza',
      "status" TEXT DEFAULT 'Ativo',
      "data_inicio" TEXT,
      "data_fim" TEXT,
      "observacoes" TEXT,
      "profissional" TEXT,
      "created_at" TEXT NOT NULL,
      "deleted_at" TEXT
    );
  `,
    NIRRegulacaoExterna: `
    CREATE TABLE IF NOT EXISTS "NIRRegulacaoExterna" (
      "id" TEXT PRIMARY KEY,
      "paciente_id" TEXT,
      "paciente_nome" TEXT,
      "prontuario" TEXT,
      "tipo" TEXT DEFAULT 'Solicitação de vaga',
      "destino" TEXT,
      "origem" TEXT,
      "prioridade" TEXT DEFAULT 'Prioritária',
      "status" TEXT DEFAULT 'Pendente',
      "data_solicitacao" TEXT,
      "data_resposta" TEXT,
      "justificativa" TEXT,
      "observacoes" TEXT,
      "profissional" TEXT,
      "created_at" TEXT NOT NULL,
      "deleted_at" TEXT
    );
  `,
    RecepcaoAtendimento: `
    CREATE TABLE IF NOT EXISTS "RecepcaoAtendimento" (
      "id" TEXT PRIMARY KEY,
      "codigo_atendimento" TEXT,
      "paciente_id" TEXT,
      "paciente_nome" TEXT NOT NULL,
      "cpf" TEXT,
      "rg" TEXT,
      "cns" TEXT,
      "data_nascimento" TEXT,
      "nome_mae" TEXT,
      "telefone" TEXT,
      "municipio" TEXT,
      "acompanhante_nome" TEXT,
      "acompanhante_telefone" TEXT,
      "acompanhante_parentesco" TEXT,
      "origem_chegada" TEXT DEFAULT 'Demanda espontânea',
      "prioridade" TEXT DEFAULT 'Normal',
      "motivo_chegada" TEXT,
      "docs_json" TEXT,
      "hora_chegada" TEXT,
      "hora_encaminhado_nir" TEXT,
      "hora_inicio_nir" TEXT,
      "hora_fim_nir" TEXT,
      "status" TEXT DEFAULT 'Na Recepção',
      "equipe_nir_json" TEXT,
      "prontuario_liberado" TEXT,
      "ala_id" TEXT,
      "ala_nome" TEXT,
      "leito" TEXT,
      "desfecho" TEXT,
      "motivo_desfecho" TEXT,
      "recepcionista_nome" TEXT,
      "regulador_nir_nome" TEXT,
      "observacoes" TEXT,
      "foto" TEXT,
      "created_at" TEXT NOT NULL,
      "deleted_at" TEXT
    );
    ALTER TABLE "RecepcaoAtendimento" ADD COLUMN IF NOT EXISTS "foto" TEXT;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "foto" TEXT;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "cpf" TEXT;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "rg" TEXT;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "cns" TEXT;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "nome_mae" TEXT;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "telefone" TEXT;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "municipio" TEXT;
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "dataNascimento" TEXT;
  `,
    AlertaRiscoPaciente: `
    CREATE TABLE IF NOT EXISTS "AlertaRiscoPaciente" (
      "id" TEXT PRIMARY KEY,
      "paciente_id" TEXT NOT NULL,
      "paciente_nome" TEXT NOT NULL,
      "prontuario" TEXT,
      "ala_id" TEXT,
      "ala_nome" TEXT,
      "leito" TEXT,
      "sexo_ala" TEXT,
      "foto" TEXT,
      "nivel" TEXT NOT NULL DEFAULT 'vermelho',
      "riscos_json" TEXT NOT NULL DEFAULT '[]',
      "orientacao" TEXT,
      "avaliado_por" TEXT,
      "avaliado_em" TEXT,
      "confirmacoes_json" TEXT DEFAULT '[]',
      "ativo" BOOLEAN DEFAULT true,
      "created_at" TEXT NOT NULL,
      "updated_at" TEXT,
      "deleted_at" TEXT
    );
  `,
    ProtocoloContencao: `
    CREATE TABLE IF NOT EXISTS "ProtocoloContencao" (
      "id" TEXT PRIMARY KEY,
      "paciente_id" TEXT NOT NULL,
      "paciente_nome" TEXT NOT NULL,
      "prontuario" TEXT,
      "ala_nome" TEXT,
      "leito" TEXT,
      "medico_prescritor" TEXT,
      "crm_medico" TEXT,
      "tipo_contencao" TEXT DEFAULT 'Contenção Mecânica (4 pontos)',
      "justificativa" TEXT NOT NULL,
      "data_hora_inicio" TEXT NOT NULL,
      "data_hora_fim" TEXT,
      "status" TEXT DEFAULT 'Em Andamento',
      "checagens_json" TEXT DEFAULT '[]',
      "motivo_encerramento" TEXT,
      "encerrado_por" TEXT,
      "criado_por" TEXT,
      "created_at" TEXT NOT NULL,
      "updated_at" TEXT,
      "deleted_at" TEXT
    );
    ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "alergias" TEXT;
  `,
    TermoPertences: `
    CREATE TABLE IF NOT EXISTS "TermoPertences" (
      "id" TEXT PRIMARY KEY,
      "codigo_termo" TEXT,
      "paciente_id" TEXT,
      "paciente_nome" TEXT NOT NULL,
      "prontuario" TEXT,
      "cpf" TEXT,
      "ala_nome" TEXT,
      "leito" TEXT,
      "itens_json" TEXT NOT NULL DEFAULT '[]',
      "valor_dinheiro" TEXT,
      "observacoes_entrada" TEXT,
      "recebido_por" TEXT,
      "data_hora_entrada" TEXT NOT NULL,
      "status" TEXT DEFAULT 'Em Guarda',
      "devolvido_para" TEXT,
      "documento_recebedor" TEXT,
      "parentesco_recebedor" TEXT,
      "devolvido_por" TEXT,
      "data_hora_devolucao" TEXT,
      "observacoes_devolucao" TEXT,
      "created_at" TEXT NOT NULL,
      "updated_at" TEXT,
      "deleted_at" TEXT
    );
  `,
    RestricaoVisita: `
    CREATE TABLE IF NOT EXISTS "RestricaoVisita" (
      "id" TEXT PRIMARY KEY,
      "paciente_id" TEXT NOT NULL,
      "paciente_nome" TEXT NOT NULL,
      "prontuario" TEXT,
      "ala_nome" TEXT,
      "tipo" TEXT NOT NULL DEFAULT 'Suspensão Total',
      "visitante_restrito" TEXT,
      "motivo" TEXT NOT NULL,
      "data_validade" TEXT,
      "registrado_por" TEXT,
      "setor_origem" TEXT,
      "ativo" BOOLEAN DEFAULT true,
      "created_at" TEXT NOT NULL,
      "updated_at" TEXT,
      "deleted_at" TEXT
    );
  `,
    AgendaInternacao: `
    CREATE TABLE IF NOT EXISTS "AgendaInternacao" (
      "id" TEXT PRIMARY KEY,
      "data_internacao" TEXT NOT NULL,
      "turno" TEXT DEFAULT 'Manhã',
      "horario_previsto" TEXT,
      "ala_id" TEXT,
      "ala_nome" TEXT NOT NULL,
      "quantidade" INTEGER NOT NULL DEFAULT 1,
      "paciente_nome" TEXT,
      "origem" TEXT,
      "observacoes" TEXT,
      "status" TEXT NOT NULL DEFAULT 'Prevista',
      "registrado_por" TEXT,
      "setor_origem" TEXT DEFAULT 'Serviço Social',
      "chegada_em" TEXT,
      "chegada_por" TEXT,
      "created_at" TEXT NOT NULL,
      "updated_at" TEXT,
      "deleted_at" TEXT
    );
  `
};

// Versão do conjunto de colunas acima. Ao acrescentar colunas em
// `ensureTableQuery`, troque a data: os terminais reaplicam o lote uma vez.
const VERSAO_SCHEMA = "2026-12-08-etiquetadora-impressoes-v3";
const schemaGarantido = new Set();

export async function ensureTable(entityName, { forcar = false } = {}) {
    return autoEnsureTable(entityName, { forcar });
}

async function autoEnsureTable(entityName, { forcar = false } = {}) {
    const query = ensureTableQuery[entityName];
    if (!query) return;

    const { ip, dbName, password } = getPgConfig();
    if (!ip || !dbName) return;

    const memKey = `${ip}_${dbName}_${entityName}`;
    const chave = `zorion_schema_${VERSAO_SCHEMA}_${ip}_${dbName}_${entityName}`;
    try {
        if (!forcar && (schemaGarantido.has(memKey) || localStorage.getItem(chave) === "ok")) return;
    } catch (e) { }

    if (ip && dbName) {
        try {
            // 1. Tenta executar o lote inteiro de uma única vez (rápido e sem abrir dezenas de conexões TCP)
            await invoke("execute_postgres", { ip, dbName, user: pgUser(), password, query });
            schemaGarantido.add(memKey);
            try { localStorage.setItem(chave, "ok"); } catch (e) { }
        } catch (batchErr) {
            // 2. Se falhar em lote, executa individualmente com proteção
            try {
                const statements = query.split(';').map(s => s.trim()).filter(s => s.length > 0);
                for (const stmt of statements) {
                    try {
                        await invoke("execute_postgres", { ip, dbName, user: pgUser(), password, query: stmt });
                    } catch (e) {
                        // Ignora silenciosamente se a coluna/tabela já existir
                    }
                }
                schemaGarantido.add(memKey);
                try { localStorage.setItem(chave, "ok"); } catch (e) { }
            } catch (e) {
                console.warn(`[db.js] autoEnsureTable falhou para ${entityName}:`, e);
            }
        }
    }
}

export async function ensureAllCoreTables() {
    const { ip, dbName } = getPgConfig();
    if (!ip || !dbName) return;

    const chaveGlobal = `zorion_schema_all_${VERSAO_SCHEMA}_${ip}_${dbName}`;
    try {
        if (localStorage.getItem(chaveGlobal) === "ok") return;
    } catch (e) { }

  // Cria todas as tabelas do sistema automaticamente apenas na 1ª instalação (ou ao atualizar VERSAO_SCHEMA)
  const prioridade = [
    "Usuario",
    "Ala",
    "Medicamento",
    "Lote",
    "MedicamentoEtiqueta",
    "EtiquetaImpressao",
    "Paciente",
    "PrescricaoPaciente",
    "Entrada",
    "Saida",
    "TransferenciaPendente",
    "PedidoSatelite",
    "Auditoria",
    "HistoricoSeparacaoConsolidada",
    "NotificacaoFarmacia",
    "RecepcaoAtendimento",
    "AlertaRiscoPaciente",
    "ProtocoloContencao",
    "TermoPertences",
    "RestricaoVisita",
    "AgendaInternacao",
    "ChamadoTI",
    "ChamadoTIInteracao",
    "BaseConhecimentoTI",
    "TILogOperacao",
    "ConfigTI",
    "SeparacaoPaciente",
    "SeparacaoUnidade",
    "SeparacaoMovimentacao",
    "SeparacaoImpressao",
  ];
  const todas = [
    ...prioridade.filter((k) => ensureTableQuery[k]),
    ...Object.keys(ensureTableQuery).filter((k) => !prioridade.includes(k)),
  ];

    for (const ent of todas) {
        try {
            await autoEnsureTable(ent);
        } catch (e) {
            console.warn(`[db.js] Falha ao auto-assegurar tabela ${ent}:`, e);
        }
    }

    try {
        localStorage.setItem(chaveGlobal, "ok");
    } catch (e) { }
}

let hasSanitizedMedicamentos = false;
async function sanitizeMedicamentosDb(ip, dbName, password) {
    const chaveSan = `zorion_sanitized_meds_${VERSAO_SCHEMA}`;
    try {
        if (hasSanitizedMedicamentos || localStorage.getItem(chaveSan) === "ok") {
            hasSanitizedMedicamentos = true;
            return;
        }
    } catch (e) { }
    hasSanitizedMedicamentos = true;
    try {
        const stmts = [
            `UPDATE "Medicamento" SET "apresentacao" = 'AMPOLA 1 ML' WHERE UPPER(TRIM("apresentacao")) IN ('AMPOLA 1ML', 'AMPOLA 1 ML', 'AMPOLA1ML')`,
            `UPDATE "Medicamento" SET "apresentacao" = 'AMPOLA 2 ML' WHERE UPPER(TRIM("apresentacao")) IN ('AMPOLA 2ML', 'AMPOLA 2 ML', 'AMPOLA2ML')`,
            `UPDATE "Medicamento" SET "apresentacao" = 'AMPOLA 5 ML' WHERE UPPER(TRIM("apresentacao")) IN ('AMPOLA 5ML', 'AMPOLA 5 ML', 'AMPOLA5ML')`,
            `UPDATE "Medicamento" SET "apresentacao" = 'AMPOLA 10 ML' WHERE UPPER(TRIM("apresentacao")) IN ('AMPOLA 10ML', 'AMPOLA 10 ML', 'AMPOLA10ML')`,
            `UPDATE "Medicamento" SET "apresentacao" = 'AMPOLA 20 ML' WHERE UPPER(TRIM("apresentacao")) IN ('AMPOLA 20ML', 'AMPOLA 20 ML', 'AMPOLA20ML')`,
            `UPDATE "Medicamento" SET "apresentacao" = 'AMPOLA 0,25 ML' WHERE UPPER(TRIM("apresentacao")) IN ('AMPOLA 0.25 ML', 'AMPOLA 0,25ML', 'AMPOLA 0.25ML', 'AMPOLA 0,25 ML')`,
            `UPDATE "Medicamento" SET "apresentacao" = 'AMPOLA 2,5 ML' WHERE UPPER(TRIM("apresentacao")) IN ('AMPOLA 2.5 ML', 'AMPOLA 2,5ML', 'AMPOLA 2.5ML', 'AMPOLA 2,5 ML')`,
            `UPDATE "Medicamento" SET "apresentacao" = 'FRASCO 100 ML' WHERE UPPER(TRIM("apresentacao")) IN ('FRASCO 100ML', 'FRASCO 100 ML', 'FRASCO100ML')`,
            `UPDATE "Medicamento" SET "apresentacao" = 'FRASCO 50 ML' WHERE UPPER(TRIM("apresentacao")) IN ('FRASCO 50ML', 'FRASCO 50 ML')`,
            `UPDATE "Medicamento" SET "apresentacao" = 'FRASCO 10 ML' WHERE UPPER(TRIM("apresentacao")) IN ('FRASCO 10ML', 'FRASCO 10 ML')`,
            `UPDATE "Medicamento" SET "apresentacao" = 'FRASCO 5 ML' WHERE UPPER(TRIM("apresentacao")) IN ('FRASCO 5ML', 'FRASCO 5 ML')`,
            `UPDATE "Medicamento" SET "apresentacao" = 'COMPRIMIDO' WHERE "apresentacao" IS NULL OR TRIM("apresentacao") = ''`
        ];
        for (const q of stmts) {
            await invoke("execute_postgres", { ip, dbName, user: pgUser(), password, query: q }).catch(() => { });
        }
        try { localStorage.setItem(chaveSan, "ok"); } catch (e) { }
    } catch (err) {
        console.warn("Erro ao higienizar apresentações no Postgres:", err);
    }
}

let hasSanitizedPrescricoes = false;
async function sanitizePrescricoesDb(ip, dbName, password) {
    const chaveSan = `zorion_sanitized_presc_${VERSAO_SCHEMA}`;
    try {
        if (hasSanitizedPrescricoes || localStorage.getItem(chaveSan) === "ok") {
            hasSanitizedPrescricoes = true;
            return;
        }
    } catch (e) { }
    hasSanitizedPrescricoes = true;
    try {
        const stmts = [
            // 1. Vincula prescrições com pacienteId corrompido '[object Object]' ou vazio pelo prontuário do paciente se existir
            `UPDATE "PrescricaoPaciente" SET "pacienteId" = p."id", "pacienteNome" = p."nome"
       FROM "Paciente" p
       WHERE ("PrescricaoPaciente"."pacienteId" = '[object Object]' OR "PrescricaoPaciente"."pacienteId" IS NULL OR "PrescricaoPaciente"."pacienteId" = '')
         AND "PrescricaoPaciente"."prontuario" IS NOT NULL AND "PrescricaoPaciente"."prontuario" != ''
         AND "PrescricaoPaciente"."prontuario" = p."prontuario"`,
            // 2. Vincula prescrições com pacienteId corrompido pelo nome do paciente se existir
            `UPDATE "PrescricaoPaciente" SET "pacienteId" = p."id", "prontuario" = p."prontuario"
       FROM "Paciente" p
       WHERE ("PrescricaoPaciente"."pacienteId" = '[object Object]' OR "PrescricaoPaciente"."pacienteId" IS NULL OR "PrescricaoPaciente"."pacienteId" = '')
         AND "PrescricaoPaciente"."pacienteNome" IS NOT NULL AND "PrescricaoPaciente"."pacienteNome" != '' AND "PrescricaoPaciente"."pacienteNome" != 'Paciente não informado'
         AND LOWER(TRIM("PrescricaoPaciente"."pacienteNome")) = LOWER(TRIM(p."nome"))`,
            // 3. Remove prescrições fantasmas inválidas e órfãs que não puderam ser associadas
            `DELETE FROM "PrescricaoPaciente" 
       WHERE "pacienteId" = '[object Object]' 
         AND ("pacienteNome" = 'Paciente não informado' OR "pacienteNome" IS NULL OR "pacienteNome" = '')
         AND ("prontuario" IS NULL OR "prontuario" = '')`
        ];
        for (const q of stmts) {
            await invoke("execute_postgres", { ip, dbName, user: pgUser(), password, query: q }).catch(() => { });
        }
        try { localStorage.setItem(chaveSan, "ok"); } catch (e) { }
    } catch (err) {
        console.warn("Erro ao higienizar prescrições no Postgres:", err);
    }
}

// ─── Proxy de entidade - 100% Postgres ───────────────────────────────────

/**
 * Usuários guardam a senha como hash Argon2id. O hash é gerado no Rust e o
 * texto puro nunca é gravado nem devolvido ao restante do app.
 */
async function prepararDadosUsuario(entityName, data) {
    if (entityName !== "Usuario" || !data || typeof data.senha !== "string") {
        return data;
    }

    const senha = data.senha;
    if (!senha || senha.startsWith("$argon2")) return data;

    const hash = await invoke("hash_password", { senha });
    return { ...data, senha: hash };
}

function retornoUsuario(entityName, registro) {
    if (entityName !== "Usuario") return registro;
    const copia = { ...registro };
    delete copia.senha;
    return copia;
}

// ─── Modo manutenção (somente leitura) controlado pela TI ─────────────────────────
// Quando ativo, bloqueia gravações em todas as edições, exceto na edição TI
// e nas tabelas necessárias para abrir chamados e registrar auditoria.
let modoManutencaoSomenteLeitura = false;
const TABELAS_LIBERADAS_MANUTENCAO = new Set([
    "Auditoria",
    "ChamadoTI",
    "ChamadoTIInteracao",
    "NotificacaoFarmacia",
    "TILogOperacao",
    "ConfigTI",
]);

export function setModoManutencaoSomenteLeitura(ativo) {
    modoManutencaoSomenteLeitura = Boolean(ativo);
}

export function garantirEscritaPermitida(entityName) {
    if (!modoManutencaoSomenteLeitura) return;
    if (TABELAS_LIBERADAS_MANUTENCAO.has(entityName)) return;
    if (import.meta.env?.VITE_ZORION_EDITION === "ti") return;
    throw new Error(
        "Sistema em manutenção programada (somente leitura). Aguarde a liberação pela equipe de TI."
    );
}

const createEntityProxy = (entityName) => ({
    list: async (orderBy) => {
        const { ip, dbName, password } = getPgConfig();
        if (entityName === "Medicamento" && !hasSanitizedMedicamentos) {
            await sanitizeMedicamentosDb(ip, dbName, password);
        }
        if (entityName === "PrescricaoPaciente" && !hasSanitizedPrescricoes) {
            await sanitizePrescricoesDb(ip, dbName, password);
        }
        let query =
            entityName === "Usuario"
                ? `SELECT ${USUARIO_COLUNAS_SEGURAS} FROM "Usuario"`
                : `SELECT * FROM "${entityName}"`;

        const deletedColTables = ["Medicamento", "Lote", "MedicamentoEtiqueta", "Entrada", "Saida", "Emprestimo", "Fornecedor", "Ala", "Categoria", "InventarioItem", "Usuario", "PlantaoOcorrencia", "Visita"];
        if (deletedColTables.includes(entityName)) {
            query += ` WHERE deleted_at IS NULL`;
        }

        if (orderBy) {
            let orderClean = orderBy.replace(/[^a-zA-Z0-9_-]/g, "");
            if (orderClean === "-created_date" || orderClean === "created_date") {
                orderClean = orderClean.replace("created_date", "created_at");
            }

            const isDesc = orderClean.startsWith('-');
            const colName = isDesc ? orderClean.substring(1) : orderClean;
            query += ` ORDER BY "${colName}" ${isDesc ? 'DESC' : 'ASC'}`;
        }

        try {
            const data = await invoke("query_postgres", { ip, dbName, user: pgUser(), password, query });
            if (entityName === "Medicamento" && Array.isArray(data)) {
                return data.map(m => ({
                    ...m,
                    apresentacao: (m.apresentacao && m.apresentacao.trim()) ? m.apresentacao.trim() : "COMPRIMIDO"
                }));
            }
            if (entityName === "PrescricaoPaciente" && Array.isArray(data)) {
                return data.map(pr => ({
                    ...pr,
                    pacienteId: pr.pacienteId || pr.paciente_id || pr.pacienteid || "",
                    medicamentoId: pr.medicamentoId || pr.medicamento_id || pr.medicamentoid || "",
                    status: pr.status || "Ativa"
                }));
            }
            return data;
        } catch (e) {
            await autoEnsureTable(entityName);
            try {
                const retryData = await invoke("query_postgres", { ip, dbName, user: pgUser(), password, query });
                if (entityName === "Medicamento" && Array.isArray(retryData)) {
                    return retryData.map(m => ({
                        ...m,
                        apresentacao: (m.apresentacao && m.apresentacao.trim()) ? m.apresentacao.trim() : "COMPRIMIDO"
                    }));
                }
                if (entityName === "PrescricaoPaciente" && Array.isArray(retryData)) {
                    return retryData.map(pr => ({
                        ...pr,
                        pacienteId: pr.pacienteId || pr.paciente_id || pr.pacienteid || "",
                        medicamentoId: pr.medicamentoId || pr.medicamento_id || pr.medicamentoid || "",
                        status: pr.status || "Ativa"
                    }));
                }
                return retryData;
            } catch (retryErr) {
                console.error(`Erro ao listar ${entityName} do Postgres:`, retryErr, "Query:", query);
                throw retryErr;
            }
        }
    },

    filter: async (criteria = {}, orderBy) => {
      const entries = Object.entries(criteria || {}).filter(
        ([k, v]) => /^[a-zA-Z0-9_]+$/.test(k) && v !== undefined
      );
      const cols =
        entityName === "Usuario" ? USUARIO_COLUNAS_SEGURAS : "*";
      const where = [];
      const params = [];

      const deletedColTables = [
        "Medicamento", "Lote", "MedicamentoEtiqueta", "Entrada", "Saida",
        "Emprestimo", "Fornecedor", "Ala", "Categoria", "InventarioItem",
        "Usuario", "PlantaoOcorrencia", "Visita", "SeparacaoPaciente",
        "SeparacaoUnidade", "SeparacaoMovimentacao", "SeparacaoImpressao",
        "ChamadoTI", "ChamadoTIInteracao", "BaseConhecimentoTI",
      ];
      if (deletedColTables.includes(entityName)) {
        where.push(`"deleted_at" IS NULL`);
      }

      for (const [k, v] of entries) {
        if (v === null) {
          where.push(`"${k}" IS NULL`);
        } else {
          params.push(v);
          where.push(`"${k}" = $${params.length}`);
        }
      }

      let query = `SELECT ${cols} FROM "${entityName}"`;
      if (where.length > 0) query += ` WHERE ${where.join(" AND ")}`;

      if (orderBy) {
        let orderClean = String(orderBy).replace(/[^a-zA-Z0-9_-]/g, "");
        if (orderClean === "-created_date" || orderClean === "created_date") {
          orderClean = orderClean.replace("created_date", "created_at");
        }
        if (orderClean.startsWith("-")) {
          query += ` ORDER BY "${orderClean.slice(1)}" DESC`;
        } else if (orderClean) {
          query += ` ORDER BY "${orderClean}" ASC`;
        }
      }

      try {
        return (await invoke("query_postgres_params", { query, params })) || [];
      } catch (e) {
        if (!ehErroDeSchema(e)) throw e;
        await autoEnsureTable(entityName);
        return (await invoke("query_postgres_params", { query, params })) || [];
      }
    },

    get: async (id) => {
        const { ip, dbName, password } = getPgConfig();
        const safeId = String(id ?? "").replace(/'/g, "''");
        const query =
            entityName === "Usuario"
                ? `SELECT ${USUARIO_COLUNAS_SEGURAS} FROM "Usuario" WHERE "id" = '${safeId}'`
                : `SELECT * FROM "${entityName}" WHERE "id" = '${safeId}'`;
        try {
            const data = await invoke("query_postgres", { ip, dbName, user: pgUser(), password, query });
            if (data.length === 0) return null;
            const item = data[0];
            if (entityName === "Medicamento" && item) {
                return {
                    ...item,
                    apresentacao: (item.apresentacao && item.apresentacao.trim()) ? item.apresentacao.trim() : "COMPRIMIDO"
                };
            }
            if (entityName === "PrescricaoPaciente" && item) {
                return {
                    ...item,
                    pacienteId: item.pacienteId || item.paciente_id || item.pacienteid || "",
                    medicamentoId: item.medicamentoId || item.medicamento_id || item.medicamentoid || "",
                    status: item.status || "Ativa"
                };
            }
            return item;
        } catch (e) {
            await autoEnsureTable(entityName);
            const data = await invoke("query_postgres", { ip, dbName, user: pgUser(), password, query });
            if (data.length === 0) return null;
            const item = data[0];
            if (entityName === "Medicamento" && item) {
                return {
                    ...item,
                    apresentacao: (item.apresentacao && item.apresentacao.trim()) ? item.apresentacao.trim() : "COMPRIMIDO"
                };
            }
            if (entityName === "PrescricaoPaciente" && item) {
                return {
                    ...item,
                    pacienteId: item.pacienteId || item.paciente_id || item.pacienteid || "",
                    medicamentoId: item.medicamentoId || item.medicamento_id || item.medicamentoid || "",
                    status: item.status || "Ativa"
                };
            }
            return item;
        }
    },

    create: async (data) => {
        garantirEscritaPermitida(entityName);
        const { ip, dbName, password } = getPgConfig();
        const registro = { ...(await prepararDadosUsuario(entityName, data)) };
        if (!registro.id) registro.id = crypto.randomUUID();
        if (!registro.created_at) registro.created_at = new Date().toISOString();

        if (entityName === "Medicamento" && !String(registro.codigo_base || "").trim()) {
          try {
            const rows = await invoke("query_postgres_params", {
              query: `SELECT "codigo_base" FROM "Medicamento" WHERE "codigo_base" IS NOT NULL`,
              params: [],
            });
            const usados = new Set((rows || []).map((r) => String(r.codigo_base || "").trim()));
            for (let i = 0; i < 200; i += 1) {
              const cand = String(1000 + Math.floor(Math.random() * 9000));
              if (!usados.has(cand)) {
                registro.codigo_base = cand;
                break;
              }
            }
          } catch {
            registro.codigo_base = String(1000 + Math.floor(Math.random() * 9000));
          }
        }

        const cols = Object.keys(registro).map(k => `"${k}"`).join(", ");
        const vals = Object.values(registro).map(v => {
            if (v === null || v === undefined || v === "") return "NULL";
            if (typeof v === "boolean") return v ? "true" : "false";
            if (typeof v === "number") return v.toString();
            return `'${v.toString().replace(/'/g, "''")}'`;
        }).join(", ");

        const query = `INSERT INTO "${entityName}" (${cols}) VALUES (${vals}); NOTIFY table_change, '${entityName}'; NOTIFY app_update, '${entityName}';`;
        try {
            await invoke("execute_postgres", { ip, dbName, user: pgUser(), password, query });
            if (['Medicamento', 'Saida', 'Entrada', 'Emprestimo', 'Usuario', 'PrescricaoPaciente'].includes(entityName)) {
                await logAuditoria(entityName, 'Criar', registro.id, `Criação de registro`);
            }
            return retornoUsuario(entityName, registro);
        } catch (e) {
            // Só reaplica quando o problema é estrutura (coluna/tabela ausente).
            // Em erro de rede/timeout o INSERT pode ter sido gravado: repetir aqui
            // criava a segunda linha idêntica — uma das origens da duplicidade.
            if (!ehErroDeSchema(e)) {
                throw new Error(`${e} | QUERY: ${query}`);
            }
            await autoEnsureTable(entityName);
            try {
                await invoke("execute_postgres", { ip, dbName, user: pgUser(), password, query });
                if (['Medicamento', 'Saida', 'Entrada', 'Emprestimo', 'Usuario', 'PrescricaoPaciente'].includes(entityName)) {
                    await logAuditoria(entityName, 'Criar', registro.id, `Criação de registro`);
                }
                return retornoUsuario(entityName, registro);
            } catch (finalErr) {
                throw new Error(`${finalErr} | QUERY: ${query}`);
            }
        }
    },

    update: async (id, data) => {
        garantirEscritaPermitida(entityName);
        const { ip, dbName, password } = getPgConfig();
        const registro = await prepararDadosUsuario(entityName, data);

        const updates = Object.keys(registro).filter(k => k !== "id").map(k => {
            let v = registro[k];
            let valStr;
            if (v === null || v === undefined || v === "") valStr = "NULL";
            else if (typeof v === "boolean") valStr = v ? "true" : "false";
            else if (typeof v === "number") valStr = v.toString();
            else valStr = `'${v.toString().replace(/'/g, "''")}'`;
            return `"${k}" = ${valStr}`;
        }).join(", ");

        if (!updates) return retornoUsuario(entityName, registro);

        const query = `UPDATE "${entityName}" SET ${updates} WHERE "id" = '${id}'; NOTIFY table_change, '${entityName}'; NOTIFY app_update, '${entityName}';`;
        try {
            await invoke("execute_postgres", { ip, dbName, user: pgUser(), password, query });
            if (['Medicamento', 'Saida', 'Entrada', 'Emprestimo', 'Usuario', 'PrescricaoPaciente'].includes(entityName)) {
                await logAuditoria(entityName, 'Atualizar', id, registro);
            }
            return retornoUsuario(entityName, registro);
        } catch (e) {
            // Só reaplica quando o problema é estrutura (coluna/tabela ausente).
            // Em erro de rede/timeout o INSERT pode ter sido gravado: repetir aqui
            // criava a segunda linha idêntica — uma das origens da duplicidade.
            if (!ehErroDeSchema(e)) {
                throw new Error(`${e} | QUERY: ${query}`);
            }
            await autoEnsureTable(entityName);
            try {
                await invoke("execute_postgres", { ip, dbName, user: pgUser(), password, query });
                if (['Medicamento', 'Saida', 'Entrada', 'Emprestimo', 'Usuario', 'PrescricaoPaciente'].includes(entityName)) {
                    await logAuditoria(entityName, 'Atualizar', id, registro);
                }
                return retornoUsuario(entityName, registro);
            } catch (finalErr) {
                throw new Error(`${finalErr} | QUERY: ${query}`);
            }
        }
    },

    delete: async (id) => {
        garantirEscritaPermitida(entityName);
        const { ip, dbName, password } = getPgConfig();

        const deletedColTables = ["Medicamento", "Lote", "Entrada", "Saida", "Emprestimo", "Fornecedor", "Ala", "Categoria", "InventarioItem", "Usuario"];

        let query;
        if (deletedColTables.includes(entityName)) {
            if (entityName === "Medicamento") {
                // Soft delete Medicamento and cascade to Lote, InventarioItem, Saida, Entrada, Emprestimo
                const queries = [
                    // Saida/Entrada NAO sao apagadas: o historico de movimentacao
                    // tem de sobreviver a exclusao do cadastro.
                    `UPDATE "InventarioItem" SET deleted_at = CURRENT_TIMESTAMP WHERE medicamento_id = '${id}'`,
                    `UPDATE "Lote" SET deleted_at = CURRENT_TIMESTAMP WHERE medicamento_id = '${id}'`,
                    `UPDATE "Medicamento" SET deleted_at = CURRENT_TIMESTAMP WHERE "id" = '${id}'`
                ];
                for (let q of queries) {
                    try { await invoke("execute_postgres", { ip, dbName, user: pgUser(), password, query: q }); } catch (e) { }
                }
                await logAuditoria(entityName, 'Excluir', id, `Exclusão em cascata do Medicamento`);
                return;
            } else if (entityName === "Lote") {
                // Soft delete Lote and cascade
                const queries = [
                    // Mantem Saida/Entrada: o historico fica visivel mesmo com o lote excluido.
                    `UPDATE "InventarioItem" SET deleted_at = CURRENT_TIMESTAMP WHERE lote_id = '${id}'`,
                    `UPDATE "Lote" SET deleted_at = CURRENT_TIMESTAMP WHERE "id" = '${id}'`
                ];
                for (let q of queries) {
                    try { await invoke("execute_postgres", { ip, dbName, user: pgUser(), password, query: q }); } catch (e) { }
                }
                await logAuditoria(entityName, 'Excluir', id, `Exclusão em cascata do Lote`);
                return;
            } else {
                query = `UPDATE "${entityName}" SET deleted_at = CURRENT_TIMESTAMP WHERE "id" = '${id}'`;
            }
        } else {
            query = `DELETE FROM "${entityName}" WHERE "id" = '${id}'`;
        }

        try {
            await invoke("execute_postgres", { ip, dbName, user: pgUser(), password, query });
            if (['Medicamento', 'Saida', 'Entrada', 'Emprestimo', 'Usuario', 'PrescricaoPaciente'].includes(entityName)) {
                await logAuditoria(entityName, 'Excluir', id, `Registro excluído com sucesso`);
            }
            return id;
        } catch (e) {
            // Só reaplica quando o problema é estrutura (coluna/tabela ausente).
            // Em erro de rede/timeout o INSERT pode ter sido gravado: repetir aqui
            // criava a segunda linha idêntica — uma das origens da duplicidade.
            if (!ehErroDeSchema(e)) {
                throw new Error(`${e} | QUERY: ${query}`);
            }
            await autoEnsureTable(entityName);
            try {
                await invoke("execute_postgres", { ip, dbName, user: pgUser(), password, query });
                if (['Medicamento', 'Saida', 'Entrada', 'Emprestimo', 'Usuario', 'PrescricaoPaciente'].includes(entityName)) {
                    await logAuditoria(entityName, 'Excluir', id, `Registro excluído com sucesso`);
                }
                return id;
            } catch (finalErr) {
                throw new Error(`${finalErr} | QUERY: ${query}`);
            }
        }
    },
});

// ─── Exportações ──────────────────────────────────────────────────────────────

export async function registrarAuditoria(acao, entidade, entidadeId, detalhes) {
    try {
        const user = JSON.parse(localStorage.getItem("pharma_user") || "null");
        const userName = user ? (user.nome || user.login || "Sistema") : "Sistema";
        const auditId = crypto.randomUUID();
        const now = new Date().toISOString();
        const safeDetalhes =
            typeof detalhes === "object" ? serializarDetalhes(detalhes) : detalhes || "";

        if (!isConfigured()) return;
        await autoEnsureTable("Auditoria");
        await invoke("execute_postgres_params", {
            query: `INSERT INTO "Auditoria" ("id", "acao", "entidade", "entidade_id", "detalhes", "usuario", "data_hora", "created_at")
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            params: [
                auditId,
                acao,
                entidade,
                entidadeId || "",
                safeDetalhes,
                userName,
                now,
                now,
            ],
        });
    } catch (e) {
        console.warn("[db.js] Falha ao registrar auditoria:", e);
    }
}

export function buildInsertSql(entityName, data) {
    const item = { ...data };
    if (!item.id) item.id = crypto.randomUUID();
    if (!item.created_at) item.created_at = new Date().toISOString();

    const cols = Object.keys(item).map(k => `"${k}"`).join(", ");
    const vals = Object.values(item).map(v => {
        if (v === null || v === undefined || v === "") return "NULL";
        if (typeof v === "boolean") return v ? "true" : "false";
        if (typeof v === "number") return v.toString();
        return `'${String(v).replace(/'/g, "''")}'`;
    }).join(", ");

    return `INSERT INTO "${entityName}" (${cols}) VALUES (${vals});`;
}

export function buildUpdateSql(entityName, id, data) {
    const updates = Object.keys(data).filter(k => k !== "id").map(k => {
        const v = data[k];
        let valStr;
        if (v === null || v === undefined || v === "") valStr = "NULL";
        else if (typeof v === "boolean") valStr = v ? "true" : "false";
        else if (typeof v === "number") valStr = v.toString();
        else valStr = `'${String(v).replace(/'/g, "''")}'`;
        return `"${k}" = ${valStr}`;
    }).join(", ");

    if (!updates) return "";
    return `UPDATE "${entityName}" SET ${updates} WHERE "id" = '${id}';`;
}

export async function batchExecuteSql(statements = [], { auditAction = null, auditEntity = "Saida", auditDetails = "" } = {}) {
    const { ip, dbName, password } = getPgConfig();
    if (!ip || !dbName) throw new Error("Postgres não configurado.");

    const validStmts = statements
        .map(s => (typeof s === "string" ? s.trim() : ""))
        .filter(s => s.length > 0 && s !== ";");

    if (validStmts.length === 0) return 0;

    // Se houver auditoria consolidada para o lote inteiro
    if (auditAction) {
        try {
            const user = JSON.parse(localStorage.getItem("pharma_user") || "null");
            const userName = user ? (user.nome || user.login || "Sistema") : "Sistema";
            const auditId = crypto.randomUUID();
            const now = new Date().toISOString();
            const safeDetails = String(auditDetails || "").replace(/'/g, "''");
            validStmts.push(
                `INSERT INTO "Auditoria" ("id", "acao", "entidade", "entidade_id", "detalhes", "usuario", "data_hora", "created_at") VALUES ('${auditId}', '${auditAction}', '${auditEntity}', '', '${safeDetails}', '${userName}', '${now}', '${now}');`
            );
        } catch (e) {
            console.warn("[db.js] Erro ao anexar auditoria ao lote:", e);
        }
    }

    // Notificações únicas de sincronização no final da transação
    validStmts.push(`NOTIFY table_change, '${auditEntity || "Saida"}';`);
    validStmts.push(`NOTIFY app_update, '${auditEntity || "Saida"}';`);

    const fullTransaction = `BEGIN;\n${validStmts.map(s => s.endsWith(";") ? s : `${s};`).join("\n")}\nCOMMIT;`;

    try {
        return await invoke("execute_postgres", { ip, dbName, user: pgUser(), password, query: fullTransaction });
    } catch (err) {
        console.warn("[db.js] Falha na transação batch. Assegurando estrutura de colunas e reexecutando...", err);
        const tabelas = ["Saida", "Medicamento", "Lote", "Paciente", "PrescricaoPaciente", "Auditoria", "TransferenciaPendente", "PedidoSatelite"];
        for (const tbl of tabelas) {
            if (fullTransaction.includes(`"${tbl}"`)) {
                try {
                    await autoEnsureTable(tbl);
                } catch (tableErr) {
                    console.warn(`[db.js] Falha ao verificar tabela ${tbl}:`, tableErr);
                }
            }
        }
        // Tenta reexecutar após garantir todas as colunas
        return await invoke("execute_postgres", { ip, dbName, user: pgUser(), password, query: fullTransaction });
    }
}

export async function executeRawSql(query) {
    const { ip, dbName, password } = getPgConfig();
    if (!ip || !dbName) throw new Error("Postgres não configurado.");
    return await invoke("execute_postgres", { ip, dbName, user: pgUser(), password, query });
}

export const db = {
    executeRaw: executeRawSql,
    batchExecute: batchExecuteSql,
    ensureTables: ensureAllCoreTables,
    buildInsertSql,
    buildUpdateSql,
    logAction: registrarAuditoria,
    entities: {
        Medicamento: createEntityProxy("Medicamento"),
        Lote: createEntityProxy("Lote"),
        MedicamentoEtiqueta: createEntityProxy("MedicamentoEtiqueta"),
        Entrada: createEntityProxy("Entrada"),
        Saida: createEntityProxy("Saida"),
        Fornecedor: createEntityProxy("Fornecedor"),
        Ala: createEntityProxy("Ala"),
        Emprestimo: createEntityProxy("Emprestimo"),
        Categoria: createEntityProxy("Categoria"),
        Inventario: createEntityProxy("Inventario"),
        InventarioItem: createEntityProxy("InventarioItem"),
        Config: createEntityProxy("Config"),
        CarrinhoPadronizacao: createEntityProxy("CarrinhoPadronizacao"),
        CarrinhoEstoqueCentral: createEntityProxy("CarrinhoEstoqueCentral"),
        CarrinhoEstoqueFisico: createEntityProxy("CarrinhoEstoqueFisico"),
        CarrinhoMovimentacao: createEntityProxy("CarrinhoMovimentacao"),
        Paciente: createEntityProxy("Paciente"),
        PrescricaoPaciente: createEntityProxy("PrescricaoPaciente"),
        PrescricaoCiclo: createEntityProxy("PrescricaoCiclo"),
        PrescricaoEvento: createEntityProxy("PrescricaoEvento"),
        Auditoria: createEntityProxy("Auditoria"),
        TransferenciaPendente: createEntityProxy("TransferenciaPendente"),
        PedidoSatelite: createEntityProxy("PedidoSatelite"),
        Usuario: createEntityProxy("Usuario"),
        GavetaPaciente: createEntityProxy("GavetaPaciente"),
        Visita: createEntityProxy("Visita"),
        NotificacaoFarmacia: createEntityProxy("NotificacaoFarmacia"),
        HistoricoSeparacaoConsolidada: createEntityProxy("HistoricoSeparacaoConsolidada"),
        Escala: createEntityProxy("Escala"),
        EscalaItem: createEntityProxy("EscalaItem"),
        EnfermagemChecagem: createEntityProxy("EnfermagemChecagem"),
        EnfermagemSinalVital: createEntityProxy("EnfermagemSinalVital"),
        EnfermagemBalancoHidrico: createEntityProxy("EnfermagemBalancoHidrico"),
        EnfermagemPrescricaoCuidado: createEntityProxy("EnfermagemPrescricaoCuidado"),
        EnfermagemChecagemCuidado: createEntityProxy("EnfermagemChecagemCuidado"),
        EnfermagemAnotacao: createEntityProxy("EnfermagemAnotacao"),
        EnfermagemPassagemPlantao: createEntityProxy("EnfermagemPassagemPlantao"),
        TOEncaminhamento: createEntityProxy("TOEncaminhamento"),
        TOAvaliacao: createEntityProxy("TOAvaliacao"),
        TOEscala: createEntityProxy("TOEscala"),
        TOEscalaResultado: createEntityProxy("TOEscalaResultado"),
        TOPlanoTerapeutico: createEntityProxy("TOPlanoTerapeutico"),
        TOMeta: createEntityProxy("TOMeta"),
        TOAgendamento: createEntityProxy("TOAgendamento"),
        TOSessao: createEntityProxy("TOSessao"),
        TOEvolucao: createEntityProxy("TOEvolucao"),
        TOGrupo: createEntityProxy("TOGrupo"),
        TOGrupoSessao: createEntityProxy("TOGrupoSessao"),
        TOPrescencaGrupo: createEntityProxy("TOPresencaGrupo"),
        TOVisitaDomiciliar: createEntityProxy("TOVisitaDomiciliar"),
        TOAdaptacao: createEntityProxy("TOAdaptacao"),
        TOPlanoAlta: createEntityProxy("TOPlanoAlta"),
        TOAnexo: createEntityProxy("TOAnexo"),
        SSEstudoSocial: createEntityProxy("SSEstudoSocial"),
        SSAtendimento: createEntityProxy("SSAtendimento"),
        SSVisita: createEntityProxy("SSVisita"),
        SSEncaminhamento: createEntityProxy("SSEncaminhamento"),
        SSBeneficio: createEntityProxy("SSBeneficio"),
        SSAlta: createEntityProxy("SSAlta"),
        NIRSolicitacao: createEntityProxy("NIRSolicitacao"),
        NIRFila: createEntityProxy("NIRFila"),
        NIRTransferencia: createEntityProxy("NIRTransferencia"),
        NIRAlta: createEntityProxy("NIRAlta"),
        NIRBloqueio: createEntityProxy("NIRBloqueio"),
        NIRRegulacaoExterna: createEntityProxy("NIRRegulacaoExterna"),
        RecepcaoAtendimento: createEntityProxy("RecepcaoAtendimento"),
        AlertaRiscoPaciente: createEntityProxy("AlertaRiscoPaciente"),
        ProtocoloContencao: createEntityProxy("ProtocoloContencao"),
        TermoPertences: createEntityProxy("TermoPertences"),
        RestricaoVisita: createEntityProxy("RestricaoVisita"),
        AgendaInternacao: createEntityProxy("AgendaInternacao"),
        ChamadoTI: createEntityProxy("ChamadoTI"),
        ChamadoTIInteracao: createEntityProxy("ChamadoTIInteracao"),
        BaseConhecimentoTI: createEntityProxy("BaseConhecimentoTI"),
        TILogOperacao: createEntityProxy("TILogOperacao"),
        ConfigTI: createEntityProxy("ConfigTI"),
        SeparacaoPaciente: createEntityProxy("SeparacaoPaciente"),
        SeparacaoUnidade: createEntityProxy("SeparacaoUnidade"),
        SeparacaoMovimentacao: createEntityProxy("SeparacaoMovimentacao"),
        SeparacaoImpressao: createEntityProxy("SeparacaoImpressao")
    }
};

export const PacienteService = {
    update: (id, data) => db.entities.Paciente.update(id, data),
    get: (id) => db.entities.Paciente.get(id),
    list: (opts) => db.entities.Paciente.list(opts)
};

export const AlaService = {
    list: () => db.entities.Ala.list()
};

export const PrescricaoService = {
    suspend: (id, motivo) => {
        // Data LOCAL: `toISOString()` é UTC e, em UTC-3, depois das 21h
        // encerrava a prescrição com o dia seguinte.
        const agora = new Date();
        const todayStr = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}-${String(agora.getDate()).padStart(2, "0")}`;
        const nowIso = new Date().toISOString();
        return db.entities.PrescricaoPaciente.update(id, {
            status: "Suspensa",
            observacoes: motivo,
            data_suspensao: nowIso,
            dataFim: todayStr,
        });
    },
    update: (id, data) => db.entities.PrescricaoPaciente.update(id, data),
    list: (opts) => db.entities.PrescricaoPaciente.list(opts)
};

export const VisitaService = {
    list: async ({ pacienteId } = {}) => {
        try {
            if (pacienteId) {
                const res = await db.entities.Visita.filter({ pacienteId });
                if (res && res.length) return res;
            }
            const all = await db.entities.Visita.list();
            return pacienteId ? all.filter(v => v.pacienteId === pacienteId || v.paciente_id === pacienteId) : all;
        } catch {
            return [];
        }
    }
};
