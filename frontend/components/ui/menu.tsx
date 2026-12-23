"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";

export type MenuItem =
  | {
      key: string;
      label: string;
      icon?: React.ComponentType<{ className?: string }>;
      hint?: string;
      onClick?: () => void;
      href?: string;
      disabled?: boolean;
      danger?: boolean;
      /** Clases extra: p. ej. `sm:hidden` para lo que en pantalla ancha ya está afuera. */
      className?: string;
    }
  | { key: string; separator: true; className?: string };

/** Menú desplegable. Se maneja con el teclado: flechas, Inicio/Fin, Esc y Tab. */
export function Menu({
  label,
  trigger,
  items,
  className,
}: {
  /** Nombre accesible del botón. */
  label: string;
  trigger: React.ReactNode;
  items: MenuItem[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  // Cerca del borde de abajo se despliega hacia arriba, para no quedar cortado.
  const [arriba, setArriba] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const id = useId();

  const opciones = () =>
    Array.from(raiz.current?.querySelectorAll<HTMLElement>("[role=menuitem]:not([disabled])") ?? []).filter(
      (x) => x.offsetParent !== null
    );

  useEffect(() => {
    if (!open) return;
    opciones()[0]?.focus();
    const afuera = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", afuera);
    return () => document.removeEventListener("pointerdown", afuera);
  }, [open]);

  function teclas(e: React.KeyboardEvent) {
    if (!open) return;
    if (e.key === "Tab") return setOpen(false);
    if (e.key === "Escape") {
      e.stopPropagation();
      setOpen(false);
      boton.current?.focus();
      return;
    }
    const o = opciones();
    const i = o.indexOf(document.activeElement as HTMLElement);
    const a = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: o.length - 1 }[e.key];
    if (a === undefined || !o.length) return;
    e.preventDefault();
    e.stopPropagation();
    o[(a + o.length) % o.length].focus();
  }

  return (
    <div className="relative" ref={raiz} onKeyDown={teclas}>
      <button
        ref={boton}
        type="button"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const alto = items.length * 44;
          setArriba(window.innerHeight - r.bottom < alto && r.top > alto);
          setOpen((v) => !v);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={label}
        title={label}
        className={className}
      >
        {trigger}
      </button>
      {open && (
        <div
          id={id}
          role="menu"
          aria-label={label}
          className={`absolute right-0 z-50 max-h-[70vh] ${arriba ? "bottom-full mb-2" : "mt-2"} w-64 max-w-[calc(100vw-24px)] overflow-y-auto rounded-xl border border-neutral-200 bg-white p-1 shadow-lg dark:border-neutral-700 dark:bg-neutral-900`}
        >
          {items.map((it) => {
            if ("separator" in it)
              return <div key={it.key} role="separator" className={`my-1 h-px bg-neutral-100 dark:bg-neutral-800 ${it.className ?? ""}`} />;
            const Icon = it.icon;
            const cls = `flex w-full items-start gap-2.5 rounded-md px-3 py-2 text-left text-sm outline-none disabled:opacity-40 ${
              it.danger
                ? "text-red-600 hover:bg-red-50 focus-visible:bg-red-50 dark:hover:bg-red-950/40 dark:focus-visible:bg-red-950/40"
                : "text-neutral-700 hover:bg-neutral-100 focus-visible:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800 dark:focus-visible:bg-neutral-800"
            } ${it.className ?? ""}`;
            const dentro = (
              <>
                {Icon && <Icon className="mt-0.5 h-4 w-4 shrink-0 opacity-70" />}
                <span className="min-w-0">
                  {it.label}
                  {it.hint && <span className="block text-xs text-neutral-500 dark:text-neutral-400">{it.hint}</span>}
                </span>
              </>
            );
            return it.href ? (
              <Link key={it.key} role="menuitem" tabIndex={-1} href={it.href} className={cls} onClick={() => setOpen(false)}>
                {dentro}
              </Link>
            ) : (
              <button
                key={it.key}
                type="button"
                role="menuitem"
                tabIndex={-1}
                disabled={it.disabled}
                className={cls}
                onClick={() => {
                  setOpen(false);
                  boton.current?.focus();
                  it.onClick?.();
                }}
              >
                {dentro}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
