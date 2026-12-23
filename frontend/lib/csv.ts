/** Arma un CSV. Un texto que empieza como fórmula (`=HYPERLINK(…)`) se
 *  ejecutaría al abrirlo en Excel: el apóstrofo lo deja como texto. Números y
 *  teléfonos quedan como están. Mismo criterio que `csv_cell` del servidor. */
export function aCsv(filas: unknown[][]): string {
  return filas.map((f) => f.map((v) => `"${celda(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
}

function celda(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /^[=+\-@\t\r]/.test(s) && !/^[+-][\d\s().,-]*$/.test(s) ? `'${s}` : s;
}
