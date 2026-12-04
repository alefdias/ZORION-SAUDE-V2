//! Conexão e conversão de valores compartilhadas pelos comandos de banco.
//!
//! A conexão é montada com `postgres::Config` em vez de concatenar uma
//! *connection string*: senha com espaço, `'` ou `=` não consegue mais
//! injetar opções como `hostaddr`/`sslmode` (H2).

use postgres::types::ToSql;
use postgres::{Client, NoTls};
use serde_json::Value;
use std::time::Duration;

/// Abre uma conexão com o PostgreSQL do hospital.
///
/// Enquanto a Onda 3 não conclui o TLS, a conexão continua em `NoTls`.
pub fn conectar(ip: &str, db_name: &str, user: &str, password: &str) -> Result<Client, String> {
    let mut config = postgres::Config::new();
    config
        .host(ip)
        .user(user)
        .password(password)
        .dbname(db_name)
        .application_name("zorion-saude")
        .connect_timeout(Duration::from_secs(3));

    config
        .connect(NoTls)
        .map_err(|erro| format!("Conexão falhou: {}", erro))
}

/// Converte uma linha do PostgreSQL em um objeto JSON.
pub fn linha_para_json(linha: &postgres::Row) -> Value {
    let mut mapa = serde_json::Map::new();

    for coluna in linha.columns() {
        let nome = coluna.name();
        let tipo = coluna.type_();
        let valor: Value = match tipo.name() {
            "bool" => linha
                .try_get::<_, bool>(nome)
                .ok()
                .map(Value::from)
                .unwrap_or(Value::Null),
            "int2" => linha
                .try_get::<_, i16>(nome)
                .ok()
                .map(Value::from)
                .unwrap_or(Value::Null),
            "int4" => linha
                .try_get::<_, i32>(nome)
                .ok()
                .map(Value::from)
                .unwrap_or(Value::Null),
            "int8" => linha
                .try_get::<_, i64>(nome)
                .ok()
                .map(Value::from)
                .unwrap_or(Value::Null),
            "float4" => linha
                .try_get::<_, f32>(nome)
                .ok()
                .map(Value::from)
                .unwrap_or(Value::Null),
            "float8" => linha
                .try_get::<_, f64>(nome)
                .ok()
                .map(Value::from)
                .unwrap_or(Value::Null),
            "timestamp" | "timestamptz" => linha
                .try_get::<_, chrono::DateTime<chrono::Utc>>(nome)
                .ok()
                .map(|data| Value::from(data.to_rfc3339()))
                .or_else(|| {
                    linha
                        .try_get::<_, chrono::NaiveDateTime>(nome)
                        .ok()
                        .map(|data| Value::from(data.to_string()))
                })
                .unwrap_or(Value::Null),
            "date" => linha
                .try_get::<_, chrono::NaiveDate>(nome)
                .ok()
                .map(|data| Value::from(data.to_string()))
                .unwrap_or(Value::Null),
            _ => linha
                .try_get::<_, String>(nome)
                .ok()
                .map(Value::from)
                .unwrap_or(Value::Null),
        };

        mapa.insert(nome.to_string(), valor);
    }

    Value::Object(mapa)
}

/// Converte parâmetros JSON em valores aceitos pelo driver.
///
/// O tipo final é decidido pelo PostgreSQL a partir do `$n`; por isso as
/// consultas parametrizadas usam cast explícito (`$1::text`, `$1::uuid`).
pub fn valores_para_sql(parametros: &[Value]) -> Vec<Box<dyn ToSql + Sync>> {
    parametros
        .iter()
        .map(|valor| -> Box<dyn ToSql + Sync> {
            match valor {
                Value::Null => Box::new(None::<String>),
                Value::Bool(boleano) => Box::new(*boleano),
                Value::Number(numero) => {
                    if let Some(inteiro) = numero.as_i64() {
                        Box::new(inteiro)
                    } else if let Some(flutuante) = numero.as_f64() {
                        Box::new(flutuante)
                    } else {
                        Box::new(numero.to_string())
                    }
                }
                Value::String(texto) => Box::new(texto.clone()),
                outro => Box::new(outro.to_string()),
            }
        })
        .collect()
}

/// Executa uma consulta parametrizada devolvendo as linhas em JSON.
pub fn consultar(
    cliente: &mut Client,
    sql: &str,
    parametros: &[Value],
) -> Result<Vec<Value>, String> {
    let valores = valores_para_sql(parametros);
    let referencias: Vec<&(dyn ToSql + Sync)> = valores.iter().map(|valor| valor.as_ref()).collect();
    let linhas = cliente
        .query(sql, &referencias)
        .map_err(|erro| format!("Query falhou: {}", erro))?;
    Ok(linhas.iter().map(linha_para_json).collect())
}

/// Executa um comando parametrizado e devolve a quantidade de linhas afetadas.
pub fn executar(cliente: &mut Client, sql: &str, parametros: &[Value]) -> Result<u64, String> {
    let valores = valores_para_sql(parametros);
    let referencias: Vec<&(dyn ToSql + Sync)> = valores.iter().map(|valor| valor.as_ref()).collect();
    cliente
        .execute(sql, &referencias)
        .map_err(|erro| format!("Execute falhou: {}", erro))
}
