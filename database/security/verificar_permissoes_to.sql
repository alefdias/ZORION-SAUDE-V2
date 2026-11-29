-- ============================================================================
-- ZORION v2 — Verificação de permissões do módulo Terapia Ocupacional
-- Execute como postgres após aplicar a migração.
-- Resultado esperado: todas as linhas com "OK".
-- ============================================================================

SELECT
  'role zorion_to existe' AS verificacao,
  CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_to')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'to lê pacientes' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'Paciente', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'to lê alas' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'Ala', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'to lê usuários' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'Usuario', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'to cria avaliação' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'TOAvaliacao', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'to atualiza plano' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'TOPlanoTerapeutico', 'UPDATE')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'to cria meta' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'TOMeta', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'to registra atendimento' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'TOSessao', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'to registra evolução' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'TOEvolucao', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'to registra grupo' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'TOGrupo', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'to registra presença de grupo' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'TOPresencaGrupo', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'to registra visita domiciliar' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'TOVisitaDomiciliar', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'to registra adaptação' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'TOAdaptacao', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'to registra alta' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'TOPlanoAlta', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'to registra anexo' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'TOAnexo', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'to NÃO insere medicamento' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'Medicamento', 'INSERT')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'to NÃO atualiza estoque' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'Lote', 'UPDATE')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'to NÃO insere saída' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'Saida', 'INSERT')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'to NÃO prescreve' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'PrescricaoPaciente', 'INSERT')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'to NÃO altera pacientes' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'Paciente', 'UPDATE')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'to NÃO altera usuários' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'Usuario', 'UPDATE')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'médico lê avaliações de TO' AS verificacao,
  CASE WHEN has_table_privilege('zorion_medico', 'TOAvaliacao', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'médico NÃO altera TO' AS verificacao,
  CASE WHEN has_table_privilege('zorion_medico', 'TOSessao', 'UPDATE')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'enfermagem lê adaptações de TO' AS verificacao,
  CASE WHEN has_table_privilege('zorion_enfermagem', 'TOAdaptacao', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'enfermagem NÃO altera TO' AS verificacao,
  CASE WHEN has_table_privilege('zorion_enfermagem', 'TOAvaliacao', 'INSERT')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'campo crefito existe' AS verificacao,
  CASE WHEN EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'Usuario'
      AND column_name = 'crefito'
  ) THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'índice de sessões de TO existe' AS verificacao,
  CASE WHEN EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'idx_to_sessao_paciente'
  ) THEN 'OK' ELSE 'FALHA' END AS resultado;
