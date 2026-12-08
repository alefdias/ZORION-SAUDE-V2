/**
 * Geradores universais para impressoras térmicas:
 *  - ZPL II (Zebra, Elgin, Argox, Honeywell)
 *  - TSPL / EZPL (Elgin L42 PRO, TSC, Argox OS-214, Godex)
 *  - ESC/POS (Epson TM-T20, Bematech, Elgin i9, Daruma, Tanca — 80mm / 58mm)
 */

export function sanitizarAsciiTermica(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function textoParaBytes(texto) {
  const bytes = [];
  for (let i = 0; i < texto.length; i += 1) {
    bytes.push(texto.charCodeAt(i) & 0xff);
  }
  return bytes;
}

/** Gera comandos ZPL II (203 DPI ≈ 8 dots/mm) com código de barras Code 128. */
export function gerarEtiquetasZPL(
  etiquetas = [],
  { larguraMm = 50, alturaMm = 25, ehReimpressao = false } = {}
) {
  const pw = Math.round(larguraMm * 8);
  const ll = Math.round(alturaMm * 8);
  return etiquetas
    .map((e) => {
      const nome = sanitizarAsciiTermica(e.medicamento_nome).slice(0, 26);
      const sub = sanitizarAsciiTermica(
        `${e.concentracao || ""} ${e.numero_lote ? `L:${e.numero_lote}` : ""} ${
          e.data_validade ? `V:${e.data_validade}` : ""
        }`
      ).slice(0, 34);
      const cod = sanitizarAsciiTermica(e.codigo);
      const tag = ehReimpressao ? " [REIMP]" : "";
      return [
        "^XA",
        `^PW${pw}`,
        `^LL${ll}`,
        "^LH0,0",
        `^FO16,12^A0N,22,22^FD${nome}${tag}^FS`,
        `^FO16,38^A0N,18,18^FD${sub}^FS`,
        `^FO20,64^BY2,2,70^BCN,70,Y,N,N^FD${cod}^FS`,
        "^XZ",
      ].join("\n");
    })
    .join("\n");
}

/** Gera comandos TSPL / EZPL (Elgin L42 PRO, TSC, Argox) com Code 128. */
export function gerarEtiquetasTSPL(
  etiquetas = [],
  { larguraMm = 50, alturaMm = 25, ehReimpressao = false } = {}
) {
  return etiquetas
    .map((e) => {
      const nome = sanitizarAsciiTermica(e.medicamento_nome).slice(0, 26).replace(/"/g, "'");
      const sub = sanitizarAsciiTermica(
        `${e.concentracao || ""} ${e.numero_lote ? `L:${e.numero_lote}` : ""} ${
          e.data_validade ? `V:${e.data_validade}` : ""
        }`
      )
        .slice(0, 34)
        .replace(/"/g, "'");
      const cod = sanitizarAsciiTermica(e.codigo).replace(/"/g, "");
      const tag = ehReimpressao ? " [REIMP]" : "";
      return [
        `SIZE ${larguraMm} mm, ${alturaMm} mm`,
        "GAP 2 mm, 0 mm",
        "DIRECTION 1",
        "CLS",
        `TEXT 16,12,"2",0,1,1,"${nome}${tag}"`,
        `TEXT 16,38,"1",0,1,1,"${sub}"`,
        `BARCODE 20,62,"128",72,1,0,2,2,"${cod}"`,
        "PRINT 1,1",
      ].join("\r\n");
    })
    .join("\r\n");
}

/** Gera bytes ESC/POS para cupom de prescrição (80mm = 42 col, 58mm = 32 col) com guilhotina. */
export function gerarCupomEscPosBytes(cupons = [], { larguraMm = 80 } = {}) {
  const cols = larguraMm <= 58 ? 32 : 42;
  const sep = "-".repeat(cols);
  const bytes = [];
  const push = (...vals) => bytes.push(...vals);
  const line = (txt = "") => {
    const clean = sanitizarAsciiTermica(txt);
    for (let i = 0; i < clean.length; i += 1) bytes.push(clean.charCodeAt(i) & 0xff);
    bytes.push(0x0a);
  };

  for (const c of cupons) {
    // ESC @ (Init)
    push(0x1b, 0x40);
    // Centralizado + Negrito
    push(0x1b, 0x61, 0x01, 0x1b, 0x45, 0x01);
    line("ZORION SAUDE - SEPARACAO");
    line(c.ehReimpressao ? "*** REIMPRESSAO ***" : "PRESCRICAO VIGENTE");
    push(0x1b, 0x45, 0x00);
    line(`Data: ${c.dataRef} ${new Date().toTimeString().slice(0, 5)}`);
    // Alinhado à esquerda
    push(0x1b, 0x61, 0x00);
    line(sep);
    push(0x1b, 0x45, 0x01);
    line((c.paciente?.nome || "").slice(0, cols));
    push(0x1b, 0x45, 0x00);
    line(
      `Pront: ${c.paciente?.prontuario || "-"} | ${c.paciente?.alaNome || ""} L:${
        c.paciente?.leito || "-"
      }`.slice(0, cols)
    );
    line(sep);
    line(cols >= 42 ? "MEDICAMENTO             08 14 22 06" : "MEDICAMENTO      08 14 22 06");
    line(sep);

    let totalUn = 0;
    for (const g of c.gradeVigente || []) {
      const h08 = String(g.horarios["08h"] || 0).padStart(2, " ");
      const h14 = String(g.horarios["14h"] || 0).padStart(2, " ");
      const h22 = String(g.horarios["22h"] || 0).padStart(2, " ");
      const h06 = String(g.horarios["06h"] || 0).padStart(2, " ");
      totalUn += Number(g.total || 0);
      const nomeMax = cols >= 42 ? 23 : 16;
      const nome = sanitizarAsciiTermica(g.medicamento_nome).slice(0, nomeMax).padEnd(nomeMax, " ");
      line(`${nome} ${h08} ${h14} ${h22} ${h06}`);
      if (g.codigo_base || g.concentracao) {
        line(`  [${g.codigo_base || "-"}] ${g.concentracao || ""}`.slice(0, cols));
      }
    }

    line(sep);
    push(0x1b, 0x45, 0x01);
    line(`TOTAL DE UNIDADES: ${totalUn}`);
    push(0x1b, 0x45, 0x00);
    // Avanço + corte parcial (GS V 66 0)
    push(0x0a, 0x0a, 0x0a, 0x1d, 0x56, 0x42, 0x00);
  }

  return bytes;
}

