"use client";

/**
 * Fechas, números y plurales en el idioma elegido en el panel.
 *
 * `toLocaleString()` a secas usa el idioma del navegador, que no tiene por qué
 * ser el del panel. La hora es siempre la de quien mira.
 */

import { useMemo } from "react";
import { useI18n } from "./i18n";

type T = (key: string, vars?: Record<string, string | number>) => string;

/** `clave.one` o `clave.other` según la cantidad (`{n}`). */
export const plural = (t: T, clave: string, n: number) => t(`${clave}.${n === 1 ? "one" : "other"}`, { n });

export function useFormato() {
  const { lang } = useI18n();
  return useMemo(() => {
    const fmt = (iso: string | null | undefined, o: Intl.DateTimeFormatOptions) => {
      if (!iso) return "—";
      const d = new Date(iso);
      return Number.isNaN(d.getTime()) ? iso : new Intl.DateTimeFormat(lang, o).format(d);
    };
    return {
      fechaHora: (iso?: string | null) =>
        fmt(iso, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }),
      fecha: (iso?: string | null) => fmt(iso, { year: "numeric", month: "short", day: "numeric" }),
      hora: (iso?: string | null) => fmt(iso, { hour: "2-digit", minute: "2-digit" }),
      numero: (v: number | null | undefined, decimales = 1, fijos = false) =>
        v == null
          ? "—"
          : Number(v).toLocaleString(lang, {
              maximumFractionDigits: decimales,
              minimumFractionDigits: fijos ? decimales : 0,
            }),
    };
  }, [lang]);
}
