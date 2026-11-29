-- ============================================================================
-- ZORION v2 — Enfermagem
-- Migração idempotente: usuário, permissões e índices das tabelas de enfermagem.
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_enfermagem') THEN
    CREATE ROLE zorion_enfermagem LOGIN PASSWORD 'TROQUE_SENHA_ENFERMAGEM';
  END IF;
END $$;

DO $$
BEGIN
  EXECUTE format(
    'GRANT CONNECT ON DATABASE %I TO zorion_enfermagem',
    current_database()
  );
END $$;

GRANT USAGE ON SCHEMA public TO zorion_enfermagem;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO zorion_enfermagem;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_enfermagem;

-- Enfermagem escreve apenas nas tabelas assistenciais de enfermagem.
GRANT INSERT, UPDATE, DELETE ON
  "EnfermagemChecagem",
  "EnfermagemSinalVital",
  "EnfermagemBalancoHidrico",
  "EnfermagemPrescricaoCuidado",
  "EnfermagemChecagemCuidado",
  "EnfermagemAnotacao",
  "EnfermagemPassagemPlantao"
  TO zorion_enfermagem;

GRANT INSERT ON "Auditoria" TO zorion_enfermagem;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_enfermagem;

-- Nunca escreve em estoque, prescrição médica ou usuários.
REVOKE INSERT, UPDATE, DELETE ON
  "Medicamento", "Lote", "Entrada", "Saida", "Inventario", "InventarioItem",
  "PrescricaoPaciente", "NotificacaoFarmacia", "Usuario", "Paciente"
  FROM zorion_enfermagem;

-- 1 checagem por prescrição/horário/dia
CREATE UNIQUE INDEX IF NOT EXISTS "uq_enfermagem_checagem_presc_hora"
    ON "EnfermagemChecagem" ("prescricao_id", "data_referencia", "horario_previsto")
    WHERE "deleted_at" IS NULL;

CREATE INDEX IF NOT EXISTS "idx_enfermagem_checagem_paciente"
    ON "EnfermagemChecagem" ("paciente_id", "data_referencia");

CREATE INDEX IF NOT EXISTS "idx_enfermagem_sinal_paciente"
    ON "EnfermagemSinalVital" ("paciente_id", "data_hora");

CREATE INDEX IF NOT EXISTS "idx_enfermagem_balanco_paciente"
    ON "EnfermagemBalancoHidrico" ("paciente_id", "data_hora");

CREATE INDEX IF NOT EXISTS "idx_enfermagem_anotacao_paciente"
    ON "EnfermagemAnotacao" ("paciente_id", "data_hora");

CREATE INDEX IF NOT EXISTS "idx_enfermagem_cuidado_paciente"
    ON "EnfermagemPrescricaoCuidado" ("paciente_id", "status");

CREATE INDEX IF NOT EXISTS "idx_enfermagem_checagem_cuidado"
    ON "EnfermagemChecagemCuidado" ("cuidado_id", "horario_previsto");

SELECT rolname
FROM pg_roles
WHERE rolname = 'zorion_enfermagem';
