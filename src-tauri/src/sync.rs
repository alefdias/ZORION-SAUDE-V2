//! Comandos de banco expostos ao renderer.
//!
//! Credenciais não chegam mais pela webview: os comandos leem a configuração
//! do cofre do sistema (`config`) e abrem a conexão com `postgres::Config`.
//! Toda instrução genérica passa antes pelo gate de `policy`.

use crate::{config, db, policy};
use fallible_iterator::FallibleIterator;
use serde_json::Value;
use tauri::Emitter;

#[tauri::command]
pub async fn test_postgres_connection(
    ip: String,
    db_name: String,
    password: Option<String>,
    user: Option<String>,
) -> Result<String, String> {
    let pg_user = user.unwrap_or_else(|| "postgres".to_string());
    let pode_inicializar_schema = pg_user == "postgres";

    let senha = match password.map(|valor| valor.trim().to_string()) {
        Some(valor) if !valor.is_empty() => valor,
        _ => config::obter()?.password,
    };

    tauri::async_runtime::spawn_blocking(move || {
        let mut client = db::conectar(&ip, &db_name, &pg_user, &senha)?;

        client
            .query("SELECT 1", &[])
            .map_err(|erro| format!("Conectado, mas falhou ao executar query: {}", erro))?;

        if pode_inicializar_schema {
            // Cria as tabelas necessárias automaticamente. O schema é um
            // recurso compilado no binário, não vem do renderer.
            let schema = include_str!("../../database/001_initial_schema.sql");
            if client.batch_execute(schema).is_err() {
                let mut fatal = None;
                for stmt in schema.split(';') {
                    let trimmed = stmt.trim();
                    if trimmed.is_empty() {
                        continue;
                    }
                    if let Err(erro) = client.batch_execute(trimmed) {
                        let mensagem = erro.to_string();
                        let duplicado = mensagem.contains("already exists")
                            || mensagem.contains("duplicate")
                            || mensagem.contains("unique constraint");
                        if !duplicado && trimmed.to_uppercase().starts_with("CREATE TABLE") {
                            fatal = Some(format!(
                                "Erro ao criar tabela ({}): {}",
                                trimmed.chars().take(60).collect::<String>(),
                                mensagem
                            ));
                        }
                    }
                }
                if let Some(mensagem) = fatal {
                    return Err(format!(
                        "Conectado, mas falhou ao inicializar tabelas: {}",
                        mensagem
                    ));
                }
            }
        }

        let mensagem = if pode_inicializar_schema {
            "Conexão bem-sucedida e banco de dados inicializado!"
        } else {
            "Conexão bem-sucedida!"
        };

        Ok(mensagem.to_string())
    })
    .await
    .map_err(|erro| erro.to_string())?
}

#[tauri::command]
pub async fn query_postgres(query: String) -> Result<Vec<Value>, String> {
    policy::validar(&query)?;
    let config = config::obter()?;

    tauri::async_runtime::spawn_blocking(move || {
        let mut cliente = db::conectar(
            &config.ip,
            &config.db_name,
            &config.user,
            &config.password,
        )?;
        db::consultar(&mut cliente, &query, &[])
    })
    .await
    .map_err(|erro| erro.to_string())?
}

#[tauri::command]
pub async fn query_postgres_params(
    query: String,
    params: Vec<Value>,
) -> Result<Vec<Value>, String> {
    policy::validar(&query)?;
    let config = config::obter()?;

    tauri::async_runtime::spawn_blocking(move || {
        let mut cliente = db::conectar(
            &config.ip,
            &config.db_name,
            &config.user,
            &config.password,
        )?;
        db::consultar(&mut cliente, &query, &params)
    })
    .await
    .map_err(|erro| erro.to_string())?
}

#[tauri::command]
pub async fn execute_postgres(query: String) -> Result<u64, String> {
    policy::validar(&query)?;
    let config = config::obter()?;

    tauri::async_runtime::spawn_blocking(move || {
        let mut cliente = db::conectar(
            &config.ip,
            &config.db_name,
            &config.user,
            &config.password,
        )?;
        cliente
            .batch_execute(&query)
            .map_err(|erro| format!("Execute falhou: {}", erro))?;
        let _ = cliente.batch_execute("NOTIFY app_update");
        Ok(1)
    })
    .await
    .map_err(|erro| erro.to_string())?
}

#[tauri::command]
pub async fn execute_postgres_params(
    query: String,
    params: Vec<Value>,
) -> Result<u64, String> {
    policy::validar(&query)?;
    let config = config::obter()?;

    tauri::async_runtime::spawn_blocking(move || {
        let mut cliente = db::conectar(
            &config.ip,
            &config.db_name,
            &config.user,
            &config.password,
        )?;
        let afetadas = db::executar(&mut cliente, &query, &params)?;
        let _ = cliente.batch_execute("NOTIFY app_update");
        Ok(afetadas)
    })
    .await
    .map_err(|erro| erro.to_string())?
}

#[tauri::command]
pub async fn start_db_listener(app: tauri::AppHandle) -> Result<(), String> {
    let config = config::obter()?;

    std::thread::spawn(move || loop {
        let mut client = match db::conectar(
            &config.ip,
            &config.db_name,
            &config.user,
            &config.password,
        ) {
            Ok(cliente) => cliente,
            Err(_) => {
                std::thread::sleep(std::time::Duration::from_secs(3));
                continue;
            }
        };

        if client
            .batch_execute("LISTEN app_update; LISTEN table_change; LISTEN nova_admissao;")
            .is_err()
        {
            std::thread::sleep(std::time::Duration::from_secs(3));
            continue;
        }

        loop {
            if client.execute("SELECT 1", &[]).is_err() {
                break;
            }

            let mut houve_atualizacao = false;
            let mut novas_admissoes = Vec::new();
            {
                let mut notificacoes = client.notifications();
                let mut iterador =
                    notificacoes.timeout_iter(std::time::Duration::from_millis(100));
                while let Ok(Some(notificacao)) = iterador.next() {
                    if notificacao.channel() == "nova_admissao" {
                        novas_admissoes.push(notificacao.payload().to_string());
                    } else {
                        houve_atualizacao = true;
                    }
                }
            }

            for payload in novas_admissoes {
                let _ = app.emit("nova_admissao", payload);
            }

            if houve_atualizacao {
                let _ = app.emit("db_update", "update");
            }

            std::thread::sleep(std::time::Duration::from_millis(1500));
        }

        std::thread::sleep(std::time::Duration::from_secs(3));
    });

    Ok(())
}
