-- ============================================================================
-- ZORION v2 — Recepção + matrícula da empresa
-- Migração idempotente. Execute como superusuário (postgres).
-- ============================================================================

-- 1. Matrícula da empresa no cadastro do funcionário
ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "matricula_empresa" TEXT;

-- 2. Usuário PostgreSQL da Recepção
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_recepcao') THEN
    CREATE ROLE zorion_recepcao LOGIN PASSWORD 'TROQUE_SENHA_RECEPCAO';
  END IF;
END $$;

DO $$
BEGIN
  EXECUTE format(
    'GRANT CONNECT ON DATABASE %I TO zorion_recepcao',
    current_database()
  );
END $$;

GRANT USAGE ON SCHEMA public TO zorion_recepcao;

GRANT SELECT ON ALL TABLES IN SCHEMA public TO zorion_recepcao;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_recepcao;

-- Recepção administra pacientes e visitas; não prescreve nem mexe em estoque.
GRANT INSERT (
  "id", "nome", "prontuario", "idade", "data_nascimento",
  "alaId", "ala_id", "alaNome", "leito", "status",
  "observacoes", "dataAlta", "foto", "created_at"
) ON "Paciente" TO zorion_recepcao;

GRANT UPDATE (
  "nome", "prontuario", "idade", "data_nascimento",
  "alaId", "ala_id", "alaNome", "leito", "status",
  "observacoes", "dataAlta", "foto"
) ON "Paciente" TO zorion_recepcao;
GRANT INSERT, UPDATE, DELETE ON "Visita" TO zorion_recepcao;
GRANT INSERT ON "Auditoria" TO zorion_recepcao;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_recepcao;

-- Bloqueios explícitos
REVOKE INSERT, UPDATE, DELETE ON
  "Medicamento", "Lote", "Entrada", "Saida", "Inventario", "InventarioItem",
  "PrescricaoPaciente", "NotificacaoFarmacia", "Usuario"
  FROM zorion_recepcao;

-- 3. Conferência
SELECT rolname
FROM pg_roles
WHERE rolname = 'zorion_recepcao';
