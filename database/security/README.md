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
| Médico | `zorion_medico` | Leitura + prescrição e prontuário (sem estoque) |
| Recepção | `zorion_recepcao` | Leitura + pacientes e visitas (sem clínica/estoque) |
| Enfermagem | `zorion_enfermagem` | Leitura + checagem, sinais, balanço, cuidados e anotações |
| Terapia Ocupacional | `zorion_to` | Leitura + avaliações, metas, sessões, grupos e adaptações |
| Serviço Social | `zorion_ss` | Leitura + estudo social, atendimentos, visitas, encaminhamentos, benefícios e alta |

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

## 5. Conferir a Terapia Ocupacional

Depois de aplicar as migrações, rode:

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO -f database/security/verificar_permissoes_to.sql
```

Todas as linhas devem retornar `OK`. O script confirma que `zorion_to` lê o
paciente, escreve apenas nas tabelas TO e não toca em estoque, prescrição,
usuários ou no cadastro do paciente. Também confere que médico e enfermagem
conseguem ler o resumo de TO sem poder alterá-lo.

## 6. Conferir o Serviço Social

Depois de aplicar as migrações, rode:

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO -f database/security/verificar_permissoes_ss.sql
```

Todas as linhas devem retornar `OK`. O script confirma que `zorion_ss` lê o
paciente, escreve apenas nas tabelas `SS*` e não toca em estoque, prescrição,
usuários ou no cadastro do paciente. Também confere que médico, enfermagem e TO
conseguem ler o resumo social sem poder alterá-lo.

## 7. Importante

- O app Rust ainda conecta sem TLS. Para produção, ativar TLS é o próximo passo.
- O `test_postgres_connection` só executa o schema automático quando o usuário é `postgres`. Usuários de edição não criam tabelas.
- As migrações devem ser aplicadas pelo administrador, não pelo app da diretoria.
