//! Autenticação de usuários com Argon2id, bloqueio por tentativas e sessão
//! efêmera mantida em memória no processo Rust.
//!
//! A senha em texto puro nunca trafega para o renderer: a comparação e a
//! migração de hashes legados acontecem aqui. O token de sessão também não é
//! gravado em disco; ele expira sozinho após 8 horas.

use crate::{config, db};
use argon2::password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::Argon2;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use uuid::Uuid;

const MAX_TENTATIVAS: u32 = 5;
const DURACAO_BLOQUEIO: Duration = Duration::from_secs(15 * 60);
const DURACAO_SESSAO: Duration = Duration::from_secs(8 * 60 * 60);

struct Tentativas {
    falhas: u32,
    bloqueado_ate: Option<Instant>,
}

static TENTATIVAS: OnceLock<Mutex<HashMap<String, Tentativas>>> = OnceLock::new();
static SESSOES: OnceLock<Mutex<HashMap<String, Instant>>> = OnceLock::new();

fn tentativas() -> &'static Mutex<HashMap<String, Tentativas>> {
    TENTATIVAS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn sessoes() -> &'static Mutex<HashMap<String, Instant>> {
    SESSOES.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Gera o hash Argon2id de uma senha.
pub fn hash_senha(senha: &str) -> Result<String, String> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(senha.as_bytes(), &salt)
        .map(|hash| hash.to_string())
        .map_err(|erro| format!("Falha ao gerar hash da senha: {}", erro))
}

fn verificar_hash(hash: &str, senha: &str) -> bool {
    match PasswordHash::new(hash) {
        Ok(parsed) => Argon2::default()
            .verify_password(senha.as_bytes(), &parsed)
            .is_ok(),
        Err(_) => false,
    }
}

fn chave(login: &str) -> String {
    login.trim().to_lowercase()
}

fn checar_bloqueio(login: &str) -> Result<(), String> {
    let mut guarda = tentativas()
        .lock()
        .map_err(|_| "Estado de autenticação indisponível.".to_string())?;

    let Some(registro) = guarda.get_mut(&chave(login)) else {
        return Ok(());
    };

    if let Some(ate) = registro.bloqueado_ate {
        if Instant::now() < ate {
            let restante = ate.saturating_duration_since(Instant::now()).as_secs();
            let minutos = (restante / 60).max(1);
            return Err(format!(
                "lockout: muitas tentativas. Tente novamente em {} minuto(s).",
                minutos
            ));
        }
        registro.bloqueado_ate = None;
        registro.falhas = 0;
    }

    Ok(())
}

fn registrar_falha(login: &str) {
    if let Ok(mut guarda) = tentativas().lock() {
        let registro = guarda.entry(chave(login)).or_insert(Tentativas {
            falhas: 0,
            bloqueado_ate: None,
        });
        registro.falhas += 1;
        if registro.falhas >= MAX_TENTATIVAS {
            registro.bloqueado_ate = Some(Instant::now() + DURACAO_BLOQUEIO);
            registro.falhas = 0;
        }
    }
}

fn limpar_tentativas(login: &str) {
    if let Ok(mut guarda) = tentativas().lock() {
        guarda.remove(&chave(login));
    }
}

fn emitir_token() -> String {
    let token = Uuid::new_v4().to_string();
    if let Ok(mut guarda) = sessoes().lock() {
        guarda.insert(token.clone(), Instant::now() + DURACAO_SESSAO);
    }
    token
}

/// Gera um hash Argon2id para ser gravado pelo renderer.
#[tauri::command]
pub async fn hash_password(senha: String) -> Result<String, String> {
    if senha.is_empty() {
        return Err("Senha vazia.".to_string());
    }

    tauri::async_runtime::spawn_blocking(move || hash_senha(&senha))
        .await
        .map_err(|erro| erro.to_string())?
}

/// Valida credenciais no banco e devolve `{ usuario, token }`.
///
/// - `Ok(None)` significa credenciais inválidas.
/// - `Err("lockout: ...")` significa bloqueio temporário por tentativas.
#[tauri::command]
pub async fn autenticar_usuario(login: String, senha: String) -> Result<Option<Value>, String> {
    autenticar(login, senha).await
}

pub async fn autenticar(login: String, senha: String) -> Result<Option<Value>, String> {
    let login = login.trim().to_string();
    if login.is_empty() || senha.is_empty() {
        return Ok(None);
    }

    checar_bloqueio(&login)?;

    let config = config::obter()?;
    let login_busca = login.clone();

    let linhas = tauri::async_runtime::spawn_blocking(move || {
        let mut cliente = db::conectar(
            &config.ip,
            &config.db_name,
            &config.user,
            &config.password,
        )?;

        db::consultar(
            &mut cliente,
            r#"SELECT * FROM "Usuario"
               WHERE "deleted_at" IS NULL
                 AND (lower("login") = lower($1)
                   OR lower("matricula") = lower($1)
                   OR lower("matricula_empresa") = lower($1))
               LIMIT 1"#,
            &[Value::String(login_busca)],
        )
    })
    .await
    .map_err(|erro| erro.to_string())??;

    let Some(mut usuario) = linhas.into_iter().next() else {
        registrar_falha(&login);
        return Ok(None);
    };

    let hash_armazenado = usuario
        .get("senha")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();

    if hash_armazenado.is_empty() {
        registrar_falha(&login);
        return Ok(None);
    }

    let valido = if hash_armazenado.starts_with("$argon2") {
        verificar_hash(&hash_armazenado, &senha)
    } else {
        // Migração transparente de senha legada em texto puro.
        hash_armazenado == senha
    };

    if !valido {
        registrar_falha(&login);
        return Ok(None);
    }

    limpar_tentativas(&login);

    // Se era texto puro, regrava como Argon2id imediatamente.
    if !hash_armazenado.starts_with("$argon2") {
        if let Some(id) = usuario.get("id").and_then(Value::as_str).map(str::to_string) {
            let novo_hash = hash_senha(&senha)?;
            let config = config::obter()?;
            let _ = tauri::async_runtime::spawn_blocking(move || {
                let mut cliente = db::conectar(
                    &config.ip,
                    &config.db_name,
                    &config.user,
                    &config.password,
                )?;
                db::executar(
                    &mut cliente,
                    r#"UPDATE "Usuario" SET "senha" = $1 WHERE "id" = $2"#,
                    &[Value::String(novo_hash), Value::String(id)],
                )?;
                Ok::<(), String>(())
            })
            .await;
        }
    }

    if let Some(mapa) = usuario.as_object_mut() {
        mapa.remove("senha");
    }

    let token = emitir_token();

    Ok(Some(json!({
        "usuario": usuario,
        "token": token,
    })))
}

/// Confere se o token de sessão ainda é válido e não expirou.
#[tauri::command]
pub fn validar_sessao(token: String) -> bool {
    let Ok(mut guarda) = sessoes().lock() else {
        return false;
    };

    let agora = Instant::now();
    guarda.retain(|_, expira| *expira > agora);
    guarda.contains_key(&token)
}

/// Descarta o token de sessão (logout).
#[tauri::command]
pub fn encerrar_sessao(token: String) {
    if let Ok(mut guarda) = sessoes().lock() {
        guarda.remove(&token);
    }
}
