-- ============================================================================
-- ZORION v2 — NIR (Núcleo Interno de Regulação)
-- Migração idempotente. Execute como superusuário (postgres).
--
-- Escopo: mapa de leitos, solicitações de vaga, fila de espera,
-- transferências, altas, bloqueios de leito e regulação externa manual.
-- ============================================================================

-- 1. Solicitações de internação / vaga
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

-- 2. Fila de espera por vaga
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

-- 3. Transferências internas e externas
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

-- 4. Altas acompanhadas pelo NIR
CREATE TABLE IF NOT EXISTS "NIRAlta" (
    "id" TEXT PRIMARY KEY,
    "paciente_id" TEXT,
    "paciente_nome" TEXT,
    "prontuario" TEXT,
    "tipo" TEXT DEFAULT 'Hospitalar',
    "data_prevista" TEXT,
    "status" TEXT DEFAULT 'Prevista',
    "resumo" TEXT,
    "observacoes" TEXT,
    "profissional" TEXT,
    "created_at" TEXT NOT NULL,
    "deleted_at" TEXT
);

-- 5. Bloqueios de leito (limpeza, manutenção, isolamento etc.)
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

-- 6. Regulação externa (registro manual)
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

-- 7. Índices
CREATE INDEX IF NOT EXISTS "idx_nir_solicitacao_paciente" ON "NIRSolicitacao" ("paciente_id", "data_solicitacao");
CREATE INDEX IF NOT EXISTS "idx_nir_solicitacao_status" ON "NIRSolicitacao" ("status");
CREATE INDEX IF NOT EXISTS "idx_nir_fila_status" ON "NIRFila" ("status", "data_entrada");
CREATE INDEX IF NOT EXISTS "idx_nir_transferencia_paciente" ON "NIRTransferencia" ("paciente_id", "data_solicitacao");
CREATE INDEX IF NOT EXISTS "idx_nir_transferencia_status" ON "NIRTransferencia" ("status");
CREATE INDEX IF NOT EXISTS "idx_nir_alta_paciente" ON "NIRAlta" ("paciente_id", "data_prevista");
CREATE INDEX IF NOT EXISTS "idx_nir_bloqueio_ala" ON "NIRBloqueio" ("ala_nome", "leito", "status");
CREATE INDEX IF NOT EXISTS "idx_nir_externa_paciente" ON "NIRRegulacaoExterna" ("paciente_id", "data_solicitacao");

-- 8. Role da edição NIR
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_nir') THEN
    CREATE ROLE zorion_nir LOGIN PASSWORD 'TROQUE_SENHA_NIR';
  END IF;
END $$;

DO $$
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO zorion_nir', current_database());
END $$;

GRANT USAGE ON SCHEMA public TO zorion_nir;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO zorion_nir;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_nir;

-- 9. Escrita apenas nas tabelas do NIR
GRANT INSERT, UPDATE, DELETE ON
  "NIRSolicitacao",
  "NIRFila",
  "NIRTransferencia",
  "NIRAlta",
  "NIRBloqueio",
  "NIRRegulacaoExterna"
  TO zorion_nir;

-- Alta concluída libera o leito marcando o paciente como "Alta".
-- Só estas duas colunas podem ser alteradas pelo NIR.
GRANT UPDATE ("status", "dataAlta") ON "Paciente" TO zorion_nir;

GRANT INSERT ON "Auditoria" TO zorion_nir;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_nir;

-- 10. O NIR não administra cadastros clínicos, estoque ou usuários
REVOKE INSERT, UPDATE, DELETE ON
  "Medicamento", "Lote", "Entrada", "Saida", "Inventario", "InventarioItem",
  "PrescricaoPaciente", "NotificacaoFarmacia", "Usuario"
  FROM zorion_nir;

REVOKE UPDATE ON "Paciente" FROM zorion_nir;
GRANT UPDATE ("status", "dataAlta") ON "Paciente" TO zorion_nir;

-- 11. Leitura do NIR para as equipes assistenciais e de gestão
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_medico') THEN
    EXECUTE 'GRANT SELECT ON "NIRSolicitacao", "NIRFila", "NIRTransferencia", "NIRAlta", "NIRBloqueio", "NIRRegulacaoExterna" TO zorion_medico';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_enfermagem') THEN
    EXECUTE 'GRANT SELECT ON "NIRSolicitacao", "NIRFila", "NIRTransferencia", "NIRAlta", "NIRBloqueio", "NIRRegulacaoExterna" TO zorion_enfermagem';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_recepcao') THEN
    EXECUTE 'GRANT SELECT ON "NIRSolicitacao", "NIRFila", "NIRTransferencia", "NIRAlta", "NIRBloqueio", "NIRRegulacaoExterna" TO zorion_recepcao';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_diretoria') THEN
    EXECUTE 'GRANT SELECT ON "NIRSolicitacao", "NIRFila", "NIRTransferencia", "NIRAlta", "NIRBloqueio", "NIRRegulacaoExterna" TO zorion_diretoria';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_rh') THEN
    EXECUTE 'GRANT SELECT ON "NIRSolicitacao", "NIRFila", "NIRTransferencia", "NIRAlta", "NIRBloqueio", "NIRRegulacaoExterna" TO zorion_rh';
  END IF;
END $$;

-- 12. Conferência
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name LIKE 'NIR%'
ORDER BY table_name;
