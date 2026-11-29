-- ============================================================================
-- ZORION v2 — Terapia Ocupacional
-- Migração idempotente. Execute como superusuário (postgres).
-- ============================================================================

-- 0. CREFITO no cadastro do profissional
ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "crefito" TEXT;

-- 1. Encaminhamentos
CREATE TABLE IF NOT EXISTS "TOEncaminhamento" (
    "id" TEXT PRIMARY KEY,
    "paciente_id" TEXT NOT NULL,
    "paciente_nome" TEXT,
    "prontuario" TEXT,
    "ala_nome" TEXT,
    "leito" TEXT,
    "origem" TEXT,
    "destino" TEXT,
    "motivo" TEXT NOT NULL,
    "prioridade" TEXT DEFAULT 'Normal',
    "status" TEXT DEFAULT 'Pendente',
    "data" TEXT NOT NULL,
    "retorno" TEXT,
    "profissional" TEXT,
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

-- 2. Avaliação inicial
CREATE TABLE IF NOT EXISTS "TOAvaliacao" (
    "id" TEXT PRIMARY KEY,
    "paciente_id" TEXT NOT NULL,
    "tipo" TEXT DEFAULT 'Inicial',
    "data" TEXT NOT NULL,
    "queixa" TEXT,
    "historia_ocupacional" TEXT,
    "contexto_familiar" TEXT,
    "moradia" TEXT,
    "renda" TEXT,
    "trabalho" TEXT,
    "estudo" TEXT,
    "lazer" TEXT,
    "espiritualidade" TEXT,
    "avd" TEXT,
    "aivd" TEXT,
    "cognicao" TEXT,
    "sensorial" TEXT,
    "motor" TEXT,
    "social" TEXT,
    "riscos" TEXT,
    "hipoteses" TEXT,
    "encaminhamentos" TEXT,
    "profissional_id" TEXT,
    "profissional_nome" TEXT,
    "profissional_crefito" TEXT,
    "status" TEXT DEFAULT 'Concluída',
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

-- 3. Escalas
CREATE TABLE IF NOT EXISTS "TOEscala" (
    "id" TEXT PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "categoria" TEXT,
    "descricao" TEXT,
    "versao" TEXT,
    "ativo" BOOLEAN DEFAULT true,
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

CREATE TABLE IF NOT EXISTS "TOEscalaResultado" (
    "id" TEXT PRIMARY KEY,
    "paciente_id" TEXT NOT NULL,
    "avaliacao_id" TEXT,
    "instrumento" TEXT NOT NULL,
    "versao" TEXT,
    "data" TEXT NOT NULL,
    "escore" TEXT,
    "interpretacao" TEXT,
    "conduta" TEXT,
    "anexo" TEXT,
    "profissional" TEXT,
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

-- 4. Plano terapêutico e metas
CREATE TABLE IF NOT EXISTS "TOPlanoTerapeutico" (
    "id" TEXT PRIMARY KEY,
    "paciente_id" TEXT NOT NULL,
    "avaliacao_id" TEXT,
    "data_inicio" TEXT NOT NULL,
    "data_fim" TEXT,
    "frequencia" TEXT,
    "objetivos" TEXT,
    "status" TEXT DEFAULT 'Ativo',
    "profissional" TEXT,
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

CREATE TABLE IF NOT EXISTS "TOMeta" (
    "id" TEXT PRIMARY KEY,
    "plano_id" TEXT NOT NULL,
    "paciente_id" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "indicador" TEXT,
    "linha_base" TEXT,
    "meta" TEXT,
    "prazo" TEXT,
    "progresso" INTEGER DEFAULT 0,
    "status" TEXT DEFAULT 'Não iniciada',
    "revisao" TEXT,
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

-- 5. Agenda e atendimentos
CREATE TABLE IF NOT EXISTS "TOAgendamento" (
    "id" TEXT PRIMARY KEY,
    "paciente_id" TEXT NOT NULL,
    "tipo" TEXT DEFAULT 'Individual',
    "data_hora" TEXT NOT NULL,
    "duracao" INTEGER DEFAULT 50,
    "profissional" TEXT,
    "status" TEXT DEFAULT 'Agendado',
    "observacoes" TEXT,
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

CREATE TABLE IF NOT EXISTS "TOSessao" (
    "id" TEXT PRIMARY KEY,
    "paciente_id" TEXT NOT NULL,
    "plano_id" TEXT,
    "tipo" TEXT DEFAULT 'Individual',
    "modalidade" TEXT,
    "data" TEXT NOT NULL,
    "duracao" INTEGER,
    "objetivo" TEXT,
    "atividade" TEXT,
    "resposta" TEXT,
    "evolucao" TEXT,
    "proximos_passos" TEXT,
    "profissional" TEXT,
    "status" TEXT DEFAULT 'Realizado',
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

CREATE TABLE IF NOT EXISTS "TOEvolucao" (
    "id" TEXT PRIMARY KEY,
    "paciente_id" TEXT NOT NULL,
    "sessao_id" TEXT,
    "texto" TEXT NOT NULL,
    "profissional" TEXT,
    "data_hora" TEXT NOT NULL,
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

-- 6. Grupos
CREATE TABLE IF NOT EXISTS "TOGrupo" (
    "id" TEXT PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "tema" TEXT,
    "publico" TEXT,
    "vagas" INTEGER,
    "frequencia" TEXT,
    "facilitadores" TEXT,
    "status" TEXT DEFAULT 'Ativo',
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

CREATE TABLE IF NOT EXISTS "TOGrupoSessao" (
    "id" TEXT PRIMARY KEY,
    "grupo_id" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "tema" TEXT,
    "evolucao" TEXT,
    "profissional" TEXT,
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

CREATE TABLE IF NOT EXISTS "TOPresencaGrupo" (
    "id" TEXT PRIMARY KEY,
    "grupo_sessao_id" TEXT NOT NULL,
    "paciente_id" TEXT NOT NULL,
    "paciente_nome" TEXT,
    "presente" BOOLEAN DEFAULT false,
    "justificativa" TEXT,
    "created_at" TEXT NOT NULL
);

-- 7. Visita domiciliar
CREATE TABLE IF NOT EXISTS "TOVisitaDomiciliar" (
    "id" TEXT PRIMARY KEY,
    "paciente_id" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "contexto" TEXT,
    "barreiras" TEXT,
    "riscos" TEXT,
    "adaptacoes" TEXT,
    "orientacoes" TEXT,
    "participantes" TEXT,
    "profissional" TEXT,
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

-- 8. Adaptações e tecnologia assistiva
CREATE TABLE IF NOT EXISTS "TOAdaptacao" (
    "id" TEXT PRIMARY KEY,
    "paciente_id" TEXT NOT NULL,
    "tipo" TEXT,
    "ambiente" TEXT,
    "descricao" TEXT NOT NULL,
    "prioridade" TEXT DEFAULT 'Normal',
    "status" TEXT DEFAULT 'Avaliada',
    "custo" NUMERIC,
    "fornecedor" TEXT,
    "previsao" TEXT,
    "entrega" TEXT,
    "responsavel" TEXT,
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

-- 9. Alta e continuidade
CREATE TABLE IF NOT EXISTS "TOPlanoAlta" (
    "id" TEXT PRIMARY KEY,
    "paciente_id" TEXT NOT NULL,
    "data_prevista" TEXT NOT NULL,
    "resumo" TEXT,
    "metas_alcancadas" TEXT,
    "metas_pendentes" TEXT,
    "rede" TEXT,
    "orientacoes" TEXT,
    "plano_crise" TEXT,
    "status" TEXT DEFAULT 'Em preparação',
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

-- 10. Anexos
CREATE TABLE IF NOT EXISTS "TOAnexo" (
    "id" TEXT PRIMARY KEY,
    "paciente_id" TEXT NOT NULL,
    "tipo" TEXT,
    "nome" TEXT NOT NULL,
    "caminho" TEXT,
    "consentimento" BOOLEAN DEFAULT false,
    "profissional" TEXT,
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

-- 11. Índices
CREATE INDEX IF NOT EXISTS "idx_to_encaminhamento_paciente" ON "TOEncaminhamento" ("paciente_id", "data");
CREATE INDEX IF NOT EXISTS "idx_to_avaliacao_paciente" ON "TOAvaliacao" ("paciente_id", "data");
CREATE INDEX IF NOT EXISTS "idx_to_escala_resultado_paciente" ON "TOEscalaResultado" ("paciente_id", "data");
CREATE INDEX IF NOT EXISTS "idx_to_plano_paciente" ON "TOPlanoTerapeutico" ("paciente_id", "status");
CREATE INDEX IF NOT EXISTS "idx_to_meta_plano" ON "TOMeta" ("plano_id", "prazo");
CREATE INDEX IF NOT EXISTS "idx_to_agendamento_data" ON "TOAgendamento" ("data_hora", "status");
CREATE INDEX IF NOT EXISTS "idx_to_sessao_paciente" ON "TOSessao" ("paciente_id", "data");
CREATE INDEX IF NOT EXISTS "idx_to_grupo_sessao" ON "TOGrupoSessao" ("grupo_id", "data");
CREATE INDEX IF NOT EXISTS "idx_to_presenca_sessao" ON "TOPresencaGrupo" ("grupo_sessao_id");
CREATE INDEX IF NOT EXISTS "idx_to_visita_paciente" ON "TOVisitaDomiciliar" ("paciente_id", "data");
CREATE INDEX IF NOT EXISTS "idx_to_adaptacao_paciente" ON "TOAdaptacao" ("paciente_id", "status");
CREATE INDEX IF NOT EXISTS "idx_to_alta_paciente" ON "TOPlanoAlta" ("paciente_id", "data_prevista");

-- 12. Permissões
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_to') THEN
    CREATE ROLE zorion_to LOGIN PASSWORD 'TROQUE_SENHA_TO';
  END IF;
END $$;

DO $$
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO zorion_to', current_database());
END $$;

GRANT USAGE ON SCHEMA public TO zorion_to;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO zorion_to;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_to;

GRANT INSERT, UPDATE, DELETE ON
  "TOEncaminhamento",
  "TOAvaliacao",
  "TOEscala",
  "TOEscalaResultado",
  "TOPlanoTerapeutico",
  "TOMeta",
  "TOAgendamento",
  "TOSessao",
  "TOEvolucao",
  "TOGrupo",
  "TOGrupoSessao",
  "TOPresencaGrupo",
  "TOVisitaDomiciliar",
  "TOAdaptacao",
  "TOPlanoAlta",
  "TOAnexo"
  TO zorion_to;

GRANT INSERT ON "Auditoria" TO zorion_to;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_to;

REVOKE INSERT, UPDATE, DELETE ON
  "Medicamento", "Lote", "Entrada", "Saida", "Inventario", "InventarioItem",
  "PrescricaoPaciente", "NotificacaoFarmacia", "Usuario", "Paciente"
  FROM zorion_to;

-- 12.1 Leitura para o prontuário médico e enfermagem
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_medico') THEN
    EXECUTE 'GRANT SELECT ON "TOAvaliacao", "TOEscalaResultado", "TOPlanoTerapeutico", "TOMeta", "TOSessao", "TOAdaptacao", "TOPlanoAlta" TO zorion_medico';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_enfermagem') THEN
    EXECUTE 'GRANT SELECT ON "TOAvaliacao", "TOMeta", "TOSessao", "TOAdaptacao", "TOPlanoAlta" TO zorion_enfermagem';
  END IF;
END $$;

-- 13. Conferência
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name LIKE 'TO%'
ORDER BY table_name;
