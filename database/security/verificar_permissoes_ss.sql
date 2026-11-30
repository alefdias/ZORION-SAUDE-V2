-- ============================================================================
-- ZORION v2 — Verificação de permissões do módulo Serviço Social
-- Execute como postgres após aplicar a migração 2026_11_30_servico_social.sql.
-- Resultado esperado: todas as linhas com "OK".
-- ============================================================================

SELECT
  'role zorion_ss existe' AS verificacao,
  CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zorion_ss')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'ss lê pacientes' AS verificacao,
  CASE WHEN has_table_privilege('zorion_ss', 'Paciente', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'ss lê alas' AS verificacao,
  CASE WHEN has_table_privilege('zorion_ss', 'Ala', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'ss lê usuários' AS verificacao,
  CASE WHEN has_table_privilege('zorion_ss', 'Usuario', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'ss cria estudo social' AS verificacao,
  CASE WHEN has_table_privilege('zorion_ss', 'SSEstudoSocial', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'ss atualiza estudo social' AS verificacao,
  CASE WHEN has_table_privilege('zorion_ss', 'SSEstudoSocial', 'UPDATE')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'ss registra atendimento' AS verificacao,
  CASE WHEN has_table_privilege('zorion_ss', 'SSAtendimento', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'ss registra visita' AS verificacao,
  CASE WHEN has_table_privilege('zorion_ss', 'SSVisita', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'ss registra encaminhamento' AS verificacao,
  CASE WHEN has_table_privilege('zorion_ss', 'SSEncaminhamento', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'ss registra benefício' AS verificacao,
  CASE WHEN has_table_privilege('zorion_ss', 'SSBeneficio', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'ss registra alta' AS verificacao,
  CASE WHEN has_table_privilege('zorion_ss', 'SSAlta', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'ss insere auditoria' AS verificacao,
  CASE WHEN has_table_privilege('zorion_ss', 'Auditoria', 'INSERT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'ss NÃO insere medicamento' AS verificacao,
  CASE WHEN has_table_privilege('zorion_ss', 'Medicamento', 'INSERT')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'ss NÃO atualiza estoque' AS verificacao,
  CASE WHEN has_table_privilege('zorion_ss', 'Lote', 'UPDATE')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'ss NÃO insere saída' AS verificacao,
  CASE WHEN has_table_privilege('zorion_ss', 'Saida', 'INSERT')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'ss NÃO prescreve' AS verificacao,
  CASE WHEN has_table_privilege('zorion_ss', 'PrescricaoPaciente', 'INSERT')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'ss NÃO altera pacientes' AS verificacao,
  CASE WHEN has_table_privilege('zorion_ss', 'Paciente', 'UPDATE')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'ss NÃO altera usuários' AS verificacao,
  CASE WHEN has_table_privilege('zorion_ss', 'Usuario', 'UPDATE')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'médico lê estudo social' AS verificacao,
  CASE WHEN has_table_privilege('zorion_medico', 'SSEstudoSocial', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'médico NÃO altera serviço social' AS verificacao,
  CASE WHEN has_table_privilege('zorion_medico', 'SSAtendimento', 'UPDATE')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'enfermagem lê atendimentos sociais' AS verificacao,
  CASE WHEN has_table_privilege('zorion_enfermagem', 'SSAtendimento', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'enfermagem NÃO altera serviço social' AS verificacao,
  CASE WHEN has_table_privilege('zorion_enfermagem', 'SSEncaminhamento', 'INSERT')
       THEN 'FALHA' ELSE 'OK' END AS resultado;

SELECT
  'terapia ocupacional lê serviço social' AS verificacao,
  CASE WHEN has_table_privilege('zorion_to', 'SSVisita', 'SELECT')
       THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'campo cress existe' AS verificacao,
  CASE WHEN EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'Usuario'
      AND column_name = 'cress'
  ) THEN 'OK' ELSE 'FALHA' END AS resultado;

SELECT
  'índice de atendimentos de SS existe' AS verificacao,
  CASE WHEN EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'idx_ss_atendimento_paciente'
  ) THEN 'OK' ELSE 'FALHA' END AS resultado;
