mod auth;
mod config;
mod db;
mod policy;
mod printer;
mod sync;
use std::process::Command;
use tauri::Manager;

#[tauri::command]
fn speak_pt_br(text: String) -> Result<(), String> {
  let clean = text.trim().to_string();
  if clean.is_empty() {
    return Ok(());
  }

  #[cfg(target_os = "linux")]
  {
    // Encerra eventual narração anterior para não sobrepor vozes
    let _ = Command::new("pkill").arg("-x").arg("espeak-ng").status();
    // Usa espeak-ng diretamente com voz pt-br (evita bug do WebKitGTK/speech-dispatcher que cai em Afrikaans)
    if Command::new("espeak-ng")
      .args(["-v", "pt-br", "-s", "145", "--", &clean])
      .spawn()
      .is_ok()
    {
      return Ok(());
    }
    if Command::new("spd-say")
      .args(["-C"])
      .status()
      .is_ok()
    {}
    if Command::new("spd-say")
      .args(["-l", "pt", "--", &clean])
      .spawn()
      .is_ok()
    {
      return Ok(());
    }
    return Err("tts_linux_unavailable".to_string());
  }

  #[cfg(not(target_os = "linux"))]
  {
    // No Windows/macOS o WebView2/WKWebView possui vozes nativas pt-BR de alta qualidade
    Err("use_browser_tts".to_string())
  }
}

#[tauri::command]
fn stop_speak_pt_br() -> Result<(), String> {
  #[cfg(target_os = "linux")]
  {
    let _ = Command::new("pkill").arg("-x").arg("espeak-ng").status();
    let _ = Command::new("spd-say").arg("-C").status();
  }
  Ok(())
}

/// Decide se o compositing acelerado do WebKitGTK deve ser desligado.
///
/// Devolve `true` apenas quando o usuário não definiu a variável de ambiente.
/// Assim, `WEBKIT_DISABLE_COMPOSITING_MODE=0` continua reativando o compositing
/// acelerado em máquinas onde ele funciona.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
fn precisa_desativar_compositing(valor_atual: Option<&str>) -> bool {
  valor_atual.is_none()
}

/// Algumas combinações de driver de vídeo + Mesa entregam uma janela totalmente
/// branca no WebKitGTK (o DOM carrega, mas nada é pintado). Desligar o compositing
/// acelerado faz o conteúdo voltar a aparecer. A variável de ambiente do usuário
/// sempre tem prioridade.
///
/// Deve rodar no início de `run()`, antes de qualquer thread ou webview, porque
/// `set_var` não é seguro com outras threads lendo o ambiente ao mesmo tempo.
#[cfg(target_os = "linux")]
fn ajustar_renderizacao_linux() {
  if precisa_desativar_compositing(
    std::env::var("WEBKIT_DISABLE_COMPOSITING_MODE")
      .ok()
      .as_deref(),
  ) {
    std::env::set_var("WEBKIT_DISABLE_COMPOSITING_MODE", "1");
  }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  #[cfg(target_os = "linux")]
  ajustar_renderizacao_linux();

  tauri::Builder::default()
    .plugin(tauri_plugin_log::Builder::new().level(log::LevelFilter::Info).build())
    .plugin(tauri_plugin_dialog::init())
    .setup(|_app| {
      config::inicializar(_app.handle());

      #[cfg(desktop)]
      if let Some(window) = _app.get_webview_window("main") {
          let _ = window.maximize();
      }
      Ok(())
    })
    .invoke_handler(tauri::generate_handler![
      sync::test_postgres_connection,
      sync::query_postgres,
      sync::query_postgres_params,
      sync::execute_postgres,
      sync::execute_postgres_params,
      sync::start_db_listener,
      config::salvar_configuracao_servidor,
      config::carregar_configuracao_servidor,
      auth::hash_password,
      auth::autenticar_usuario,
      auth::validar_sessao,
      auth::encerrar_sessao,
      printer::enviar_hl7_tracker,
      printer::enviar_raw_impressora,
      printer::gravar_arquivo_etiqueta_txt,
      speak_pt_br,
      stop_speak_pt_br
    ])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
  use super::precisa_desativar_compositing;

  #[test]
  fn desativa_compositing_quando_variavel_nao_existe() {
    assert!(precisa_desativar_compositing(None));
  }

  #[test]
  fn respeita_escolha_explicita_do_usuario() {
    assert!(!precisa_desativar_compositing(Some("0")));
    assert!(!precisa_desativar_compositing(Some("1")));
  }
}

