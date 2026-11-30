-- ============================================================================
-- ZORION — usuários PostgreSQL por edição
-- Execute como superusuário (postgres) no banco do ZORION.
--
-- IMPORTANTE:
--   1. Troque as senhas abaixo antes de executar.
--   2. Faça backup do banco.
--   3. Cada aplicativo deve ser configurado com o usuário da sua edição.
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_central') THEN
    CREATE ROLE zorion_central LOGIN PASSWORD 'TROQUE_SENHA_CENTRAL';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_satelite') THEN
    CREATE ROLE zorion_satelite LOGIN PASSWORD 'TROQUE_SENHA_SATELITE';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_rt') THEN
    CREATE ROLE zorion_rt LOGIN PASSWORD 'TROQUE_SENHA_RT';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_diretoria') THEN
    CREATE ROLE zorion_diretoria LOGIN PASSWORD 'TROQUE_SENHA_DIRETORIA';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_rh') THEN
    CREATE ROLE zorion_rh LOGIN PASSWORD 'TROQUE_SENHA_RH';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_medico') THEN
    CREATE ROLE zorion_medico LOGIN PASSWORD 'TROQUE_SENHA_MEDICO';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_recepcao') THEN
    CREATE ROLE zorion_recepcao LOGIN PASSWORD 'TROQUE_SENHA_RECEPCAO';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_enfermagem') THEN
    CREATE ROLE zorion_enfermagem LOGIN PASSWORD 'TROQUE_SENHA_ENFERMAGEM';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_to') THEN
    CREATE ROLE zorion_to LOGIN PASSWORD 'TROQUE_SENHA_TO';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_ss') THEN
    CREATE ROLE zorion_ss LOGIN PASSWORD 'TROQUE_SENHA_SS';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_nir') THEN
    CREATE ROLE zorion_nir LOGIN PASSWORD 'TROQUE_SENHA_NIR';
  END IF;
END $$;

-- Conexão com o banco atual
DO $$
BEGIN
  EXECUTE format(
    'GRANT CONNECT ON DATABASE %I TO zorion_central, zorion_satelite, zorion_rt, zorion_diretoria, zorion_rh, zorion_medico, zorion_recepcao, zorion_enfermagem, zorion_to, zorion_ss, zorion_nir',
    current_database()
  );
END $$;

-- Acesso ao schema
GRANT USAGE ON SCHEMA public TO
  zorion_central, zorion_satelite, zorion_rt, zorion_diretoria, zorion_rh, zorion_medico, zorion_recepcao, zorion_enfermagem, zorion_to, zorion_ss, zorion_nir;

-- Leitura para todos
GRANT SELECT ON ALL TABLES IN SCHEMA public TO
  zorion_central, zorion_satelite, zorion_rt, zorion_diretoria, zorion_rh, zorion_medico, zorion_recepcao, zorion_enfermagem, zorion_to, zorion_ss, zorion_nir;

GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO
  zorion_central, zorion_satelite, zorion_rt, zorion_diretoria, zorion_rh, zorion_medico, zorion_recepcao, zorion_enfermagem, zorion_to, zorion_ss, zorion_nir;

-- Farmácia Central e Satélite: operação do dia a dia
GRANT INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO
  zorion_central, zorion_satelite;

-- Central/Satélite não administram usuários
REVOKE INSERT, UPDATE, DELETE ON "Usuario" FROM
  zorion_central, zorion_satelite;

-- Todos podem alterar apenas a própria senha no primeiro acesso
GRANT UPDATE ("senha", "primeiro_acesso") ON "Usuario" TO
  zorion_central, zorion_satelite, zorion_rt, zorion_diretoria, zorion_rh, zorion_medico, zorion_recepcao, zorion_enfermagem, zorion_to, zorion_ss, zorion_nir;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO
  zorion_central, zorion_satelite;

-- RH: administra usuários
GRANT INSERT, UPDATE, DELETE ON "Usuario" TO zorion_rh;
GRANT INSERT ON "Auditoria" TO zorion_rh;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_rh;

-- RT: consulta tudo, escreve apenas auditoria e cadastros de apoio
GRANT INSERT ON "Auditoria" TO zorion_rt;
GRANT INSERT, UPDATE, DELETE ON "Ala", "Fornecedor", "Categoria", "Emprestimo" TO zorion_rt;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_rt;

-- Médico: prescreve e escreve prontuário; nunca escreve em estoque
GRANT INSERT, UPDATE ON "PrescricaoPaciente" TO zorion_medico;
GRANT INSERT, UPDATE ON "NotificacaoFarmacia" TO zorion_medico;
GRANT INSERT, UPDATE, DELETE ON
  "ProntuarioEvolucao", "ProntuarioExame", "ProntuarioAlergia", "ProntuarioDocumento"
  TO zorion_medico;
GRANT UPDATE ("diagnostico", "alergias", "observacoes") ON "Paciente" TO zorion_medico;
GRANT INSERT ON "Auditoria" TO zorion_medico;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_medico;

-- Médico não movimenta estoque, lotes, entradas, saídas ou usuários
REVOKE INSERT, UPDATE, DELETE ON
  "Medicamento", "Lote", "Entrada", "Saida", "Inventario", "InventarioItem",
  "PedidoSatelite", "TransferenciaPendente", "Usuario"
  FROM zorion_medico;

-- Recepção: pacientes e visitas; nunca clínica ou estoque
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

REVOKE INSERT, UPDATE, DELETE ON
  "Medicamento", "Lote", "Entrada", "Saida", "Inventario", "InventarioItem",
  "PrescricaoPaciente", "NotificacaoFarmacia", "Usuario"
  FROM zorion_recepcao;

-- Enfermagem: tabelas assistenciais; nunca estoque, prescrição ou usuários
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

REVOKE INSERT, UPDATE, DELETE ON
  "Medicamento", "Lote", "Entrada", "Saida", "Inventario", "InventarioItem",
  "PrescricaoPaciente", "NotificacaoFarmacia", "Usuario", "Paciente"
  FROM zorion_enfermagem;

-- Terapia Ocupacional: tabelas próprias; nunca estoque, prescrição ou usuários
GRANT INSERT, UPDATE, DELETE ON
  "TOEncaminhamento", "TOAvaliacao", "TOEscala", "TOEscalaResultado",
  "TOPlanoTerapeutico", "TOMeta", "TOAgendamento", "TOSessao", "TOEvolucao",
  "TOGrupo", "TOGrupoSessao", "TOPresencaGrupo", "TOVisitaDomiciliar",
  "TOAdaptacao", "TOPlanoAlta", "TOAnexo"
  TO zorion_to;
GRANT INSERT ON "Auditoria" TO zorion_to;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_to;

REVOKE INSERT, UPDATE, DELETE ON
  "Medicamento", "Lote", "Entrada", "Saida", "Inventario", "InventarioItem",
  "PrescricaoPaciente", "NotificacaoFarmacia", "Usuario", "Paciente"
  FROM zorion_to;

-- Serviço Social: tabelas próprias; nunca estoque, prescrição ou usuários
GRANT INSERT, UPDATE, DELETE ON
  "SSEstudoSocial", "SSAtendimento", "SSVisita",
  "SSEncaminhamento", "SSBeneficio", "SSAlta"
  TO zorion_ss;
GRANT INSERT ON "Auditoria" TO zorion_ss;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO zorion_ss;

REVOKE INSERT, UPDATE, DELETE ON
  "Medicamento", "Lote", "Entrada", "Saida", "Inventario", "InventarioItem",
  "PrescricaoPaciente", "NotificacaoFarmacia", "Usuario", "Paciente"
  FROM zorion_ss;

-- Diretoria: SOMENTE leitura
-- Nenhum GRANT de INSERT/UPDATE/DELETE é dado a zorion_diretoria.

-- Novas tabelas/sequências criadas no futuro
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT ON TABLES TO
  zorion_central, zorion_satelite, zorion_rt, zorion_diretoria, zorion_rh, zorion_medico, zorion_recepcao, zorion_enfermagem, zorion_to, zorion_ss;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT INSERT, UPDATE, DELETE ON TABLES TO
  zorion_central, zorion_satelite;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO
  zorion_central, zorion_satelite, zorion_rt, zorion_diretoria, zorion_rh, zorion_medico, zorion_recepcao, zorion_enfermagem, zorion_to, zorion_ss;

-- Conferência
SELECT rolname, rolcanlogin
FROM pg_roles
WHERE rolname LIKE 'zorion_%'
ORDER BY rolname;
