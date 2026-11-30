-- ============================================================================
-- ZORION v2 — Verificação de permissões do módulo NIR
-- Execute como postgres após aplicar a migração 2026_11_30_nir.sql.
-- Resultado esperado: todas as linhas com "OK".
-- ============================================================================

SELECT
  'role zorion_nir existe' AS verificacao,
  CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_nir')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'nir lê pacientes' AS verificacao,
  CASE WHEN has_table_privilege('zorion_nir', 'Paciente', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'nir lê alas' AS verificacao,
  CASE WHEN has_table_privilege('zorion_nir', 'Ala', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'nir lê usuários' AS verificacao,
  CASE WHEN has_table_privilege('zorion_nir', 'Usuario', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'nir cria solicitação' AS verificacao,
  CASE WHEN has_table_privilege('zorion_nir', 'NIRSolicitacao', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'nir atualiza solicitação' AS verificacao,
  CASE WHEN has_table_privilege('zorion_nir', 'NIRSolicitacao', 'UPDATE')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'nir registra fila' AS verificacao,
  CASE WHEN has_table_privilege('zorion_nir', 'NIRFila', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'nir registra transferência' AS verificacao,
  CASE WHEN has_table_privilege('zorion_nir', 'NIRTransferencia', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'nir registra alta' AS verificacao,
  CASE WHEN has_table_privilege('zorion_nir', 'NIRAlta', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'nir bloqueia leito' AS verificacao,
  CASE WHEN has_table_privilege('zorion_nir', 'NIRBloqueio', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'nir registra regulação externa' AS verificacao,
  CASE WHEN has_table_privilege('zorion_nir', 'NIRRegulacaoExterna', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'nir atualiza status do paciente' AS verificacao,
  CASE WHEN has_column_privilege('zorion_nir', 'Paciente', 'status', 'UPDATE')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'nir atualiza data de alta' AS verificacao,
  CASE WHEN has_column_privilege('zorion_nir', 'Paciente', 'dataAlta', 'UPDATE')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'nir insere auditoria' AS verificacao,
  CASE WHEN has_table_privilege('zorion_nir', 'Auditoria', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'nir NÃO insere medicamento' AS verificacao,
  CASE WHEN has_table_privilege('zorion_nir', 'Medicamento', 'INSERT')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'nir NÃO atualiza estoque' AS verificacao,
  CASE WHEN has_table_privilege('zorion_nir', 'Lote', 'UPDATE')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'nir NÃO insere saída' AS verificacao,
  CASE WHEN has_table_privilege('zorion_nir', 'Saida', 'INSERT')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'nir NÃO prescreve' AS verificacao,
  CASE WHEN has_table_privilege('zorion_nir', 'PrescricaoPaciente', 'INSERT')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'nir NÃO altera usuários' AS verificacao,
  CASE WHEN has_table_privilege('zorion_nir', 'Usuario', 'UPDATE')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'nir NÃO altera cadastro de paciente' AS verificacao,
  CASE WHEN has_table_privilege('zorion_nir', 'Paciente', 'UPDATE')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'médico lê solicitações do NIR' AS verificacao,
  CASE WHEN has_table_privilege('zorion_medico', 'NIRSolicitacao', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'médico NÃO altera NIR' AS verificacao,
  CASE WHEN has_table_privilege('zorion_medico', 'NIRFila', 'UPDATE')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'enfermagem lê fila do NIR' AS verificacao,
  CASE WHEN has_table_privilege('zorion_enfermagem', 'NIRFila', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'enfermagem NÃO altera NIR' AS verificacao,
  CASE WHEN has_table_privilege('zorion_enfermagem', 'NIRTransferencia', 'INSERT')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'recepção lê mapa/bloqueios do NIR' AS verificacao,
  CASE WHEN has_table_privilege('zorion_recepcao', 'NIRBloqueio', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'diretoria lê indicadores do NIR' AS verificacao,
  CASE WHEN has_table_privilege('zorion_diretoria', 'NIRSolicitacao', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'índice de bloqueios do NIR existe' AS verificacao,
  CASE WHEN EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'idx_nir_bloqueio_ala'
  ) THEN 'OK' ELSE 'FALHA' END AS resultado;
