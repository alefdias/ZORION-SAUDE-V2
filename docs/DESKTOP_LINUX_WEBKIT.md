# Janela branca no Linux / no Tauri

## Sintoma

A janela do aplicativo abre **totalmente branca**: nenhum texto, logo ou tela de
carregamento aparece. O processo está vivo, o Vite recebe a requisição e o
`#root` fica vazio.

## Causa principal (Tauri): `freezePrototype` + recharts/d3

O `src-tauri/tauri.conf.json` tinha `"freezePrototype": true`. Essa opção congela
`Object.prototype` e `Array.prototype` para reduzir risco de *prototype
pollution*. O problema é que o `d3-color` (usado pelo `recharts`) faz, no boot:

```js
prototype.constructor = constructor;
```

Com `Object.prototype` congelado, `constructor` herdado fica **não gravável** e a
atribuição lança, em modo estrito:

```text
TypeError: Attempted to assign to readonly property.
```

Como o `recharts` é carregado na inicialização, o erro aborta o boot do React e
a janela fica branca. No navegador (`npm run dev:central`) o `freezePrototype` do
Tauri não existe, por isso o mesmo código funciona em `http://localhost:5173`.

### Evidência

Inspecionando o WebView do Tauri (WebKit Inspector):

| Verificação | `freezePrototype: true` | `freezePrototype: false` |
| --- | --- | --- |
| `document.getElementById("root").children.length` | `0` | `3` |
| Texto renderizado | vazio | Dashboard/Catálogo |
| Console | `TypeError: Attempted to assign to readonly property.` em `recharts.js` | sem esse erro |
| Captura do WebView | em branco | renderiza normalmente |

O teste também foi repetido com o compositing acelerado **ligado**
(`WEBKIT_DISABLE_COMPOSITING_MODE=0`) e a tela continuou renderizando, o que
confirma que o problema não era o compositor do WebKitGTK.

### Correção

`src-tauri/tauri.conf.json`:

```json
"security": {
  "csp": "...",
  "freezePrototype": false
}
```

A CSP estrita continua ativa; a proteção de `freezePrototype` foi trocada pela
compatibilidade com o `d3-color`. Se um dia for necessário reativá-la, será
preciso antes tornar o `d3-color` compatível (por exemplo, trocando a atribuição
por `Object.defineProperty`) ou remover o `recharts` do bundle inicial.

## Causa secundária (WebKitGTK): compositing/DMA-BUF

Em algumas combinações de driver de vídeo + Mesa, o WebKitGTK também pode abrir
branco por falha de compositing. Se, com `freezePrototype: false`, a janela
continuar branca, teste os diagnósticos abaixo **um por vez**:

```bash
# Desliga o compositing acelerado
WEBKIT_DISABLE_COMPOSITING_MODE=1 npm run tauri:dev:central

# Desliga o renderizador DMA-BUF (WebKitGTK 2.42+)
WEBKIT_DISABLE_DMABUF_RENDERER=1 npm run tauri:dev:central

# Força OpenGL por software
LIBGL_ALWAYS_SOFTWARE=1 npm run tauri:dev:central
```

O binário Tauri já define `WEBKIT_DISABLE_COMPOSITING_MODE=1` por padrão no Linux
(`src-tauri/src/lib.rs`, `ajustar_renderizacao_linux`). Para reativar o
compositing acelerado:

```bash
WEBKIT_DISABLE_COMPOSITING_MODE=0 npm run tauri:dev:central
```

## Como confirmar que o problema é do Tauri e não do frontend

1. Rode `npm run dev:central` e abra `http://localhost:5173` no navegador.
2. Se a interface aparecer no navegador, o código do frontend está OK.
3. Abra o WebView do Tauri com o inspector:

```bash
WEBKIT_INSPECTOR_HTTP_SERVER=127.0.0.1:9223 npm run tauri:dev:central
```

Abra `http://127.0.0.1:9223/` e clique em **Inspect** para ver o console real do
WebView. Erros que só acontecem dentro do Tauri (CSP, `freezePrototype`, APIs
ausentes no WebKit) aparecem ali.
