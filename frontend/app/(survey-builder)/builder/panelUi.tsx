"use client";

/** Piezas de UI del panel de propiedades (secciones, campos, filas). */

import React from "react";
import { Switch } from "@/components/ui/switch";

import { ChevronDown, Loader2 } from "lucide-react";

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400 mb-4">
      {children}
    </div>
  );
}

const TemasCtx = React.createContext<{ abierto: string | null; abrir: (id: string | null) => void }>({
  abierto: null,
  abrir: () => {},
});

/** Acordeón de temas: hay a lo sumo uno abierto. Qué tema está abierto lo guarda
 *  quien lo usa, para poder abrir uno desde afuera (barra, menú, buscador). */
export function Temas({
  abierto,
  onAbrir,
  children,
}: {
  abierto: string | null;
  onAbrir: (id: string | null) => void;
  children: React.ReactNode;
}) {
  const valor = React.useMemo(() => ({ abierto, abrir: onAbrir }), [abierto, onAbrir]);
  return <TemasCtx.Provider value={valor}>{children}</TemasCtx.Provider>;
}

/**
 * Un tema del panel: cerrado muestra en una línea lo que tiene configurado, así
 * se sabe qué hay adentro sin abrirlo.
 *
 * Es un <details> y no un botón a propósito: quien sólo puede leer tiene todos
 * los controles deshabilitados (<fieldset disabled>), pero igual tiene que poder
 * abrir los temas para ver la configuración.
 */
export function Tema({
  id,
  icon: Icon,
  title,
  summary,
  busy,
  children,
}: {
  id: string;
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  summary?: string;
  /** Guardando: muestra el indicador junto al título. */
  busy?: boolean;
  children: React.ReactNode;
}) {
  const { abierto, abrir } = React.useContext(TemasCtx);
  const activo = abierto === id;
  const ref = React.useRef<HTMLDetailsElement>(null);

  // Al abrir uno se cierra el anterior: si estaba arriba, el recién abierto se
  // corre de lugar. Se lo trae entero a la vista (o desde su título, si no entra).
  React.useEffect(() => {
    if (activo) ref.current?.scrollIntoView({ block: "nearest" });
  }, [activo]);

  return (
    <details
      ref={ref}
      open={activo}
      data-tema={id}
      // El navegador también puede abrirlo solo (buscar en la página).
      onToggle={(e) => {
        if (e.target === e.currentTarget && e.currentTarget.open && !activo) abrir(id);
      }}
      className="scroll-mt-20 border-t border-neutral-100 dark:border-neutral-800"
    >
      <summary
        onClick={(e) => {
          e.preventDefault();
          abrir(activo ? null : id);
        }}
        className="-mx-2 flex cursor-pointer list-none items-center gap-2.5 rounded-lg px-2 py-3 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-neutral-400 dark:hover:bg-neutral-800/50 [&::-webkit-details-marker]:hidden"
      >
        {Icon && <Icon className="h-4 w-4 shrink-0 text-neutral-500 dark:text-neutral-400" />}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-sm font-medium text-neutral-800 dark:text-neutral-200">
            {title}
            {busy && <Loader2 className="h-3 w-3 animate-spin text-neutral-500 dark:text-neutral-400" />}
          </span>
          {summary && !activo && (
            <span className="block truncate text-xs text-neutral-500 dark:text-neutral-400" title={summary}>
              {summary}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-neutral-500 transition-transform motion-reduce:transition-none dark:text-neutral-400 ${activo ? "rotate-180" : ""}`}
        />
      </summary>
      <div className="pb-5 pt-1">{children}</div>
    </details>
  );
}

/** Junta las partes de un resumen de una línea, salteando lo que no aplica. */
export const resumen = (...partes: (string | false | null | undefined)[]) => partes.filter(Boolean).join(" · ");

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block mb-4">
      <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-300 mb-1.5">
        {label}
      </span>
      {children}
    </label>
  );
}

export function SelectRow({
  label,
  hint,
  value,
  onChange,
  options,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="mt-1 block py-2">
      <span className="block text-sm font-medium text-neutral-700 dark:text-neutral-300">{label}</span>
      {hint && <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">{hint}</span>}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1.5 w-full rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-sm dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2 mt-1">
      <div>
        <div className="text-sm font-medium text-neutral-700 dark:text-neutral-300">{label}</div>
        {hint && <div className="text-[11px] text-neutral-500 dark:text-neutral-400">{hint}</div>}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
