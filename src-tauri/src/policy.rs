//! Política de SQL aplicada aos comandos genéricos (`query_postgres` e
//! `execute_postgres`).
//!
//! O objetivo é reduzir o raio de dano de C1 enquanto a camada tipada não
//! substitui o proxy SQL: mesmo com a webview comprometida, o renderer deixa
//! de conseguir destruir tabelas, conceder privilégios, ler arquivos do
//! servidor ou consultar hashes de senha do PostgreSQL.
//!
//! A lista é intencionalmente conservadora. O aplicativo só precisa de
//! `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `WITH`, transações, `NOTIFY` e do
//! subconjunto de DDL usado por `ensureTableQuery` (`CREATE TABLE IF NOT
//! EXISTS`, `CREATE INDEX IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN` e
//! `ALTER COLUMN ... DROP NOT NULL`).

const PREFIXOS_PERIGOSOS: &[&str] = &[
    "DROP",
    "TRUNCATE",
    "GRANT",
    "REVOKE",
    "COPY",
    "DO",
    "CALL",
    "VACUUM",
    "REINDEX",
    "CLUSTER",
    "COMMENT",
    "SECURITY",
    "REASSIGN",
    "REFRESH",
    "IMPORT",
    "SET ROLE",
    "SET SESSION AUTHORIZATION",
    "ALTER SYSTEM",
    "ALTER ROLE",
    "ALTER USER",
    "ALTER DATABASE",
    "CREATE ROLE",
    "CREATE USER",
    "CREATE EXTENSION",
    "CREATE FUNCTION",
    "CREATE PROCEDURE",
    "CREATE TRIGGER",
    "CREATE POLICY",
    "CREATE SCHEMA",
    "CREATE DATABASE",
    "CREATE SERVER",
    "CREATE FOREIGN",
    "CREATE PUBLICATION",
    "CREATE SUBSCRIPTION",
];

const TRECHOS_PERIGOSOS: &[&str] = &[
    "PG_READ_FILE",
    "PG_READ_BINARY_FILE",
    "PG_LS_DIR",
    "PG_STAT_FILE",
    "LO_IMPORT",
    "LO_EXPORT",
    "DBLINK",
    "PG_SHADOW",
    "PG_AUTHID",
    "PG_USER",
    "PG_SLEEP",
    "PG_TERMINATE_BACKEND",
    "PG_CANCEL_BACKEND",
    "SET ROLE",
    "SET SESSION AUTHORIZATION",
    "ALTER SYSTEM",
];

const PREFIXOS_PERMITIDOS: &[&str] = &[
    "SELECT",
    "WITH",
    "INSERT",
    "UPDATE",
    "DELETE",
    "BEGIN",
    "START TRANSACTION",
    "COMMIT",
    "ROLLBACK",
    "NOTIFY",
    "SHOW",
    "EXPLAIN",
    "CREATE TABLE IF NOT EXISTS",
    "CREATE INDEX IF NOT EXISTS",
    "CREATE UNIQUE INDEX IF NOT EXISTS",
    "ALTER TABLE",
];

/// Remove comentários e literais de texto para que palavras-chave escondidas
/// dentro de strings não disparem falsos positivos (nem sirvam de disfarce).
fn normalizar(sql: &str) -> String {
    let bytes = sql.as_bytes();
    let mut saida = String::with_capacity(sql.len());
    let mut i = 0;

    while i < bytes.len() {
        let atual = bytes[i];
        let proximo = bytes.get(i + 1).copied();

        // Comentário de linha
        if atual == b'-' && proximo == Some(b'-') {
            while i < bytes.len() && bytes[i] != b'\n' {
                i += 1;
            }
            saida.push(' ');
            continue;
        }

        // Comentário de bloco
        if atual == b'/' && proximo == Some(b'*') {
            i += 2;
            while i + 1 < bytes.len() && !(bytes[i] == b'*' && bytes[i + 1] == b'/') {
                i += 1;
            }
            i = (i + 2).min(bytes.len());
            saida.push(' ');
            continue;
        }

        // Literais entre aspas simples (trata '' como escape)
        if atual == b'\'' {
            i += 1;
            while i < bytes.len() {
                if bytes[i] == b'\'' {
                    if bytes.get(i + 1) == Some(&b'\'') {
                        i += 2;
                        continue;
                    }
                    i += 1;
                    break;
                }
                i += 1;
            }
            saida.push_str("''");
            continue;
        }

        saida.push(atual as char);
        i += 1;
    }

    saida.to_uppercase()
}

/// Valida uma instrução (ou lote) antes de entregá-la ao PostgreSQL.
pub fn validar(sql: &str) -> Result<(), String> {
    let normalizado = normalizar(sql);

    for trecho in TRECHOS_PERIGOSOS {
        if normalizado.contains(trecho) {
            return Err(format!(
                "sql_policy: comando bloqueado pela política de segurança ({})",
                trecho
            ));
        }
    }

    for instrucao in normalizado.split(';') {
        let instrucao = instrucao.trim();
        if instrucao.is_empty() {
            continue;
        }

        if let Some(prefixo) = PREFIXOS_PERIGOSOS
            .iter()
            .find(|prefixo| instrucao.starts_with(*prefixo))
        {
            return Err(format!(
                "sql_policy: instrução bloqueada pela política de segurança ({})",
                prefixo
            ));
        }

        if !PREFIXOS_PERMITIDOS
            .iter()
            .any(|prefixo| instrucao.starts_with(*prefixo))
        {
            return Err(
                "sql_policy: instrução não permitida para o renderer".to_string(),
            );
        }

        // Hash de senha nunca pode ser lido pela webview. A autenticação e a
        // migração de hashes acontecem no processo Rust.
        let leitura = instrucao.starts_with("SELECT")
            || instrucao.starts_with("WITH")
            || instrucao.starts_with("EXPLAIN");
        if leitura && instrucao.contains("SENHA") {
            return Err(
                "sql_policy: leitura da coluna de senha bloqueada pela política de segurança"
                    .to_string(),
            );
        }

        // `ALTER TABLE` só pode adicionar coluna, remover NOT NULL ou definir
        // default. Qualquer outra alteração (tipo, constraint, trigger, owner)
        // fica bloqueada para o renderer.
        if instrucao.starts_with("ALTER TABLE") {
            let adiciona_coluna = instrucao.contains("ADD COLUMN");
            let remove_not_null = instrucao.contains("ALTER COLUMN") && instrucao.contains("DROP NOT NULL");
            let define_default = instrucao.contains("ALTER COLUMN") && instrucao.contains("SET DEFAULT");

            if !(adiciona_coluna || remove_not_null || define_default) {
                return Err(
                    "sql_policy: ALTER TABLE fora do subconjunto permitido".to_string(),
                );
            }

            let proibidos = [
                "DROP COLUMN",
                "DROP CONSTRAINT",
                "OWNER TO",
                "RENAME",
                "SET SCHEMA",
                "SET TABLESPACE",
                "DISABLE TRIGGER",
                "ENABLE TRIGGER",
                "ATTACH PARTITION",
                "DETACH PARTITION",
                " TYPE ",
            ];

            if let Some(proibido) = proibidos.iter().find(|item| instrucao.contains(*item)) {
                return Err(format!(
                    "sql_policy: ALTER TABLE bloqueado pela política de segurança ({})",
                    proibido
                ));
            }

            // A única forma de DROP aceita é `ALTER COLUMN ... DROP NOT NULL`.
            let sem_drop_not_null = instrucao.replace("DROP NOT NULL", "");
            if sem_drop_not_null.contains("DROP") {
                return Err(
                    "sql_policy: DROP em ALTER TABLE bloqueado pela política de segurança"
                        .to_string(),
                );
            }
        }
    }

    Ok(())
}

#[cfg(test)]
mod testes {
    use super::validar;

    #[test]
    fn aceita_consultas_e_crud_do_aplicativo() {
        assert!(validar("SELECT * FROM \"Medicamento\" WHERE deleted_at IS NULL").is_ok());
        assert!(validar(
            "INSERT INTO \"Saida\" (\"id\", \"nome\") VALUES ('x', 'O''Brien'); NOTIFY app_update, 'Saida';"
        )
        .is_ok());
        assert!(validar("BEGIN; UPDATE \"Lote\" SET quantidade = 1; COMMIT;").is_ok());
    }

    #[test]
    fn aceita_ddl_de_ensure_table() {
        assert!(validar("CREATE TABLE IF NOT EXISTS \"Entrada\" (\"id\" TEXT PRIMARY KEY);").is_ok());
        assert!(validar("ALTER TABLE \"Entrada\" ADD COLUMN IF NOT EXISTS \"tipo\" TEXT;").is_ok());
        assert!(validar("ALTER TABLE \"Entrada\" ALTER COLUMN \"lote_id\" DROP NOT NULL;").is_ok());
    }

    #[test]
    fn bloqueia_destruicao_e_escalada() {
        assert!(validar("DROP TABLE \"Usuario\";").is_err());
        assert!(validar("TRUNCATE \"Saida\";").is_err());
        assert!(validar("GRANT ALL ON \"Usuario\" TO PUBLIC;").is_err());
        assert!(validar("ALTER TABLE \"Usuario\" DROP COLUMN \"senha\";").is_err());
        assert!(validar("ALTER TABLE \"Usuario\" ALTER COLUMN \"nome\" TYPE INTEGER;").is_err());
        assert!(validar("ALTER TABLE \"Usuario\" RENAME TO \"X\";").is_err());
        assert!(validar("SELECT * FROM pg_shadow;").is_err());
        assert!(validar("SELECT pg_read_file('/etc/passwd');").is_err());
        assert!(validar("SET ROLE postgres;").is_err());
        assert!(validar("COPY \"Usuario\" TO '/tmp/x';").is_err());
    }

    #[test]
    fn ignora_palavras_perigosas_dentro_de_strings() {
        assert!(validar("INSERT INTO \"Log\" (\"texto\") VALUES ('DROP TABLE x');").is_ok());
    }

    #[test]
    fn bloqueia_leitura_de_hash_de_senha() {
        assert!(validar("SELECT \"senha\" FROM \"Usuario\";").is_err());
        assert!(validar("SELECT senha FROM \"Usuario\";").is_err());
        assert!(validar(
            "UPDATE \"Usuario\" SET \"senha\" = '$argon2id$v=19$m=1,t=1,p=1$x$y' WHERE \"id\" = '1';"
        )
        .is_ok());
    }
}
