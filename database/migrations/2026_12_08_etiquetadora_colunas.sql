-- 2026-12-08 — Etiquetadora: colunas do fluxo de etiquetagem por TXT
--
-- Sintoma corrigido: ao gerar o .TXT a tela exibia "erro db" porque o INSERT e o
-- UPDATE de "MedicamentoEtiqueta" usavam colunas (situacao, usuario_id, ...) que
-- não existiam nos bancos criados pelo schema antigo.
--
-- Aplique com o usuário postgres (dono das tabelas):
--   psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
--     -f database/migrations/2026_12_08_etiquetadora_colunas.sql

BEGIN;

ALTER TABLE "MedicamentoEtiqueta" ADD COLUMN IF NOT EXISTS "status" TEXT DEFAULT 'gerada';
ALTER TABLE "MedicamentoEtiqueta" ADD COLUMN IF NOT EXISTS "impressa_em" TEXT;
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

UPDATE "MedicamentoEtiqueta"
   SET "situacao" = 'disponivel'
 WHERE "situacao" IS NULL OR TRIM("situacao") = '';

COMMIT;

-- Conferência (deve listar todas as colunas abaixo):
SELECT column_name
  FROM information_schema.columns
 WHERE table_name = 'MedicamentoEtiqueta'
   AND column_name IN (
     'status', 'impressa_em', 'situacao', 'usuario_id', 'usuario_nome',
     'paciente_id', 'paciente_nome', 'separacao_id', 'horario',
     'utilizada_em', 'retirada_em', 'cancelada_em'
   )
 ORDER BY column_name;
