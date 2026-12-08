-- 2026-12-08 — Etiquetadora: controle de impressões por funcionário
--
-- Cria o histórico de impressões (1 linha por operação de impressão) e registra
-- no próprio código unitizado quem fez a última impressão. Assim é possível
-- auditar, por funcionário, quantas etiquetas foram impressas e quando.
--
-- NÃO é necessário rodar este arquivo: o próprio aplicativo cria a tabela e as
-- colunas automaticamente no primeiro uso, como as demais tabelas do sistema
-- (ensureTableQuery em src/api/db.js). Este SQL fica apenas como referência e
-- para aplicação manual em casos de suporte/auditoria:
--   psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
--     -f database/migrations/2026_12_08_etiquetadora_impressoes.sql

BEGIN;

ALTER TABLE "MedicamentoEtiqueta" ADD COLUMN IF NOT EXISTS "impresso_por_id" TEXT;
ALTER TABLE "MedicamentoEtiqueta" ADD COLUMN IF NOT EXISTS "impresso_por_nome" TEXT;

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

COMMIT;

-- Conferência:
SELECT column_name
  FROM information_schema.columns
 WHERE table_name = 'EtiquetaImpressao'
 ORDER BY column_name;
