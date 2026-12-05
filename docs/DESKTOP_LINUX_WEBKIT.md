# Janela branca no Linux (WebKitGTK)

## Sintoma

No Linux, a janela do aplicativo abre **totalmente branca**: nenhum texto, logo ou
tela de carregamento aparece. A aplicação está viva (o processo responde, o
servidor de desenvolvimento recebe a requisição e o DOM é montado normalmente),
apenas nada é desenhado na tela.

## Causa

É uma falha do **compositing acelerado do WebKitGTK** em algumas combinações de
driver de vídeo com o Mesa. O HTML, o CSS e o JavaScript rodam normalmente; o
compositor é que não entrega os quadros para a janela.

Diagnóstico reproduzido nesta máquina (Intel Broadwell + Mesa 26.0.3, Wayland):

| Verificação | Resultado |
| --- | --- |
| DOM carregado no WebKitGTK | OK (tela de carregamento presente no `#root`) |
| Requisição ao Vite | OK (conexão estabelecida pelo `WebKitNetworkProcess`) |
| Captura de pixels do WebView | **em branco** |
| Captura com `WEBKIT_DISABLE_COMPOSITING_MODE=1` | **renderiza corretamente** |

O mesmo comportamento acontece fora do Tauri, em qualquer janela `WebKit2 4.1`,
o que confirma que o problema é do motor de renderização e não do código da
aplicação.

## Correção aplicada

O binário Tauri define a variável automaticamente no Linux, antes de criar a
webview (`src-tauri/src/lib.rs`, função `ajustar_renderizacao_linux`):

```rust
std::env::set_var("WEBKIT_DISABLE_COMPOSITING_MODE", "1");
```

A variável só é definida quando o usuário **não** definiu nada. Para reativar o
compositing acelerado em uma máquina onde ele funciona:

```bash
WEBKIT_DISABLE_COMPOSITING_MODE=0 npm run tauri:dev:central
```

## Alternativa (software GL)

Se for necessário manter o compositing ligado, forçar o OpenGL por software
também resolve:

```bash
LIBGL_ALWAYS_SOFTWARE=1 npm run tauri:dev:central
```

O custo é maior uso de CPU; a correção padrão (compositing desligado) é a mais
leve das duas para o tipo de tela usada pelo sistema.

## Como confirmar que não é a aplicação

No navegador (`npm run dev:central` e abrir `http://localhost:5173`) a interface
aparece normalmente. Se a tela branca só ocorre na janela do Tauri, é este
problema de renderização.
