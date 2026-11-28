-- ZORION v2 — campos de RH no cadastro de usuários
-- Aplicar uma única vez no PostgreSQL.

ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "cargo" TEXT;
ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "modulos" TEXT;
ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "permissoes" TEXT;
ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "setor" TEXT;
ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "turno" TEXT;
ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "conselho_uf" TEXT;
ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "conselho_valido" BOOLEAN DEFAULT false;
ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "primeiro_acesso" BOOLEAN DEFAULT true;
