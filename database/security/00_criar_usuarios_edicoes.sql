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
END $$;

-- Conexão com o banco atual
DO $$
BEGIN
  EXECUTE format(
    'GRANT CONNECT ON DATABASE %I TO zorion_central, zorion_satelite, zorion_rt, zorion_diretoria, zorion_rh',
    current_database()
  );
END $$;

-- Acesso ao schema
GRANT USAGE ON SCHEMA public TO
  zorion_central, zorion_satelite, zorion_rt, zorion_diretoria, zorion_rh;

-- Leitura para todos
GRANT SELECT ON ALL TABLES IN SCHEMA public TO
  zorion_central, zorion_satelite, zorion_rt, zorion_diretoria, zorion_rh;

GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO
  zorion_central, zorion_satelite, zorion_rt, zorion_diretoria, zorion_rh;

-- Farmácia Central e Satélite: operação do dia a dia
GRANT INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO
  zorion_central, zorion_satelite;

-- Central/Satélite não administram usuários
REVOKE INSERT, UPDATE, DELETE ON "Usuario" FROM
  zorion_central, zorion_satelite;

-- Todos podem alterar apenas a própria senha no primeiro acesso
GRANT UPDATE ("senha", "primeiro_acesso") ON "Usuario" TO
  zorion_central, zorion_satelite, zorion_rt, zorion_diretoria, zorion_rh;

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

-- Diretoria: SOMENTE leitura
-- Nenhum GRANT de INSERT/UPDATE/DELETE é dado a zorion_diretoria.

-- Novas tabelas/sequências criadas no futuro
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT ON TABLES TO
  zorion_central, zorion_satelite, zorion_rt, zorion_diretoria, zorion_rh;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT INSERT, UPDATE, DELETE ON TABLES TO
  zorion_central, zorion_satelite;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO
  zorion_central, zorion_satelite, zorion_rt, zorion_diretoria, zorion_rh;

-- Conferência
SELECT rolname, rolcanlogin
FROM pg_roles
WHERE rolname LIKE 'zorion_%'
ORDER BY rolname;
