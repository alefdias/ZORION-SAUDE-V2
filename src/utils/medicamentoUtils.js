/**
 * Utilitários de identificação do medicamento.
 *
 * O código do medicamento é apenas numérico (ex.: 0001, 5001). O prefixo
 * legado `MED-` ainda pode existir em registros antigos do banco; por isso a
 * exibição e a geração sempre normalizam para o número.
 */

/** Remove o prefixo legado `MED-` e devolve apenas o número do medicamento. */
export function formatarCodigoMedicamento(codigo) {
  const texto = String(codigo ?? "").trim();
  if (!texto) return "";
  const encontrado = texto.match(/^(?:MED-?)?(\d+)$/i);
  return encontrado ? encontrado[1] : texto;
}

/** Extrai o número inteiro do código (aceita `MED-0001` e `0001`). */
export function numeroCodigoMedicamento(codigo) {
  const numero = formatarCodigoMedicamento(codigo);
  return /^\d+$/.test(numero) ? parseInt(numero, 10) : 0;
}
