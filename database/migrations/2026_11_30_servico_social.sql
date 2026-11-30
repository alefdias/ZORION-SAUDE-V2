-- ============================================================================
-- ZORION v2 — Serviço Social
-- Migração idempotente. Execute como superusuário (postgres).
-- ============================================================================

-- 0. CRESS no cadastro do profissional
ALTER TABLE "Usuario" ADD COLUMN IF NOT EXISTS "cress" TEXT;

-- 1. Estudo social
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

-- 2. Atendimentos sociais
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

-- 3. Visitas domiciliares e institucionais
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

-- 4. Encaminhamentos para a rede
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

-- 5. Benefícios e direitos sociais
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

-- 6. Alta / desligamento social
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

-- 7. Índices
CREATE INDEX IF NOT EXISTS "idx_ss_estudo_paciente" ON "SSEstudoSocial" ("paciente_id", "data");
CREATE INDEX IF NOT EXISTS "idx_ss_atendimento_paciente" ON "SSAtendimento" ("paciente_id", "data");
CREATE INDEX IF NOT EXISTS "idx_ss_visita_paciente" ON "SSVisita" ("paciente_id", "data");
CREATE INDEX IF NOT EXISTS "idx_ss_encaminhamento_paciente" ON "SSEncaminhamento" ("paciente_id", "status");
CREATE INDEX IF NOT EXISTS "idx_ss_beneficio_paciente" ON "SSBeneficio" ("paciente_id", "status");
CREATE INDEX IF NOT EXISTS "idx_ss_alta_paciente" ON "SSAlta" ("paciente_id", "data_prevista");

-- 8. Permissões
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_ss') THEN
    CREATE ROLE zorion_ss LOGIN PASSWORD 'TROQUE_SENHA_SS';
  END IF;
END $$;

DO $$
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO zorion_ss', current_database());
END $$;

GRANT USAGE ON SCHEMA public TO zorion_ss;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO zorion_ss;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_ss;

GRANT INSERT, UPDATE, DELETE ON
  "SSEstudoSocial",
  "SSAtendimento",
  "SSVisita",
  "SSEncaminhamento",
  "SSBeneficio",
  "SSAlta"
  TO zorion_ss;

GRANT INSERT ON "Auditoria" TO zorion_ss;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_ss;

REVOKE INSERT, UPDATE, DELETE ON
  "Medicamento", "Lote", "Entrada", "Saida", "Inventario", "InventarioItem",
  "PrescricaoPaciente", "NotificacaoFarmacia", "Usuario", "Paciente"
  FROM zorion_ss;

-- 9. Leitura para o prontuário médico, enfermagem e TO
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_medico') THEN
    EXECUTE 'GRANT SELECT ON "SSEstudoSocial", "SSAtendimento", "SSVisita", "SSEncaminhamento", "SSBeneficio", "SSAlta" TO zorion_medico';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_enfermagem') THEN
    EXECUTE 'GRANT SELECT ON "SSEstudoSocial", "SSAtendimento", "SSVisita", "SSEncaminhamento", "SSBeneficio", "SSAlta" TO zorion_enfermagem';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_to') THEN
    EXECUTE 'GRANT SELECT ON "SSEstudoSocial", "SSAtendimento", "SSVisita", "SSEncaminhamento", "SSBeneficio", "SSAlta" TO zorion_to';
  END IF;
END $$;

-- 10. Conferência
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name LIKE 'SS%'
ORDER BY table_name;
