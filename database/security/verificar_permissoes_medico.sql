-- ============================================================================
-- ZORION v2 — Verificação de permissões do módulo médico
-- Execute como postgres após aplicar a migração.
-- Resultado esperado: todas as linhas com "OK".
-- ============================================================================

SELECT
  'role zorion_medico existe' AS verificacao,
  CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_medico')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'medico pode inserir prescrição' AS verificacao,
  CASE WHEN has_table_privilege('zorion_medico', 'PrescricaoPaciente', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'medico pode atualizar prescrição' AS verificacao,
  CASE WHEN has_table_privilege('zorion_medico', 'PrescricaoPaciente', 'UPDATE')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'medico NÃO pode inserir medicamento' AS verificacao,
  CASE WHEN has_table_privilege('zorion_medico', 'Medicamento', 'INSERT')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'medico NÃO pode atualizar lote' AS verificacao,
  CASE WHEN has_table_privilege('zorion_medico', 'Lote', 'UPDATE')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'medico NÃO pode inserir saída' AS verificacao,
  CASE WHEN has_table_privilege('zorion_medico', 'Saida', 'INSERT')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'medico NÃO pode alterar usuários' AS verificacao,
  CASE WHEN has_table_privilege('zorion_medico', 'Usuario', 'UPDATE')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'medico pode escrever prontuário' AS verificacao,
  CASE WHEN has_table_privilege('zorion_medico', 'ProntuarioEvolucao', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'medico pode inserir evento' AS verificacao,
  CASE WHEN has_table_privilege('zorion_medico', 'PrescricaoEvento', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'medico lê ciclos' AS verificacao,
  CASE WHEN has_table_privilege('zorion_medico', 'PrescricaoCiclo', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'medico NÃO insere ciclos' AS verificacao,
  CASE WHEN has_table_privilege('zorion_medico', 'PrescricaoCiclo', 'INSERT')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'satélite NÃO altera dose da prescrição' AS verificacao,
  CASE WHEN has_column_privilege('zorion_satelite', 'PrescricaoPaciente', 'dose08', 'UPDATE')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'satélite NÃO altera medicamento da prescrição' AS verificacao,
  CASE WHEN has_column_privilege('zorion_satelite', 'PrescricaoPaciente', 'medicamentoNome', 'UPDATE')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'satélite atualiza cobertura' AS verificacao,
  CASE WHEN has_column_privilege('zorion_satelite', 'PrescricaoPaciente', 'coberto_ate', 'UPDATE')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'satélite insere ciclo' AS verificacao,
  CASE WHEN has_table_privilege('zorion_satelite', 'PrescricaoCiclo', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'índice de ciclo ativo existe' AS verificacao,
  CASE WHEN EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'uq_ciclo_ativo_por_prescricao'
  ) THEN 'OK' ELSE 'FALHA' END AS resultado;
