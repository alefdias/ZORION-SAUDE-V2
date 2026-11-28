# Segurança do banco por edição

## 1. Criar os usuários

Abra o pgAdmin ou `psql` como `postgres` e execute:

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO -f database/security/00_criar_usuarios_edicoes.sql
```

Antes de executar, troque as senhas `TROQUE_SENHA_...` no arquivo.

## 2. Usuários criados

| Edição | Usuário | Permissão |
|---|---|---|
| Central | `zorion_central` | Leitura + escrita operacional |
| Satélite | `zorion_satelite` | Leitura + escrita operacional |
| RT | `zorion_rt` | Leitura + auditoria/cadastros de apoio |
| Diretoria | `zorion_diretoria` | **Somente SELECT** |
| RH | `zorion_rh` | Leitura + escrita em `Usuario` |

Central e Satélite **não podem** criar, editar ou excluir usuários.

## 3. Configurar cada aplicativo

Na tela de conexão de cada edição, preencha:

- **IP:** o mesmo servidor
- **Banco:** o mesmo banco
- **Usuário:** o usuário da edição
- **Senha:** a senha definida no script

O campo **Usuário do Postgres** foi adicionado à tela de configuração de servidor.

## 4. Conferir a Diretoria

Com o usuário `zorion_diretoria`, tente executar:

```sql
UPDATE "Medicamento" SET "estoque_satelite" = 0;
```

O PostgreSQL deve responder:

```text
ERROR: permission denied for table Medicamento
```

Se isso acontecer, a Diretoria está realmente somente leitura.

## 5. Importante

- O app Rust ainda conecta sem TLS. Para produção, ativar TLS é o próximo passo.
- O `test_postgres_connection` só executa o schema automático quando o usuário é `postgres`. Usuários de edição não criam tabelas.
- As migrações devem ser aplicadas pelo administrador, não pelo app da diretoria.
