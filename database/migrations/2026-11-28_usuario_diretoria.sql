-- Usuário inicial da edição Diretoria.
-- Senha provisória: diretoria123
-- No primeiro acesso o sistema exige a troca de senha.

INSERT INTO "Usuario" (
  "id", "nome", "login", "senha", "perfil", "cargo", "modulos", "permissoes", "primeiro_acesso"
)
SELECT
  'user-diretoria-uuid',
  'Diretoria',
  'diretoria',
  'diretoria123',
  'diretoria',
  'diretoria',
  '["diretoria"]',
  '{"diretoria":"ver"}',
  true
WHERE NOT EXISTS (
  SELECT 1 FROM "Usuario" WHERE "login" = 'diretoria'
);
