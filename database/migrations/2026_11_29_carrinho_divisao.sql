-- ============================================================================
-- ZORION v2 — Separação do Carrinho de Parada
-- Farmácia -> Satélite | Enfermagem -> Enfermagem
-- Migração idempotente. Execute como postgres.
-- ============================================================================

-- 1. Colunas usadas pelo Carrinho de Parada
ALTER TABLE "CarrinhoPadronizacao" ADD COLUMN IF NOT EXISTS "medicamento_nome" TEXT;
ALTER TABLE "CarrinhoPadronizacao" ADD COLUMN IF NOT EXISTS "qtd_padrao" INTEGER DEFAULT 1;
ALTER TABLE "CarrinhoPadronizacao" ADD COLUMN IF NOT EXISTS "is_mav" BOOLEAN DEFAULT false;
ALTER TABLE "CarrinhoPadronizacao" ADD COLUMN IF NOT EXISTS "grupo_terapeutico" TEXT;

ALTER TABLE "CarrinhoEstoqueCentral" ADD COLUMN IF NOT EXISTS "carrinho_id" TEXT;
ALTER TABLE "CarrinhoEstoqueCentral" ADD COLUMN IF NOT EXISTS "medicamento_nome" TEXT;
ALTER TABLE "CarrinhoEstoqueCentral" ADD COLUMN IF NOT EXISTS "numero_lote" TEXT;
ALTER TABLE "CarrinhoEstoqueCentral" ADD COLUMN IF NOT EXISTS "data_validade" TEXT;
ALTER TABLE "CarrinhoEstoqueCentral" ADD COLUMN IF NOT EXISTS "lote" TEXT;
ALTER TABLE "CarrinhoEstoqueCentral" ADD COLUMN IF NOT EXISTS "validade" TEXT;
ALTER TABLE "CarrinhoEstoqueCentral" ADD COLUMN IF NOT EXISTS "is_mav" BOOLEAN DEFAULT false;

ALTER TABLE "CarrinhoEstoqueFisico" ADD COLUMN IF NOT EXISTS "carrinho_id" TEXT;
ALTER TABLE "CarrinhoEstoqueFisico" ADD COLUMN IF NOT EXISTS "medicamento_nome" TEXT;
ALTER TABLE "CarrinhoEstoqueFisico" ADD COLUMN IF NOT EXISTS "numero_lote" TEXT;
ALTER TABLE "CarrinhoEstoqueFisico" ADD COLUMN IF NOT EXISTS "data_validade" TEXT;
ALTER TABLE "CarrinhoEstoqueFisico" ADD COLUMN IF NOT EXISTS "lote" TEXT;
ALTER TABLE "CarrinhoEstoqueFisico" ADD COLUMN IF NOT EXISTS "validade" TEXT;
ALTER TABLE "CarrinhoEstoqueFisico" ADD COLUMN IF NOT EXISTS "is_mav" BOOLEAN DEFAULT false;

ALTER TABLE "CarrinhoMovimentacao" ADD COLUMN IF NOT EXISTS "tipo" TEXT;
ALTER TABLE "CarrinhoMovimentacao" ADD COLUMN IF NOT EXISTS "medicamento_nome" TEXT;
ALTER TABLE "CarrinhoMovimentacao" ADD COLUMN IF NOT EXISTS "numero_lote" TEXT;
ALTER TABLE "CarrinhoMovimentacao" ADD COLUMN IF NOT EXISTS "carrinho_id" TEXT;
ALTER TABLE "CarrinhoMovimentacao" ADD COLUMN IF NOT EXISTS "responsavel" TEXT;
ALTER TABLE "CarrinhoMovimentacao" ADD COLUMN IF NOT EXISTS "observacao" TEXT;
ALTER TABLE "CarrinhoMovimentacao" ADD COLUMN IF NOT EXISTS "lote" TEXT;

ALTER TABLE "GavetaPaciente" ADD COLUMN IF NOT EXISTS "paciente_nome" TEXT;
ALTER TABLE "GavetaPaciente" ADD COLUMN IF NOT EXISTS "medicamento_nome" TEXT;
ALTER TABLE "GavetaPaciente" ADD COLUMN IF NOT EXISTS "ala_id" TEXT;
ALTER TABLE "GavetaPaciente" ADD COLUMN IF NOT EXISTS "ala_nome" TEXT;
ALTER TABLE "GavetaPaciente" ADD COLUMN IF NOT EXISTS "leito" TEXT;
ALTER TABLE "GavetaPaciente" ADD COLUMN IF NOT EXISTS "numero_lote" TEXT;
ALTER TABLE "GavetaPaciente" ADD COLUMN IF NOT EXISTS "lote" TEXT;
ALTER TABLE "GavetaPaciente" ADD COLUMN IF NOT EXISTS "data_validade" TEXT;
ALTER TABLE "GavetaPaciente" ADD COLUMN IF NOT EXISTS "is_mav" BOOLEAN DEFAULT false;

-- 1.1 Preenchimento dos dados existentes
UPDATE "CarrinhoPadronizacao"
SET "qtd_padrao" = COALESCE("qtd_padrao", "quantidade", 1)
WHERE "qtd_padrao" IS NULL;

UPDATE "CarrinhoPadronizacao" c
SET "medicamento_nome" = COALESCE(NULLIF(c."medicamento_nome", ''), m."nome")
FROM "Medicamento" m
WHERE c."medicamento_id" = m."id"
  AND (c."medicamento_nome" IS NULL OR c."medicamento_nome" = '');

UPDATE "CarrinhoEstoqueCentral" c
SET "medicamento_nome" = COALESCE(NULLIF(c."medicamento_nome", ''), m."nome"),
    "numero_lote" = COALESCE(NULLIF(c."numero_lote", ''), c."lote"),
    "lote" = COALESCE(NULLIF(c."lote", ''), c."numero_lote"),
    "data_validade" = COALESCE(NULLIF(c."data_validade", ''), c."validade"),
    "validade" = COALESCE(NULLIF(c."validade", ''), c."data_validade"),
    "is_mav" = COALESCE(c."is_mav", false)
FROM "Medicamento" m
WHERE c."medicamento_id" = m."id";

UPDATE "CarrinhoEstoqueFisico" c
SET "medicamento_nome" = COALESCE(NULLIF(c."medicamento_nome", ''), m."nome"),
    "numero_lote" = COALESCE(NULLIF(c."numero_lote", ''), c."lote"),
    "lote" = COALESCE(NULLIF(c."lote", ''), c."numero_lote"),
    "data_validade" = COALESCE(NULLIF(c."data_validade", ''), c."validade"),
    "validade" = COALESCE(NULLIF(c."validade", ''), c."data_validade"),
    "is_mav" = COALESCE(c."is_mav", false)
FROM "Medicamento" m
WHERE c."medicamento_id" = m."id";

UPDATE "CarrinhoMovimentacao" c
SET "medicamento_nome" = COALESCE(NULLIF(c."medicamento_nome", ''), m."nome"),
    "numero_lote" = COALESCE(NULLIF(c."numero_lote", ''), c."lote"),
    "lote" = COALESCE(NULLIF(c."lote", ''), c."numero_lote")
FROM "Medicamento" m
WHERE c."medicamento_id" = m."id";

UPDATE "GavetaPaciente" g
SET "medicamento_nome" = COALESCE(NULLIF(g."medicamento_nome", ''), m."nome"),
    "numero_lote" = COALESCE(NULLIF(g."numero_lote", ''), g."lote"),
    "lote" = COALESCE(NULLIF(g."lote", ''), g."numero_lote"),
    "is_mav" = COALESCE(g."is_mav", false)
FROM "Medicamento" m
WHERE g."medicamento_id" = m."id";

UPDATE "GavetaPaciente" g
SET "paciente_nome" = COALESCE(NULLIF(g."paciente_nome", ''), p."nome"),
    "ala_id" = COALESCE(NULLIF(g."ala_id", ''), p."alaId", p."ala_id"),
    "ala_nome" = COALESCE(NULLIF(g."ala_nome", ''), p."alaNome"),
    "leito" = COALESCE(NULLIF(g."leito", ''), p."leito")
FROM "Paciente" p
WHERE g."paciente_id" = p."id";

-- 2. Índices
CREATE INDEX IF NOT EXISTS "idx_carrinho_padronizacao_med"
    ON "CarrinhoPadronizacao" ("medicamento_id");

CREATE INDEX IF NOT EXISTS "idx_carrinho_central_med_lote"
    ON "CarrinhoEstoqueCentral" ("medicamento_id", "numero_lote");

CREATE INDEX IF NOT EXISTS "idx_carrinho_fisico_carrinho"
    ON "CarrinhoEstoqueFisico" ("carrinho_id", "medicamento_id");

CREATE INDEX IF NOT EXISTS "idx_carrinho_mov_data"
    ON "CarrinhoMovimentacao" ("created_at");

-- 3. Permissões
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_satelite') THEN
    EXECUTE 'GRANT SELECT ON "CarrinhoPadronizacao", "CarrinhoEstoqueCentral", "CarrinhoEstoqueFisico", "CarrinhoMovimentacao", "GavetaPaciente" TO zorion_satelite';
    EXECUTE 'GRANT INSERT, UPDATE, DELETE ON "CarrinhoPadronizacao", "CarrinhoEstoqueCentral", "CarrinhoEstoqueFisico", "CarrinhoMovimentacao", "GavetaPaciente" TO zorion_satelite';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_enfermagem') THEN
    -- A enfermagem lê a estrutura do carrinho, mas não movimenta estoque.
    EXECUTE 'GRANT SELECT ON "CarrinhoPadronizacao", "CarrinhoEstoqueCentral", "CarrinhoEstoqueFisico", "CarrinhoMovimentacao", "GavetaPaciente" TO zorion_enfermagem';
    EXECUTE 'REVOKE INSERT, UPDATE, DELETE ON "CarrinhoPadronizacao", "CarrinhoEstoqueCentral", "CarrinhoEstoqueFisico", "CarrinhoMovimentacao", "GavetaPaciente" FROM zorion_enfermagem';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_central') THEN
    EXECUTE 'GRANT SELECT ON "CarrinhoPadronizacao", "CarrinhoEstoqueCentral", "CarrinhoEstoqueFisico", "CarrinhoMovimentacao", "GavetaPaciente" TO zorion_central';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_rt') THEN
    EXECUTE 'GRANT SELECT ON "CarrinhoPadronizacao", "CarrinhoEstoqueCentral", "CarrinhoEstoqueFisico", "CarrinhoMovimentacao", "GavetaPaciente" TO zorion_rt';
  END IF;
END $$;

-- 4. Conferência
SELECT table_name, column_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('CarrinhoPadronizacao', 'CarrinhoEstoqueCentral', 'CarrinhoEstoqueFisico', 'CarrinhoMovimentacao')
  AND column_name IN ('medicamento_nome', 'qtd_padrao', 'carrinho_id', 'numero_lote', 'is_mav')
ORDER BY table_name, column_name;
