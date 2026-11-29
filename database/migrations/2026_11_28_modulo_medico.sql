-- ============================================================================
-- ZORION v2 — Módulo Médico
-- Migração idempotente: ciclos de dispensação, eventos e colunas clínicas.
-- Execute como superusuário (postgres) no banco do ZORION.
-- ============================================================================

-- 1. Ciclos de dispensação (decisão da Farmácia Satélite)
CREATE TABLE IF NOT EXISTS "PrescricaoCiclo" (
    "id" TEXT PRIMARY KEY,
    "prescricao_id" TEXT NOT NULL,
    "paciente_id" TEXT NOT NULL,
    "tipo" TEXT NOT NULL DEFAULT 'padrao_8',
    "dias" INTEGER NOT NULL,
    "data_inicio" TEXT NOT NULL,
    "data_fim" TEXT NOT NULL,
    "quantidade_planejada" NUMERIC(14,3) NOT NULL DEFAULT 0,
    "quantidade_dispensada" NUMERIC(14,3) NOT NULL DEFAULT 0,
    "unidade" TEXT,
    "status" TEXT NOT NULL DEFAULT 'planejado',
    "justificativa" TEXT,
    "criado_por_id" TEXT,
    "criado_por_nome" TEXT,
    "criado_por_perfil" TEXT,
    "dispensado_por_id" TEXT,
    "dispensado_por_nome" TEXT,
    "dispensado_em" TEXT,
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

CREATE INDEX IF NOT EXISTS "idx_ciclo_prescricao"
    ON "PrescricaoCiclo" ("prescricao_id", "data_inicio");

CREATE INDEX IF NOT EXISTS "idx_ciclo_paciente"
    ON "PrescricaoCiclo" ("paciente_id", "data_fim");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_ciclo_ativo_por_prescricao"
    ON "PrescricaoCiclo" ("prescricao_id")
    WHERE "status" IN ('planejado', 'parcial') AND "deleted_at" IS NULL;

-- 2. Eventos da prescrição (trilha clínica)
CREATE TABLE IF NOT EXISTS "PrescricaoEvento" (
    "id" TEXT PRIMARY KEY,
    "prescricao_id" TEXT NOT NULL,
    "paciente_id" TEXT,
    "tipo" TEXT NOT NULL,
    "campos_alterados" TEXT,
    "valor_anterior" TEXT,
    "valor_novo" TEXT,
    "motivo" TEXT,
    "usuario_id" TEXT,
    "usuario_nome" TEXT,
    "usuario_perfil" TEXT,
    "created_at" TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_evento_prescricao"
    ON "PrescricaoEvento" ("prescricao_id", "created_at");

-- 3. Colunas novas na prescrição
ALTER TABLE "PrescricaoPaciente"
    ADD COLUMN IF NOT EXISTS "dose_por_horario" TEXT;

ALTER TABLE "PrescricaoPaciente"
    ADD COLUMN IF NOT EXISTS "unidade_medida" TEXT DEFAULT 'comprimido';

ALTER TABLE "PrescricaoPaciente"
    ADD COLUMN IF NOT EXISTS "prescricao_anterior_id" TEXT;

ALTER TABLE "PrescricaoPaciente"
    ADD COLUMN IF NOT EXISTS "cobertura_ate" TEXT;

ALTER TABLE "PrescricaoPaciente"
    ADD COLUMN IF NOT EXISTS "tipo_receita" TEXT DEFAULT 'comum';

ALTER TABLE "PrescricaoPaciente"
    ADD COLUMN IF NOT EXISTS "validade_receita" TEXT;

ALTER TABLE "PrescricaoPaciente"
    ADD COLUMN IF NOT EXISTS "prescrito_por_id" TEXT;

ALTER TABLE "Paciente"
    ADD COLUMN IF NOT EXISTS "diagnostico" TEXT;

ALTER TABLE "Paciente"
    ADD COLUMN IF NOT EXISTS "alergias" TEXT;

-- 4. Permissões
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_medico') THEN
    EXECUTE 'GRANT SELECT ON "PrescricaoCiclo" TO zorion_medico';
    EXECUTE 'GRANT UPDATE ("status", "justificativa") ON "PrescricaoCiclo" TO zorion_medico';
    EXECUTE 'GRANT INSERT ON "PrescricaoEvento" TO zorion_medico';
    EXECUTE 'GRANT SELECT ON "PrescricaoEvento" TO zorion_medico';
    EXECUTE 'GRANT UPDATE ("diagnostico", "alergias", "observacoes") ON "Paciente" TO zorion_medico';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_satelite') THEN
    EXECUTE 'GRANT INSERT, UPDATE ON "PrescricaoCiclo" TO zorion_satelite';
    EXECUTE 'GRANT INSERT ON "PrescricaoEvento" TO zorion_satelite';
    EXECUTE 'GRANT SELECT ON "PrescricaoEvento" TO zorion_satelite';

    -- A Satélite mantém apenas a escrita operacional de cobertura.
    EXECUTE 'REVOKE INSERT, UPDATE, DELETE ON "PrescricaoPaciente" FROM zorion_satelite';
    EXECUTE 'GRANT UPDATE (
      "coberto_ate",
      "ultimo_lote_dias",
      "data_ultima_dispensacao",
      "dose_diaria_dispensada",
      "quantidade_ultimo_lote",
      "data_ultimo_frasco",
      "data_proximo_frasco",
      "cobertura_ate",
      "status",
      "dataFim",
      "data_suspensao",
      "alaNome",
      "leito",
      "observacoes"
    ) ON "PrescricaoPaciente" TO zorion_satelite';
  END IF;
END $$;

-- 5. Conferência
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('PrescricaoCiclo', 'PrescricaoEvento')
ORDER BY table_name;
