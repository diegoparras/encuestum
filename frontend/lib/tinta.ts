/**
 * El color de la encuesta, usado como LETRA.
 *
 * El acento lo elige quien arma la encuesta y casi nunca se lee como texto
 * sobre blanco (el oliva de fábrica da 2,5:1). `tinta` lo oscurece para el tema
 * claro y lo aclara para el oscuro, lo justo para llegar a 4,5:1 sobre las
 * superficies del panel y sobre su propio fondo suave (`${accent}1a`).
 * globals.css elige cuál de los dos va según el tema.
 */

import type { CSSProperties } from "react";

type RGB = [number, number, number];

const aRgb = (hex: string): RGB | null => {
  const m = /^#?([0-9a-f]{6})/i.exec(hex) ?? null;
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const aHex = (c: RGB) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const mezclar = (a: RGB, b: RGB, k: number): RGB => [0, 1, 2].map((i) => a[i] * (1 - k) + b[i] * k) as RGB;
const luz = (c: RGB) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contraste = (a: RGB, b: RGB) => {
  const [x, y] = [luz(a), luz(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

function hasta(accent: RGB, fondo: RGB, hacia: RGB): string {
  const suave = mezclar(fondo, accent, 0.1);
  for (let k = 0; k <= 1; k += 0.02) {
    const c = mezclar(accent, hacia, k);
    if (contraste(c, suave) >= 4.6 && contraste(c, fondo) >= 4.6) return aHex(c);
  }
  return aHex(hacia);
}

const memo = new Map<string, CSSProperties>();

export function tinta(accent: string): CSSProperties {
  let s = memo.get(accent);
  if (!s) {
    const c = aRgb(accent);
    s = c
      ? ({
          color: "var(--enc-tinta)",
          // neutral-100 y neutral-800: los fondos menos favorables del panel.
          "--tinta-clara": hasta(c, [245, 245, 245], [0, 0, 0]),
          "--tinta-oscura": hasta(c, [38, 38, 38], [255, 255, 255]),
        } as CSSProperties)
      : { color: accent };
    memo.set(accent, s);
  }
  return s;
}
