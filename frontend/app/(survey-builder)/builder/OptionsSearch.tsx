"use client";

/** Buscador de opciones del editor: encuentra un ajuste por su nombre (o por lo
 *  que dice su ayuda) y lleva hasta él, esté en la encuesta, en el diseño, en
 *  las preguntas o en el menú de herramientas. */

import React, { useEffect, useId, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { BuilderQuestion, QuestionType } from "./model";

export type Destino =
  | { panel: "survey"; tema: string }
  | { panel: "design"; tema: string | null }
  | { panel: "question"; grupo: string | null; tipos?: QuestionType[]; examen?: boolean };

type Opcion = { label: string; ayuda?: string[]; donde: string; destino: Destino };

const DE_TEXTO: QuestionType[] = ["text", "email", "comment"];

/** `label` y `ayuda` son claves de traducción: el índice habla el idioma de la interfaz. */
const OPCIONES: Opcion[] = [
  ...encuesta("general", "builder.topic.general", [
    ["builder.props.descriptionOptional", "builder.props.descriptionPlaceholder"],
    ["builder.props.customLink", "builder.props.customLinkHint"],
    ["builder.props.onePerPage", "builder.props.onePerPageHint"],
    ["builder.props.showProgress", "builder.props.showProgressHint"],
  ]),
  ...encuesta("schedule", "builder.props.schedule", [
    ["builder.props.openOnDate", "builder.props.scheduleHint"],
    ["builder.props.closeOnDate", "builder.props.autoClose"],
    ["builder.props.maxResponses", "builder.props.autoCloseHint"],
    ["builder.props.maxAttempts", "builder.props.maxAttemptsHint"],
  ]),
  ...encuesta("onFinish", "builder.props.onFinish", [
    ["builder.props.thankYouMessage", "builder.props.thankYouHint"],
    ["builder.props.gradingMessage", "builder.props.gradingHint"],
    ["builder.props.redirectOptional", "builder.props.redirectHint"],
  ]),
  ...encuesta("exam", "builder.page.exam", [
    ["builder.exam.isExam", "builder.exam.isExamHint"],
    ["builder.exam.whenResult"],
    ["builder.exam.passingScore"],
    ["builder.exam.showScore"],
    ["builder.exam.revealCorrect", "builder.exam.revealCorrectHint"],
    ["builder.exam.feedbackReview", "builder.exam.feedbackReviewHint"],
    ["builder.exam.doublePass", "builder.exam.doublePassHint"],
    ["builder.exam.shuffleQuestions"],
    ["builder.exam.shuffleChoices"],
    ["builder.exam.timeLimit", "builder.exam.timeLimitHint"],
    ["builder.exam.signals", "builder.exam.signalsHint"],
    ["builder.exam.forms", "builder.exam.formsHint"],
    ["builder.exam.groups", "builder.exam.groupsEmpty"],
    ["builder.ai.title", "builder.ai.useCustom", "builder.ai.strictnessLabel", "builder.ai.tone", "builder.ai.instructions"],
  ]),
  ...encuesta("access", "builder.access.title", [
    ["builder.access.opt.public.label", "builder.access.opt.public.hint"],
    ["builder.access.opt.pin.label", "builder.access.opt.pin.hint", "builder.access.pinLabel"],
    ["builder.access.opt.list.label", "builder.access.opt.list.hint", "builder.access.manageInvitees"],
    ["builder.access.captcha", "builder.access.captchaHint"],
  ]),
  ...encuesta("results", "builder.access.resultsTitle", [
    ["builder.access.whenResults", "builder.access.publishResults", "builder.access.results.on_release.label"],
  ]),
  ...encuesta("notify", "builder.access.notifications", [
    ["builder.access.notifyLabel", "builder.access.notifyHint"],
  ]),
  ...encuesta("dist", "builder.dist.title", [
    ["builder.dist.hidden", "builder.dist.hiddenHint"],
    ["builder.dist.quotas", "builder.dist.quotasHint"],
    ["builder.dist.public", "builder.dist.publicHint"],
  ]),
  ...encuesta("privacy", "builder.privacy.title", [
    ["builder.privacy.anonymous", "builder.privacy.anonymousHint"],
    ["builder.privacy.retention", "builder.privacy.keepHint"],
  ]),
  ...diseno([
    [null, "builder.design.themes"],
    [null, "builder.design.accentColor"],
    [null, "builder.design.typography", "builder.design.fontSearchPlaceholder"],
    [null, "builder.design.logo"],
    ["fonts", "builder.design.fontPerSection"],
    ["background", "builder.design.bgColor"],
    ["background", "builder.design.bgImage"],
    ["cover", "builder.design.cover"],
    ["mode", "builder.design.modeReadability", "builder.design.dark", "builder.design.light"],
    ["mode", "builder.design.questionTextColor"],
    ["boxes", "builder.design.boxColor", "builder.design.questionBoxes"],
    ["boxes", "builder.design.opacity", "builder.design.opacityHint"],
    ["boxes", "builder.design.boxTextColor", "builder.design.boxTextHint"],
    ["boxes", "builder.design.glass", "builder.design.glassHint"],
    ["boxes", "builder.design.transparentQuestions", "builder.design.transparentHint"],
    ["boxes", "builder.design.questionContainer", "builder.design.questionContainerHint"],
    ["buttons", "builder.design.buttons", "builder.design.buttonsHint"],
    ["buttons", "builder.design.buttonShadow", "builder.design.buttonShadowHint"],
    ["align", "builder.design.alignment", "builder.design.alignmentHint", "builder.design.alignCenter"],
    ["transitions", "builder.design.transitions", "builder.design.transitionsHint"],
    ["chat", "builder.design.chat", "builder.design.chatHint"],
    ["ty", "builder.design.ty", "builder.design.tyCelebration", "builder.design.tyCtas", "builder.design.tyShare"],
    ["grading", "builder.design.grading", "builder.design.gradingHint"],
    ["closed", "builder.design.closed", "builder.design.closedHint"],
    ["music", "builder.design.music"],
  ]),
  ...pregunta([
    [{ grupo: null }, "builder.props.required", "builder.props.requiredHint"],
    [{ grupo: null, examen: true }, "builder.grade.title", "builder.grade.points", "builder.grade.correctAnswer"],
    [{ grupo: null, tipos: ["rating"] }, "builder.props.presentation"],
    [{ grupo: null, tipos: ["imagepicker"] }, "builder.props.allowMultiple", "builder.props.allowMultipleHint"],
    [{ grupo: null, tipos: ["fileupload"] }, "builder.props.acceptedTypes"],
    [{ grupo: null, tipos: ["matrix"] }, "builder.props.likert"],
    [{ grupo: "media" }, "builder.props.questionImage"],
    [{ grupo: "media" }, "builder.video.title", "builder.video.orUpload"],
    [{ grupo: "style" }, "builder.props.styleThisQuestion", "builder.props.alignment"],
    [{ grupo: "style" }, "builder.props.customTransparency", "builder.props.customTransparencyHint"],
    [{ grupo: "logic" }, "builder.props.visibilityLogic", "builder.props.visibilityHint"],
    [{ grupo: "logic" }, "builder.branch.title", "builder.branch.hint"],
    [{ grupo: "more", tipos: DE_TEXTO }, "builder.props.placeholderExample"],
    [{ grupo: "more", tipos: ["text", "comment"] }, "builder.props.maxChars", "builder.props.maxCharsHint"],
    [{ grupo: "more", examen: true }, "builder.exam.group"],
    [{ grupo: "more" }, "builder.props.keyVariable"],
  ]),
];

function encuesta(tema: string, donde: string, filas: string[][]): Opcion[] {
  return filas.map(([label, ...ayuda]) => ({ label, ayuda, donde, destino: { panel: "survey", tema } }));
}
function diseno(filas: [string | null, string, ...string[]][]): Opcion[] {
  return filas.map(([tema, label, ...ayuda]) => ({
    label,
    ayuda,
    donde: "builder.design.title",
    destino: { panel: "design", tema },
  }));
}
function pregunta(
  filas: [Omit<Extract<Destino, { panel: "question" }>, "panel">, string, ...string[]][]
): Opcion[] {
  return filas.map(([d, label, ...ayuda]) => ({
    label,
    ayuda,
    donde: "builder.find.question",
    destino: { panel: "question", ...d },
  }));
}

/** ¿Esta opción existe en esta pregunta? */
export function aplicaA(q: BuilderQuestion, d: Extract<Destino, { panel: "question" }>): boolean {
  if (q.type === "section") return false;
  if (d.examen && d.grupo === null && ["signature", "consent", "phone"].includes(q.type)) return false;
  return !d.tipos || d.tipos.includes(q.type);
}

export type Herramienta = { key: string; label: string; hint?: string; onClick: () => void };

const plano = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const MAXIMO = 8;

export function OptionsSearch({
  questions,
  examen,
  herramientas,
  onIr,
}: {
  questions: BuilderQuestion[];
  examen: boolean;
  /** Acciones del menú «Más»: también se encuentran por nombre. */
  herramientas: Herramienta[];
  onIr: (destino: Destino, label: string) => void;
}) {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [activo, setActivo] = useState(0);
  const id = useId();
  const caja = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const busca = plano(q.trim());

  const resultados: { clave: string; label: string; donde: string; peso: number; ir: () => void }[] = [];
  if (busca) {
    const palabras = busca.split(/\s+/);
    const sumar = (clave: string, label: string, donde: string, ayuda: string, ir: () => void) => {
      const nombre = plano(label);
      const todo = `${nombre} ${plano(donde)} ${plano(ayuda)}`;
      if (!palabras.every((w) => todo.includes(w))) return;
      // Primero lo que se llama así; al final, lo que sólo lo menciona en su ayuda.
      const peso = nombre.startsWith(busca) ? 0 : nombre.includes(busca) ? 1 : palabras.every((w) => nombre.includes(w)) ? 2 : 3;
      resultados.push({ clave, label, donde, peso, ir });
    };
    OPCIONES.forEach((o, i) => {
      const d = o.destino;
      if (d.panel === "question") {
        if (d.examen && !examen) return;
        if (!questions.some((x) => aplicaA(x, d))) return;
      }
      const label = t(o.label);
      sumar(String(i), label, t(o.donde), (o.ayuda ?? []).map((k) => t(k)).join(" "), () => onIr(d, label));
    });
    for (const h of herramientas) sumar(h.key, h.label, t("builder.find.tools"), h.hint ?? "", h.onClick);
    resultados.sort((a, b) => a.peso - b.peso);
    resultados.length = Math.min(resultados.length, MAXIMO);
  }
  const elegido = Math.min(activo, Math.max(0, resultados.length - 1));

  useEffect(() => {
    lista.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [elegido, busca]);

  function elegir(i: number) {
    const r = resultados[i];
    if (!r) return;
    setQ("");
    r.ir();
  }

  return (
    <div
      ref={caja}
      onBlur={(e) => {
        if (!caja.current?.contains(e.relatedTarget as Node | null)) setQ("");
      }}
      className="relative"
    >
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500 dark:text-neutral-400" />
      <input
        role="combobox"
        aria-expanded={!!busca}
        aria-controls={`${id}-lista`}
        aria-activedescendant={busca && resultados.length ? `${id}-${elegido}` : undefined}
        aria-autocomplete="list"
        aria-label={t("builder.find.placeholder")}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setActivo(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            if (!resultados.length) return;
            e.preventDefault();
            setActivo((elegido + (e.key === "ArrowDown" ? 1 : resultados.length - 1)) % resultados.length);
          } else if (e.key === "Enter") {
            e.preventDefault();
            elegir(elegido);
          } else if (e.key === "Escape" && q) {
            e.stopPropagation();
            setQ("");
          }
        }}
        placeholder={t("builder.find.placeholder")}
        autoComplete="off"
        className="w-full rounded-lg border border-neutral-200 bg-white py-2 pl-8 pr-8 text-sm outline-none placeholder:text-neutral-400 focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:placeholder:text-neutral-500"
      />
      {q && (
        <button
          type="button"
          onClick={() => setQ("")}
          aria-label={t("builder.find.clear")}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
      {busca && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-xl dark:border-neutral-700 dark:bg-neutral-900">
          <ul ref={lista} id={`${id}-lista`} role="listbox" aria-label={t("builder.find.placeholder")} className="max-h-80 overflow-y-auto p-1">
            {resultados.map((r, i) => (
              <li
                key={r.clave}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === elegido}
                // Sin esto el campo pierde el foco antes del clic y la lista se cierra.
                onMouseDown={(e) => e.preventDefault()}
                onMouseMove={() => setActivo(i)}
                onClick={() => elegir(i)}
                className={`cursor-pointer rounded-lg px-2.5 py-1.5 ${i === elegido ? "bg-neutral-100 dark:bg-neutral-800" : ""}`}
              >
                <span className="block text-sm text-neutral-800 dark:text-neutral-100">{r.label}</span>
                <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">{r.donde}</span>
              </li>
            ))}
          </ul>
          {!resultados.length && (
            <p role="status" className="px-3 pb-3 pt-1 text-sm text-neutral-500 dark:text-neutral-400">
              {t("builder.find.empty", { q: q.trim() })}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Muestra dónde quedó una opción: la trae a la vista, le lleva el foco y la
 * ilumina un instante. La busca por su nombre visible; si todavía no está (hay
 * bloques que cargan sus datos) reintenta, y si no aparece porque depende de otra
 * opción, señala el tema que la contiene.
 */
export function senalarOpcion(panel: HTMLElement, label: string, tema: string | null) {
  const CONTROL = "input:not([type=file]), select, textarea, button";
  const empieza = (el: HTMLElement) => (el.textContent ?? "").trim().startsWith(label.trim());
  let intentos = 0;
  let timer = 0;
  const probar = () => {
    const raiz = (tema && panel.querySelector<HTMLElement>(`[data-tema="${tema}"]`)) || panel;
    const titulo = raiz.matches("details") ? raiz.querySelector<HTMLElement>("summary") : null;
    // La opción puede ser el tema entero (p. ej. «Transiciones»).
    let hallado = titulo && empieza(titulo) ? titulo : null;
    hallado ??=
      Array.from(raiz.querySelectorAll<HTMLElement>("label, span, div, h3, p")).find(
        (el) =>
          el.offsetParent !== null &&
          !el.closest("summary, [role=combobox], [role=listbox]") &&
          !el.querySelector(`div, ${CONTROL}`) &&
          empieza(el)
      ) ?? null;
    if (!hallado && intentos++ < 6) {
      timer = window.setTimeout(probar, 120);
      return;
    }
    hallado ??= titulo ?? raiz;
    // El recuadro más chico que incluye el nombre y su control.
    let caja: HTMLElement = hallado;
    while (caja !== titulo && !caja.querySelector(CONTROL) && caja.parentElement && caja !== raiz) caja = caja.parentElement;
    hallado.scrollIntoView({ block: "center" });
    (caja === titulo ? caja : caja.querySelector<HTMLElement>(CONTROL))?.focus({ preventScroll: true });
    (caja === raiz ? hallado : caja).animate?.(
      [
        { boxShadow: "0 0 0 6px #8faf0e33", backgroundColor: "#8faf0e33" },
        { boxShadow: "0 0 0 6px transparent", backgroundColor: "transparent" },
      ],
      { duration: 1600, easing: "ease-out" }
    );
  };
  probar();
  return () => window.clearTimeout(timer);
}
