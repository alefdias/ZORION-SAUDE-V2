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

/// Envia bytes RAW (ZPL, TSPL, EZPL ou ESC/POS) diretamente para qualquer
/// impressora térmica em rede / print server (ex.: porta TCP 9100).
pub fn enviar_raw(host: &str, porta: u16, dados: &[u8]) -> Result<String, String> {
    let host = host.trim();
    if host.is_empty() {
        return Err("host_vazio: informe o IP da impressora térmica.".to_string());
    }
    if porta == 0 {
        return Err("porta_invalida: informe uma porta TCP válida (ex.: 9100).".to_string());
    }
    if dados.is_empty() {
        return Err("dados_vazios: nenhum comando para imprimir.".to_string());
    }

    let endereco = format!("{}:{}", host, porta);
    let mut addrs = endereco
        .to_socket_addrs()
        .map_err(|e| format!("endereco_invalido: {}", e))?;
    let sock = addrs
        .next()
        .ok_or_else(|| "endereco_invalido: host não resolvido.".to_string())?;

    let mut stream = TcpStream::connect_timeout(&sock, Duration::from_secs(5))
        .map_err(|e| format!("conexao_recusada: {}", e))?;
    stream.set_write_timeout(Some(Duration::from_secs(10))).ok();
    stream
        .write_all(dados)
        .map_err(|e| format!("envio_falhou: {}", e))?;
    stream.flush().map_err(|e| format!("flush_falhou: {}", e))?;

    Ok(format!("enviado:{} bytes", dados.len()))
}

#[tauri::command]
pub async fn enviar_raw_impressora(
    host: String,
    porta: u16,
    dados: Vec<u8>,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || enviar_raw(&host, porta, &dados))
        .await
        .map_err(|erro| erro.to_string())?
}

/// Grava o arquivo `.txt` com a etiqueta inicial do lote na pasta compartilhada
/// monitorada pelo software da etiquetadora.
#[tauri::command]
pub async fn gravar_arquivo_etiqueta_txt(
    pasta: String,
    nome_arquivo: String,
    conteudo: String,
) -> Result<String, String> {
    let pasta_limpa = pasta.trim().to_string();
    if pasta_limpa.is_empty() {
        return Err("pasta_vazia: informe o caminho da pasta compartilhada.".to_string());
    }
    let nome_limpo = nome_arquivo
        .trim()
        .replace(['/', '\\', ':', '*', '?', '"', '<', '>', '|'], "_");
    let nome_final = if nome_limpo.is_empty() {
        "etiqueta.txt".to_string()
    } else if nome_limpo.to_lowercase().ends_with(".txt") {
        nome_limpo
    } else {
        format!("{}.txt", nome_limpo)
    };

    tauri::async_runtime::spawn_blocking(move || {
        let dir = std::path::Path::new(&pasta_limpa);
        if !dir.exists() {
            std::fs::create_dir_all(dir)
                .map_err(|e| format!("pasta_inacessivel: {} ({})", pasta_limpa, e))?;
        }
        let caminho = dir.join(&nome_final);
        std::fs::write(&caminho, conteudo.as_bytes())
            .map_err(|e| format!("gravacao_falhou: {} ({})", caminho.display(), e))?;
        Ok(caminho.to_string_lossy().to_string())
    })
    .await
    .map_err(|erro| erro.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    /// Sobe um tracker de mentira em uma porta efêmera do loopback.
    ///
    /// A thread lê até o terminador HL7 (`\r`), responde com `resposta` (ou
    /// fecha sem responder quando `None`) e devolve os bytes recebidos.
    fn tracker_de_uma_resposta(
        resposta: Option<&'static [u8]>,
    ) -> (u16, std::thread::JoinHandle<String>) {
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind do tracker falso");
        let porta = listener.local_addr().expect("endereco do tracker").port();

        let servidor = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().expect("accept do cliente");
            stream
                .set_read_timeout(Some(TIMEOUT))
                .expect("timeout de leitura");

            let mut recebido = Vec::new();
            let mut buffer = [0u8; 1024];
            loop {
                match stream.read(&mut buffer) {
                    Ok(0) => break,
                    Ok(lidos) => {
                        recebido.extend_from_slice(&buffer[..lidos]);
                        // A mensagem do app termina em `\r`; a partir daí já
                        // podemos responder, sem esperar o cliente fechar.
                        if recebido.last() == Some(&b'\r') {
                            break;
                        }
                    }
                    Err(_) => break,
                }
            }

            if let Some(dados) = resposta {
                let _ = stream.write_all(dados);
                let _ = stream.flush();
            }

            String::from_utf8_lossy(&recebido).to_string()
        });

        (porta, servidor)
    }

    #[test]
    fn envia_hl7_e_le_resposta_do_tracker() {
        let (porta, servidor) = tracker_de_uma_resposta(Some(b"OK"));
        let mensagem = concat!(
            "MSH|^~\\&|ZORION|FARMACIA|TRACKER|ETIQUETADORA|20261205140309||ZLB^Z01|ETQ-1|P|2.5\r",
            "ZLB|1|123+001|DIPIRONA|500MG|L001|12/2026|N|N\r",
            "ZLB|2|123+002|DIPIRONA|500MG|L001|12/2026|N|N\r"
        );

        let resposta = enviar("127.0.0.1", porta, mensagem).expect("envio ao tracker");
        let recebido = servidor.join().expect("thread do tracker");

        assert_eq!(resposta, "OK");
        assert_eq!(recebido, mensagem.to_string());
    }

    #[test]
    fn resposta_vazia_do_tracker_e_sucesso() {
        let (porta, servidor) = tracker_de_uma_resposta(None);

        let resposta =
            enviar("127.0.0.1", porta, "MSH|^~\\&|ZORION\r").expect("envio ao tracker");
        servidor.join().expect("thread do tracker");

        assert_eq!(resposta, "");
    }

    #[test]
    fn tracker_desligado_retorna_erro_de_conexao() {
        // Reserva uma porta e libera em seguida: ninguém escutando nela.
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind temporario");
        let porta = listener.local_addr().expect("endereco temporario").port();
        drop(listener);

        let erro = enviar("127.0.0.1", porta, "MSH|^~\\&|ZORION\r")
            .expect_err("conexao deveria falhar");
        assert!(
            erro.starts_with("conexao_falhou"),
            "erro inesperado: {erro}"
        );
    }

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
