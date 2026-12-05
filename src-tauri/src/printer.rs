//! Envio de mensagens HL7 ao tracker de etiquetas.
//!
//! O tracker do fornecedor é o único que conversa com a impressora. Este
//! módulo apenas abre uma conexão TCP curta, envia a mensagem e devolve a
//! resposta do tracker (vazia, `OK` ou um código de erro).
//!
//! Timeouts curtos evitam que uma tela travada espere indefinidamente por um
//! tracker desligado. A mensagem é limitada para não transformar a conexão em
//! um canal arbitrário de dados.

use std::io::{Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
use std::time::Duration;

const TIMEOUT: Duration = Duration::from_secs(5);
const TAMANHO_MAXIMO_MENSAGEM: usize = 512 * 1024;
const TAMANHO_MAXIMO_HOST: usize = 253;

fn validar_host(host: &str) -> Result<(), String> {
    let host = host.trim();

    if host.is_empty() {
        return Err("host_vazio".to_string());
    }
    if host.len() > TAMANHO_MAXIMO_HOST {
        return Err("host_longo".to_string());
    }
    if !host
        .chars()
        .all(|caractere| caractere.is_ascii_alphanumeric() || matches!(caractere, '.' | '-' | ':' | '[' | ']'))
    {
        return Err("host_invalido".to_string());
    }

    Ok(())
}

fn validar_porta(porta: u16) -> Result<(), String> {
    if porta == 0 {
        return Err("porta_invalida".to_string());
    }
    Ok(())
}

fn validar_mensagem(mensagem: &str) -> Result<(), String> {
    if mensagem.trim().is_empty() {
        return Err("mensagem_vazia".to_string());
    }
    if mensagem.len() > TAMANHO_MAXIMO_MENSAGEM {
        return Err("mensagem_grande".to_string());
    }
    Ok(())
}

fn enviar(host: &str, porta: u16, mensagem: &str) -> Result<String, String> {
    validar_host(host)?;
    validar_porta(porta)?;
    validar_mensagem(mensagem)?;

    let endereco = format!("{}:{}", host.trim(), porta);
    let alvo = endereco
        .to_socket_addrs()
        .map_err(|erro| format!("endereco_invalido: {}", erro))?
        .next()
        .ok_or_else(|| "endereco_invalido".to_string())?;

    let mut stream = TcpStream::connect_timeout(&alvo, TIMEOUT)
        .map_err(|erro| format!("conexao_falhou: {}", erro))?;
    stream
        .set_write_timeout(Some(TIMEOUT))
        .map_err(|erro| format!("timeout_invalido: {}", erro))?;
    stream
        .set_read_timeout(Some(TIMEOUT))
        .map_err(|erro| format!("timeout_invalido: {}", erro))?;

    stream
        .write_all(mensagem.as_bytes())
        .map_err(|erro| format!("envio_falhou: {}", erro))?;
    stream
        .flush()
        .map_err(|erro| format!("envio_falhou: {}", erro))?;

    let mut buffer = [0u8; 1024];
    match stream.read(&mut buffer) {
        Ok(0) => Ok(String::new()),
        Ok(lidos) => Ok(String::from_utf8_lossy(&buffer[..lidos]).trim().to_string()),
        Err(erro)
            if matches!(
                erro.kind(),
                std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut
            ) =>
        {
            // O tracker pode imprimir sem responder. Silêncio não é falha.
            Ok(String::new())
        }
        Err(erro) => Err(format!("leitura_falhou: {}", erro)),
    }
}

#[tauri::command]
pub async fn enviar_hl7_tracker(
    host: String,
    porta: u16,
    mensagem: String,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || enviar(&host, porta, &mensagem))
        .await
        .map_err(|erro| erro.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn aceita_hosts_validos() {
        assert!(validar_host("127.0.0.1").is_ok());
        assert!(validar_host("tracker.local").is_ok());
        assert!(validar_host("[::1]").is_ok());
    }

    #[test]
    fn rejeita_hosts_invalidos() {
        assert!(validar_host("").is_err());
        assert!(validar_host("   ").is_err());
        assert!(validar_host("host com espaco").is_err());
        assert!(validar_host("host;rm").is_err());
        assert!(validar_host(&"a".repeat(TAMANHO_MAXIMO_HOST + 1)).is_err());
    }

    #[test]
    fn rejeita_porta_zero() {
        assert!(validar_porta(0).is_err());
        assert!(validar_porta(21000).is_ok());
    }

    #[test]
    fn rejeita_mensagem_vazia_ou_grande() {
        assert!(validar_mensagem("").is_err());
        assert!(validar_mensagem("   ").is_err());
        assert!(validar_mensagem("MSH|^~\\&|ZORION").is_ok());
        assert!(validar_mensagem(&"a".repeat(TAMANHO_MAXIMO_MENSAGEM + 1)).is_err());
    }
}
