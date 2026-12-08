/**
 * Reconhecimento de erros estruturais do PostgreSQL (coluna/tabela ausente).
 *
 * O app executa SQL direto em vários fluxos e, quando o banco de um terminal
 * está atrás do schema compilado, o erro chega como texto vindo do backend
 * Rust (`Execute falhou: ...`). Este módulo é puro para poder ser testado sem
 * Tauri/PostgreSQL.
 */

const RE_SCHEMA =
  /42P01|42703|undefined_column|undefined_table|column .* does not exist|relation .* does not exist|não existe|nao existe/i;

/** O erro é "coluna/tabela não existe" (vale tentar corrigir o schema)? */
export function ehErroDeSchema(erro) {
  const texto = String((erro && erro.message) || erro || "");
  return RE_SCHEMA.test(texto);
}

/** Remove o prefixo técnico do backend para a mensagem ficar legível. */
function limparPrefixo(erro) {
  return String((erro && erro.message) || erro || "")
    .replace(/^Execute falhou:\s*/i, "")
    .replace(/^Query falhou:\s*/i, "")
    .trim();
}

/**
 * Mensagem acionável para o operador quando o schema do banco está incompleto
 * mesmo depois da tentativa de auto-correção.
 */
export function mensagemErroSchemaTabela(tabela, erro) {
  return (
    `Banco de dados desatualizado na tabela "${tabela}": ${limparPrefixo(erro)}. ` +
    `Rode o script database/migrations/2026_12_08_etiquetadora_colunas.sql ` +
    `com o usuário postgres e tente novamente.`
  );
}
