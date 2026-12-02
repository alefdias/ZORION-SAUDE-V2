/**
 * Utilitários de impressão segura.
 *
 * Antes, os relatórios eram montados por concatenação de strings e injetados com
 * `document.write`, o que permitia XSS armazenado: um nome de paciente ou de
 * medicamento contendo `<script>` executava código na webview e, por consequência,
 * alcançava o IPC do Tauri.
 *
 * Aqui o documento é montado por quem chama (sempre passando os dados por
 * `escapeHtml`) e carregado em um iframe via `srcdoc`. A CSP da aplicação é
 * herdada pelo iframe, então scripts inline continuam bloqueados.
 */

const HTML_ENTIDADES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Escapa texto para interpolação segura em HTML. */
export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (caractere) => HTML_ENTIDADES[caractere]);
}

const TEMPO_MAXIMO_CARREGAMENTO_MS = 10000;
const TEMPO_LIMPEZA_MS = 1500;

/**
 * Imprime um documento HTML completo em um iframe isolado, sem `document.write`.
 *
 * @param {string} html Documento completo, com os dados já escapados.
 * @returns {HTMLIFrameElement | null}
 */
export function printHtmlDocument(html) {
  if (typeof document === "undefined" || !html) return null;

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.tabIndex = -1;
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "none";
  iframe.style.zIndex = "-9999";

  const remover = () => {
    try {
      iframe.remove();
    } catch {
      /* iframe já removido */
    }
  };

  let impressaoDisparada = false;

  iframe.addEventListener(
    "load",
    () => {
      if (impressaoDisparada) return;
      impressaoDisparada = true;
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (erro) {
        console.error("Falha ao abrir a impressão:", erro);
      }
      setTimeout(remover, TEMPO_LIMPEZA_MS);
    },
    { once: true }
  );

  iframe.srcdoc = html;
  document.body.appendChild(iframe);

  // Se o iframe nunca carregar, não deixa lixo no DOM.
  setTimeout(remover, TEMPO_MAXIMO_CARREGAMENTO_MS);
  return iframe;
}
