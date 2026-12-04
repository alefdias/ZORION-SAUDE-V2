//! Configuração do servidor PostgreSQL.
//!
//! A senha do banco deixa de viver no `localStorage` (legível por qualquer
//! script na webview) e passa a ser guardada no cofre do sistema operacional
//! (Windows Credential Manager / macOS Keychain / keyutils no Linux).
//!
//! O arquivo `server.json` guarda apenas dados não sensíveis (`ip`, banco e
//! usuário) e é criado com permissão `0600` em sistemas Unix. A senha fica
//! somente no cofre e no cache em memória do processo — nunca é devolvida ao
//! renderer.

use keyring::Entry;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};

const SERVICO_COFRE: &str = "zorion-saude";
const CONTA_COFRE: &str = "postgres";
const ARQUIVO_CONFIG: &str = "server.json";

#[derive(Clone, Debug)]
pub struct ConfigServidor {
    pub ip: String,
    pub db_name: String,
    pub user: String,
    pub password: String,
}

#[derive(Serialize, Deserialize)]
struct ConfigArquivo {
    ip: String,
    db_name: String,
    user: String,
}

static CONFIG: OnceLock<Mutex<Option<ConfigServidor>>> = OnceLock::new();
static DIRETORIO: OnceLock<PathBuf> = OnceLock::new();

fn slot() -> &'static Mutex<Option<ConfigServidor>> {
    CONFIG.get_or_init(|| Mutex::new(None))
}

fn caminho_arquivo() -> Option<PathBuf> {
    DIRETORIO.get().map(|dir| dir.join(ARQUIVO_CONFIG))
}

fn entrada_cofre() -> Result<Entry, String> {
    Entry::new(SERVICO_COFRE, CONTA_COFRE).map_err(|erro| erro.to_string())
}

/// Carrega a configuração do disco e do cofre. Chamado no `setup()` do Tauri.
pub fn inicializar(app: &tauri::AppHandle) {
    use tauri::Manager;

    if let Ok(dir) = app.path().app_config_dir() {
        let _ = fs::create_dir_all(&dir);
        let _ = DIRETORIO.set(dir);
    }

    recarregar();
}

/// Relê `server.json` e a senha do cofre para o cache em memória.
pub fn recarregar() {
    let Some(caminho) = caminho_arquivo() else {
        return;
    };

    let Ok(conteudo) = fs::read_to_string(&caminho) else {
        return;
    };

    let Ok(arquivo) = serde_json::from_str::<ConfigArquivo>(&conteudo) else {
        return;
    };

    let password = entrada_cofre()
        .and_then(|entrada| entrada.get_password().map_err(|erro| erro.to_string()))
        .unwrap_or_default();

    let config = ConfigServidor {
        ip: arquivo.ip,
        db_name: arquivo.db_name,
        user: arquivo.user,
        password,
    };

    if let Ok(mut guarda) = slot().lock() {
        *guarda = Some(config);
    }
}

fn gravar_arquivo(config: &ConfigServidor) -> Result<(), String> {
    let Some(caminho) = caminho_arquivo() else {
        return Err("Diretório de configuração indisponível.".to_string());
    };

    let arquivo = ConfigArquivo {
        ip: config.ip.clone(),
        db_name: config.db_name.clone(),
        user: config.user.clone(),
    };

    let json = serde_json::to_string_pretty(&arquivo)
        .map_err(|erro| format!("Falha ao serializar configuração: {}", erro))?;

    fs::write(&caminho, json).map_err(|erro| format!("Falha ao gravar configuração: {}", erro))?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&caminho, fs::Permissions::from_mode(0o600));
    }

    Ok(())
}

/// Devolve uma cópia da configuração, exigindo senha disponível.
pub fn obter() -> Result<ConfigServidor, String> {
    let config = slot()
        .lock()
        .map_err(|_| "Configuração do servidor indisponível.".to_string())?
        .clone()
        .ok_or_else(|| "Postgres não configurado. Vá em Configurações de Servidor.".to_string())?;

    if config.password.is_empty() {
        return Err(
            "Senha do banco não está no cofre do sistema. Reconecte em Configurações de Servidor."
                .to_string(),
        );
    }

    Ok(config)
}

/// Versão sem senha para o renderer (nunca expõe o segredo).
pub fn resumo(config: &ConfigServidor) -> Value {
    json!({
        "ip": config.ip,
        "dbName": config.db_name,
        "user": config.user,
        "temSenha": !config.password.is_empty(),
    })
}

/// Salva a configuração. A senha vai para o cofre; o arquivo guarda o resto.
/// Se `password` vier vazio, mantém a senha já guardada (permite trocar o IP
/// sem redigitar o segredo).
#[tauri::command]
pub fn salvar_configuracao_servidor(
    ip: String,
    db_name: String,
    user: Option<String>,
    password: Option<String>,
) -> Result<(), String> {
    let ip = ip.trim().to_string();
    let db_name = db_name.trim().to_string();
    let user = user.unwrap_or_else(|| "postgres".to_string()).trim().to_string();

    if ip.is_empty() || db_name.is_empty() {
        return Err("Informe endereço e banco do servidor.".to_string());
    }

    let senha_atual = slot()
        .lock()
        .ok()
        .and_then(|guarda| guarda.as_ref().map(|config| config.password.clone()))
        .unwrap_or_default();

    let senha = password
        .unwrap_or_default()
        .trim()
        .to_string();

    let senha = if senha.is_empty() { senha_atual } else { senha };

    if senha.is_empty() {
        return Err("Informe a senha do servidor.".to_string());
    }

    let config = ConfigServidor {
        ip,
        db_name,
        user,
        password: senha.clone(),
    };

    gravar_arquivo(&config)?;

    // Cofre é best-effort: se o sistema não oferecer um backend, a senha
    // permanece apenas em memória até o próximo reinício.
    if let Ok(entrada) = entrada_cofre() {
        let _ = entrada.set_password(&senha);
    }

    if let Ok(mut guarda) = slot().lock() {
        *guarda = Some(config);
    }

    Ok(())
}

/// Devolve os dados não sensíveis da configuração atual.
#[tauri::command]
pub fn carregar_configuracao_servidor() -> Result<Value, String> {
    if let Some(config) = slot()
        .lock()
        .map_err(|_| "Configuração do servidor indisponível.".to_string())?
        .clone()
    {
        return Ok(resumo(&config));
    }

    Ok(Value::Null)
}
