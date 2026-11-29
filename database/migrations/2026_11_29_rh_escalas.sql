-- ============================================================================
-- ZORION v2 — RH completo: dados de funcionário e escalas
-- Migração idempotente. Execute como superusuário (postgres).
-- ============================================================================

-- 1. Dados complementares do funcionário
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

-- 2. Escalas
CREATE TABLE IF NOT EXISTS "Escala" (
    "id" TEXT PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "equipe" TEXT NOT NULL,
    "setor" TEXT,
    "data_inicio" TEXT NOT NULL,
    "data_fim" TEXT NOT NULL,
    "turno_padrao" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Publicada',
    "observacoes" TEXT,
    "criado_por_id" TEXT,
    "criado_por_nome" TEXT,
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

CREATE TABLE IF NOT EXISTS "EscalaItem" (
    "id" TEXT PRIMARY KEY,
    "escala_id" TEXT NOT NULL,
    "funcionario_id" TEXT NOT NULL,
    "funcionario_nome" TEXT,
    "data" TEXT NOT NULL,
    "turno" TEXT NOT NULL,
    "hora_inicio" TEXT,
    "hora_fim" TEXT,
    "funcao" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Ativo',
    "observacoes" TEXT,
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

CREATE INDEX IF NOT EXISTS "idx_escala_periodo"
    ON "Escala" ("equipe", "data_inicio", "data_fim");

CREATE INDEX IF NOT EXISTS "idx_escala_item_escala"
    ON "EscalaItem" ("escala_id", "data");

CREATE INDEX IF NOT EXISTS "idx_escala_item_funcionario"
    ON "EscalaItem" ("funcionario_id", "data");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_escala_item_funcionario_dia"
    ON "EscalaItem" ("escala_id", "funcionario_id", "data")
    WHERE "deleted_at" IS NULL;

-- 3. Permissões
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_rh') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON "Escala" TO zorion_rh';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON "EscalaItem" TO zorion_rh';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_medico') THEN
    EXECUTE 'GRANT SELECT ON "Escala" TO zorion_medico';
    EXECUTE 'GRANT SELECT ON "EscalaItem" TO zorion_medico';
  END IF;
END $$;

-- 4. Conferência
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('Escala', 'EscalaItem')
ORDER BY table_name;
