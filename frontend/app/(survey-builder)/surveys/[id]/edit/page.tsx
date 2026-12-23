"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  Loader2,
  Save,
  Send,
  Lock,
  ExternalLink,
  ListChecks,
  Check,
  MoreHorizontal,
  Share2,
} from "lucide-react";
import { GraduationCap, Sparkles, Palette, SpellCheck2, Undo2, Redo2, Keyboard, History, Library, Languages, MessageSquare, X } from "lucide-react";
import { useUndoHistory } from "@/lib/useUndoHistory";
import {
  surveyApi,
  type UsageInfo,
  type AccessMode,
  type ResultsMode,
} from "../../../surveyApi";
import { toast } from "sonner";
import { useAsyncData } from "@/lib/useAsyncData";
import { LoadError } from "@/components/LoadError";
import { useI18n } from "@/lib/i18n";
import { useDialogA11y } from "@/lib/useDialogA11y";
import { AccessSettings } from "../../../builder/AccessSettings";
import { UsageModal } from "../../../builder/UsageModal";
import {
  BuilderQuestion,
  BuilderState,
  DesignSettings,
  EvaluationSettings,
  QuestionType,
  builderToEvaluation,
  builderToSchema,
  createQuestion,
  designToTheme,
  generatedToQuestion,
  newChoice,
  readableForeground,
  schemaToBuilder,
  seguirRenombradas,
  themeToAccent,
  themeToDesign,
} from "../../../builder/model";
import { QuestionListPanel } from "../../../builder/QuestionListPanel";
import { PropertiesPanel } from "../../../builder/PropertiesPanel";
import { DesignPanel } from "../../../builder/DesignPanel";
import { aplicaA, OptionsSearch, senalarOpcion, type Destino, type Herramienta } from "../../../builder/OptionsSearch";
import { Temas } from "../../../builder/panelUi";
import { GenerateDialog } from "../../../builder/GenerateDialog";
import { WordingReviewDialog } from "../../../builder/WordingReview";
import { LanguagesDialog } from "../../../builder/LanguagesDialog";
import { CommentsPanel } from "../../../Colaboracion";
import { ShareDialog } from "../../../ShareDialog";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { useMe } from "../../../MeContext";
import { VersionHistoryDialog } from "../../../builder/VersionHistory";
import { BankDialog, type ElementsToInsert } from "../../../builder/BankDialog";
import { zonaDelEditor } from "@/utils/tz";

// SurveyJS es pesado: diferimos la vista previa a un chunk perezoso (ssr:false)
// para que no entre en el bundle inicial del editor. El registro del tipo de
// pregunta "videoresponse" vive dentro de LivePreview y corre al cargar el chunk.
const LivePreview = dynamic(
  () => import("../../../builder/LivePreview").then((m) => m.LivePreview),
  {
    ssr: false,
    loading: () => <PreviewLoading />,
  }
);

function PreviewLoading() {
  const { t } = useI18n();
  return (
    <div className="flex h-full items-center justify-center text-sm text-neutral-500 dark:text-neutral-400">
      <Loader2 className="w-4 h-4 animate-spin mr-2" /> {t("builder.page.loadingPreview")}
    </div>
  );
}

export default function SurveyEditorPage() {
  const { t } = useI18n();
  // Un lector ve el editor (preguntas, corrección, diseño) pero no cambia nada:
  // los controles quedan deshabilitados y no se guarda. Sí puede comentar.
  const me = useMe();
  const soloLectura = me.orgs.find((o) => o.id === me.active_org_id)?.role === "viewer";
  const { id } = useParams<{ id: string }>();

  const [state, setState] = useState<BuilderState | null>(null);
  const [status, setStatus] = useState<"draft" | "published" | "closed">("draft");
  const [slug, setSlug] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [language, setLanguage] = useState<string | null>("es");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Control de acceso y visibilidad de resultados (se persisten al vuelo).
  const [accessMode, setAccessMode] = useState<AccessMode>("public");
  const [accessPin, setAccessPin] = useState<string | null>(null);
  const [resultsMode, setResultsMode] = useState<ResultsMode>("immediate");
  const [resultsReleased, setResultsReleased] = useState(false);
  const [notifyEmails, setNotifyEmails] = useState("");
  const [requireCaptcha, setRequireCaptcha] = useState(false);

  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [dirty, setDirty] = useState(false);
  // Estado del autosave: alimenta el indicador junto al botón Guardar.
  const [autoStatus, setAutoStatus] = useState<"idle" | "saving" | "saved" | "error" | "conflict">(
    "idle"
  );
  // Huella del contenido tal como lo vio este editor (al cargar o al último
  // guardado). Viaja en cada guardado: si no coincide con la del servidor,
  // otra pestaña u otra persona cambió la encuesta y no se pisa sin avisar.
  const contentHashRef = useRef<string | null>(null);
  // Evita autosaves concurrentes (si hay un save en vuelo, se espera al próximo tick).
  const savingRef = useRef(false);
  // Secuencia de cambios: si el usuario editó mientras se guardaba, no marcamos "limpio".
  const changeSeqRef = useRef(0);
  const [genOpen, setGenOpen] = useState(false);
  const [wordingOpen, setWordingOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  // Tablet/pantalla angosta: un panel por vez (en pantalla grande se ven los tres).
  const [vista, setVista] = useState<"list" | "preview" | "props">("list");
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [bankOpen, setBankOpen] = useState(false);
  // El diseño ocupa el panel derecho (no tapa la vista previa: se ve el cambio).
  const [designOpen, setDesignOpen] = useState(false);
  // Qué tema está abierto en cada panel (a lo sumo uno). El de las preguntas se
  // conserva al pasar de una a otra: sirve para cargar lo mismo en varias.
  const [tema, setTema] = useState<string | null>("general");
  const [grupo, setGrupo] = useState<string | null>(null);
  const [temaDiseno, setTemaDiseno] = useState<string | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  // Cada panel arranca desde arriba (sin esto heredaba el desplazamiento del
  // anterior), salvo que ya tenga un tema abierto más abajo.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    panel.scrollTop = 0;
    if (!selectedId || designOpen) panel.querySelector("details[open]")?.scrollIntoView({ block: "nearest" });
  }, [selectedId, designOpen]);
  // Opción elegida en el buscador: se señala cuando su panel ya está en pantalla.
  const [buscada, setBuscada] = useState<{ label: string; tema: string | null } | null>(null);
  useEffect(() => {
    if (!buscada || !panelRef.current) return;
    return senalarOpcion(panelRef.current, buscada.label, buscada.tema);
  }, [buscada]);
  // Cartel de compartir: se abre solo al publicar ("nueva") y con el botón.
  const [shareOpen, setShareOpen] = useState<false | "nueva" | "link">(false);
  const [lastUsage, setLastUsage] = useState<UsageInfo | null>(null);
  const sumarUso = useCallback(
    (u: UsageInfo) =>
      setLastUsage((prev) =>
        prev
          ? {
              ...u,
              prompt_tokens: (prev.prompt_tokens ?? 0) + (u.prompt_tokens ?? 0),
              completion_tokens: (prev.completion_tokens ?? 0) + (u.completion_tokens ?? 0),
              total_tokens: (prev.total_tokens ?? 0) + (u.total_tokens ?? 0),
              cost_usd:
                prev.cost_usd == null && u.cost_usd == null ? null : (prev.cost_usd ?? 0) + (u.cost_usd ?? 0),
            }
          : u
      ),
    []
  );

  // Carga la encuesta y arma el estado del builder dentro del fetcher, para que
  // cualquier fallo (conexión o parseo) quede capturado como estado de error.
  const {
    data: loaded,
    status: loadStatus,
    error: loadError,
    reload,
  } = useAsyncData(async () => {
    const s = await surveyApi.get(id);
    const accent = themeToAccent(s.theme);
    const built = schemaToBuilder(s.json_schema, s.title || "", accent, s.evaluation);
    built.design = themeToDesign(s.theme);
    built.opensAt = s.opens_at ?? null;
    built.closesAt = s.closes_at;
    built.maxResponses = s.max_responses;
    built.maxAttempts = s.max_attempts ?? null;
    built.thankyouMessage = s.thankyou_message ?? "";
    built.gradingMessage = s.grading_message ?? "";
    built.redirectUrl = s.redirect_url ?? "";
    return { survey: s, built };
  }, [id]);


  // Mutations ---------------------------------------------------------------
  // Marca cambios pendientes e incrementa la secuencia (para que un save en
  // vuelo no marque "limpio" si el usuario siguió editando mientras tanto).
  const markDirty = useCallback(() => {
    changeSeqRef.current += 1;
    setDirty(true);
  }, []);

  const mutate = useCallback(
    (fn: (prev: BuilderState) => BuilderState) => {
      setState((prev) => (prev ? fn(prev) : prev));
      markDirty();
    },
    [markDirty]
  );

  const addQuestion = useCallback(
    (type: QuestionType) => {
      setState((prev) => {
        if (!prev) return prev;
        const q = createQuestion(type, prev.questions.length);
        setSelectedId(q.id);
        return { ...prev, questions: [...prev.questions, q] };
      });
      markDirty();
    },
    [markDirty]
  );

  const patchQuestion = useCallback(
    (patch: Partial<BuilderQuestion>) => {
      if (!selectedId) return;
      mutate((prev) => {
        const actual = prev.questions.find((q) => q.id === selectedId);
        const base =
          actual && patch.choices ? seguirRenombradas(prev.questions, actual, patch.choices) : prev.questions;
        return {
          ...prev,
          questions: base.map((q) => (q.id === selectedId ? { ...q, ...patch } : q)),
        };
      });
    },
    [selectedId, mutate]
  );

  const duplicateQuestion = useCallback(
    (qid: string) => {
      setState((prev) => {
        if (!prev) return prev;
        const idx = prev.questions.findIndex((q) => q.id === qid);
        if (idx < 0) return prev;
        const src = prev.questions[idx];
        const copy: BuilderQuestion = {
          ...src,
          id: createQuestion(src.type, prev.questions.length).id,
          name: `${src.name}_copia`,
          choices: src.choices?.map((c) => ({ ...c, id: newChoice("").id })),
        };
        const next = [...prev.questions];
        next.splice(idx + 1, 0, copy);
        setSelectedId(copy.id);
        return { ...prev, questions: next };
      });
      markDirty();
    },
    [markDirty]
  );

  const deleteQuestion = useCallback(
    (qid: string) => {
      setState((prev) =>
        prev
          ? { ...prev, questions: prev.questions.filter((q) => q.id !== qid) }
          : prev
      );
      setSelectedId((cur) => (cur === qid ? null : cur));
      markDirty();
    },
    [markDirty]
  );

  // Deshacer / rehacer (Ctrl+Z / Ctrl+Shift+Z): observa los cambios de
  // `state`, así no hace falta tocar cada mutación.
  const historia = useUndoHistory(state, setState as (s: BuilderState) => void, {
    onChange: markDirty,
    // Se agrupa sólo lo que no cambia la estructura (escribir en un campo):
    // agregar, borrar o mover una pregunta es siempre un paso propio.
    canCoalesce: (a, b) =>
      a.questions.length === b.questions.length &&
      a.questions.every((q, i) => q.id === b.questions[i]?.id),
  });
  const resetHistoria = historia.reset;

  // Inicializa el estado editable cuando llega (o se recarga) la encuesta.
  useEffect(() => {
    if (!loaded) return;
    const s = loaded.survey;
    contentHashRef.current = s.content_hash ?? null;
    setAutoStatus((a) => (a === "conflict" ? "idle" : a));
    resetHistoria();
    setState(loaded.built);
    setStatus(s.status);
    setSlug(s.slug);
    setTimezone(zonaDelEditor(s.timezone));
    setLanguage(s.language ?? "es");
    setAccessMode(s.access_mode ?? "public");
    setAccessPin(s.access_pin ?? null);
    setResultsMode(s.results_mode ?? "immediate");
    setResultsReleased(s.results_released ?? false);
    setNotifyEmails(s.notify_emails ?? "");
    setRequireCaptcha(s.require_captcha ?? false);
    setDirty(false);
  }, [loaded, resetHistoria]);

  const moveSelected = useCallback(
    (delta: number) => {
      if (!selectedId) return;
      mutate((prev) => {
        const i = prev.questions.findIndex((q) => q.id === selectedId);
        const j = i + delta;
        if (i < 0 || j < 0 || j >= prev.questions.length) return prev;
        const qs = [...prev.questions];
        [qs[i], qs[j]] = [qs[j], qs[i]];
        return { ...prev, questions: qs };
      });
    },
    [selectedId, mutate]
  );

  const reorder = useCallback(
    (questions: BuilderQuestion[]) => mutate((prev) => ({ ...prev, questions })),
    [mutate]
  );

  const setEvaluation = useCallback(
    (evaluation: EvaluationSettings) => mutate((prev) => ({ ...prev, evaluation })),
    [mutate]
  );

  const setDesign = useCallback(
    (design: DesignSettings) => mutate((prev) => ({ ...prev, design })),
    [mutate]
  );

  /** Muestra las opciones de la encuesta con un tema abierto. */
  const abrirTema = useCallback((id: string) => {
    setSelectedId(null);
    setDesignOpen(false);
    setTema(id);
    setVista("props");
  }, []);

  const abrirDiseno = useCallback((id: string | null = null) => {
    setTemaDiseno(id);
    setDesignOpen(true);
    setVista("props");
  }, []);

  // Preguntas que llegan como elementos de SurveyJS + su corrección (banco de
  // preguntas, importación GIFT/Aiken/Moodle). Los nombres se renombran si
  // chocan con los del editor; con `group`, quedan como grupo de sorteo.
  const insertElements = useCallback(
    (x: ElementsToInsert) => {
      setState((prev) => {
        if (!prev) return prev;
        const usados = new Set(prev.questions.map((q) => q.name));
        const renombre: Record<string, string> = {};
        const els = x.elements.map((el) => {
          const base = String(el.name || "pregunta");
          let nombre = base;
          for (let i = 2; usados.has(nombre); i++) nombre = `${base}_${i}`;
          usados.add(nombre);
          renombre[base] = nombre;
          return { ...el, name: nombre, ...(x.group ? { encGroup: x.group.name } : {}) };
        });
        const ev: Record<string, Record<string, unknown>> = {};
        for (const [k, v] of Object.entries(x.evaluationQuestions)) ev[renombre[k] ?? k] = v;
        const built = schemaToBuilder({ pages: [{ name: "p", elements: els }] }, "", prev.accent, {
          enabled: true,
          questions: ev,
        });
        const conCorreccion = Object.keys(ev).length > 0;
        return {
          ...prev,
          questions: [...prev.questions, ...built.questions],
          evaluation: {
            ...prev.evaluation,
            enabled: prev.evaluation.enabled || conCorreccion,
            integrity: x.group
              ? {
                  ...prev.evaluation.integrity,
                  groups: { ...(prev.evaluation.integrity.groups ?? {}), [x.group.name]: x.group.count },
                }
              : prev.evaluation.integrity,
          },
        };
      });
      markDirty();
    },
    [markDirty]
  );

  const insertGenerated = useCallback((gens: any[]) => {
    setState((prev) => {
      if (!prev) return prev;
      const created = gens.map((g, i) =>
        generatedToQuestion(g, prev.questions.length + i)
      );
      return {
        ...prev,
        evaluation: { ...prev.evaluation, enabled: true },
        questions: [...prev.questions, ...created],
      };
    });
    markDirty();
  }, [markDirty]);

  // Derived -----------------------------------------------------------------
  const schema = useMemo(
    () => (state ? builderToSchema(state) : {}),
    [state]
  );
  const selectedQuestion =
    state?.questions.find((q) => q.id === selectedId) ?? null;

  // Actions -----------------------------------------------------------------
  // Guarda la encuesta. Con `silent: true` (autosave) no molesta al usuario:
  // sin alert de error (solo el indicador "Sin guardar") y sin tilde del botón.
  // Devuelve si quedó guardado: publicar o traducir con un guardado fallido
  // sacaría a la calle una versión vieja sin que nadie se entere.
  async function save(opts: { silent?: boolean; force?: boolean } = {}): Promise<boolean> {
    if (!state || savingRef.current || soloLectura) return false;
    savingRef.current = true;
    const seqAtStart = changeSeqRef.current;
    setSaving(true);
    // El botón manual ya muestra su propio spinner; el indicador "Guardando…"
    // es para el autosave.
    if (opts.silent) setAutoStatus("saving");
    let forzar = false;
    try {
      const updated = await surveyApi.update(id, {
        base_content_hash: opts.force ? null : contentHashRef.current,
        // Guardado a mano: deja una versión en el historial.
        snapshot: !opts.silent,
        title: state.title,
        json_schema: builderToSchema(state),
        theme: designToTheme(state.accent, state.design),
        evaluation: builderToEvaluation(state),
        opens_at: state.opensAt,
        closes_at: state.closesAt,
        max_responses: state.maxResponses,
        max_attempts: state.maxAttempts,
        thankyou_message: state.thankyouMessage,
        grading_message: state.gradingMessage,
        redirect_url: state.redirectUrl,
        language,
      });
      contentHashRef.current = updated?.content_hash ?? null;
      // Solo marcamos "limpio" si no hubo ediciones mientras viajaba el request.
      if (changeSeqRef.current === seqAtStart) setDirty(false);
      if (opts.silent) {
        setAutoStatus("saved");
        setTimeout(
          () => setAutoStatus((s) => (s === "saved" ? "idle" : s)),
          2500
        );
      } else {
        setAutoStatus("idle"); // limpia un "Sin guardar" previo
      }
      return true;
    } catch (e: any) {
      if (e?.status === 409) {
        // Conflicto de edición: el autosave se detiene (seguir guardando
        // pisaría el trabajo ajeno). Se decide a mano: recargar o sobrescribir.
        setAutoStatus("conflict");
        if (!opts.silent) forzar = window.confirm(t("builder.page.conflictConfirm"));
        if (!forzar) return false;
      } else {
        // El autosave no spamea toasts: deja el indicador rojo y reintenta con
        // el próximo cambio. El aviso ruidoso queda para el guardado manual.
        setAutoStatus("error");
        if (!opts.silent) toast.error(e?.message || t("builder.page.saveError"));
        return false;
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
    // Recién acá, con el guardado anterior cerrado: "sobrescribir" vuelve a
    // guardar sin la huella, a sabiendas de que pisa el cambio ajeno.
    return forzar ? save({ force: true }) : false;
  }

  // Deja todo lo escrito en el servidor antes de seguir. Si justo había un
  // autoguardado en viaje, lo espera (guarda una foto anterior a lo último).
  async function guardarTodo(silent = false): Promise<boolean> {
    for (let i = 0; savingRef.current && i < 100; i++) await new Promise((r) => setTimeout(r, 100));
    return saveRef.current({ silent });
  }

  // El autosave siempre reutiliza el MISMO save() de arriba (última versión,
  // vía ref, para que el timer no capture estado viejo).
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });

  // Atajos de teclado del editor. Ctrl+Z / Ctrl+Shift+Z también dentro de los
  // campos de texto: la historia agrupa lo tipeado en ráfagas, así que deshacer
  // vuelve atrás la palabra (y además lo hace sobre TODO el editor, no sólo el
  // campo). Duplicar/borrar/mover sólo con una pregunta elegida y fuera de un
  // campo de texto, para no pelear con la edición.
  const [atajosOpen, setAtajosOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const el = e.target as HTMLElement | null;
      const escribiendo =
        !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
      const k = e.key.toLowerCase();
      if (mod && k === "z") {
        e.preventDefault();
        if (e.shiftKey) historia.redo();
        else historia.undo();
      } else if (mod && k === "y") {
        e.preventDefault();
        historia.redo();
      } else if (mod && k === "s") {
        e.preventDefault();
        void saveRef.current();
      } else if (mod && k === "d" && selectedId && !escribiendo) {
        e.preventDefault();
        duplicateQuestion(selectedId);
      } else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown") && selectedId) {
        e.preventDefault();
        moveSelected(e.key === "ArrowUp" ? -1 : 1);
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedId && !escribiendo && !mod) {
        e.preventDefault();
        deleteQuestion(selectedId); // se puede deshacer con Ctrl+Z
      } else if (e.key === "?" && !escribiendo) {
        setAtajosOpen((o) => !o);
      } else if (e.key === "Escape" && atajosOpen) {
        setAtajosOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [historia, selectedId, duplicateQuestion, deleteQuestion, moveSelected, atajosOpen]);

  // Autosave con debounce: ~2.5s después del último cambio. Cada edición
  // reinicia el timer (el efecto depende de `state`). Se pausa mientras el
  // diálogo de IA está abierto (generación en curso) o durante publicar.
  useEffect(() => {
    if (!dirty || genOpen || publishing || autoStatus === "conflict") return;
    const timer = setTimeout(() => {
      // Si ya hay un save en vuelo, no encimamos: el próximo cambio (o el
      // propio save al no limpiar `dirty`) volverá a programar el autosave.
      if (savingRef.current) return;
      void saveRef.current({ silent: true });
    }, 2500);
    return () => clearTimeout(timer);
  }, [dirty, state, language, genOpen, publishing, autoStatus]);

  async function publicar() {
    if (!state?.questions.length && !state?.passthrough.length) {
      toast.error(t("builder.page.publishEmpty"));
      return;
    }
    setPublishing(true);
    try {
      // Si no se pudo guardar no se publica: `save` ya avisó por qué.
      if (dirty && !(await guardarTodo())) return;
      const updated = await surveyApi.publish(id);
      setStatus(updated.status);
      if (updated.status === "published") setShareOpen("nueva");
      // Con aprobación obligatoria, "publicar" queda como pedido.
      else if (updated.approval?.state === "pending") toast.success(t("collab.approval.requested"));
    } catch (e: any) {
      toast.error(e?.message || t("builder.page.statusError"));
    } finally {
      setPublishing(false);
    }
  }

  async function cerrar() {
    if (!window.confirm(t("share.closeConfirm"))) return;
    setPublishing(true);
    try {
      setStatus((await surveyApi.close(id)).status);
      toast.success(t("share.closed"));
    } catch (e: any) {
      toast.error(e?.message || t("builder.page.statusError"));
    } finally {
      setPublishing(false);
    }
  }

  // Link personalizado: guardado dedicado (fuera del autosave) para dar feedback
  // claro si el link ya está en uso o es inválido.
  const commitSlug = useCallback(
    async (newSlug: string) => {
      try {
        const updated = await surveyApi.update(id, { slug: newSlug });
        setSlug(updated.slug);
        toast.success(t("builder.page.linkUpdated"));
      } catch (e: any) {
        toast.error(e?.message || t("builder.page.linkError"));
      }
    },
    [id, t]
  );

  // Warn on unload with unsaved changes.
  useEffect(() => {
    if (!dirty || soloLectura) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty, soloLectura]);

  if (loadStatus === "error") {
    return (
      <div className="max-w-3xl mx-auto px-6 py-10">
        <Link
          href="/surveys"
          className="inline-flex items-center gap-1 text-sm text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100"
        >
          <ArrowLeft className="w-4 h-4" /> {t("builder.page.surveys")}
        </Link>
        <div className="mt-6">
          <LoadError message={loadError} onRetry={reload} />
        </div>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="h-[calc(100dvh-3.5rem-1px)] grid place-items-center text-neutral-500 dark:text-neutral-400 text-sm">
        <span className="inline-flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> {t("builder.page.loadingEditor")}
        </span>
      </div>
    );
  }

  const isPublished = status === "published";
  const accentFg = readableForeground(state.accent);
  const guardarTxt = saving
    ? t("builder.page.saving")
    : dirty
      ? t("builder.page.save")
      : t("builder.page.saved");
  const barra =
    "shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800";
  const vacia = !state.questions.length;
  // Lo que en pantalla ancha ya está en la barra se esconde acá (`lg:hidden`…).
  const menu: MenuItem[] = [
    ...(soloLectura
      ? []
      : ([
          { key: "undo", label: t("builder.page.undo"), icon: Undo2, onClick: historia.undo, disabled: !historia.canUndo, className: "sm:hidden" },
          { key: "redo", label: t("builder.page.redo"), icon: Redo2, onClick: historia.redo, disabled: !historia.canRedo, className: "sm:hidden" },
          { key: "s0", separator: true, className: "sm:hidden" },
          { key: "ai", label: t("builder.page.ai"), hint: t("builder.page.aiTitle"), icon: Sparkles, onClick: () => setGenOpen(true), className: "lg:hidden" },
          { key: "bank", label: t("builder.page.bank"), hint: t("builder.bank.title"), icon: Library, onClick: () => setBankOpen(true), className: "xl:hidden" },
          { key: "design", label: t("builder.page.design"), hint: t("builder.page.designTitle"), icon: Palette, onClick: () => abrirDiseno(), className: "lg:hidden" },
          { key: "exam", label: t("builder.page.exam"), hint: t("builder.page.examTitle"), icon: GraduationCap, onClick: () => abrirTema("exam"), className: "xl:hidden" },
          { key: "lang", label: t("builder.page.languages"), hint: t("builder.lang.title"), icon: Languages, onClick: () => setLangOpen(true), disabled: vacia },
          { key: "wording", label: t("builder.page.wording"), hint: t("builder.page.wordingTitle"), icon: SpellCheck2, onClick: () => setWordingOpen(true), disabled: vacia },
          { key: "versions", label: t("builder.versions.title"), icon: History, onClick: () => setVersionsOpen(true) },
        ] satisfies MenuItem[])),
    { key: "comments", label: t("builder.page.comments"), icon: MessageSquare, onClick: () => setCommentsOpen(true) },
    { key: "s1", separator: true },
    { key: "responses", label: t("builder.page.responses"), icon: ListChecks, href: `/surveys/${id}`, className: "xl:hidden" },
    ...(isPublished
      ? [{ key: "view", label: t("builder.page.view"), icon: ExternalLink, onClick: () => window.open(`/s/${slug}`, "_blank", "noopener") }]
      : []),
    { key: "keys", label: t("builder.page.shortcuts"), icon: Keyboard, onClick: () => setAtajosOpen(true), className: "max-sm:hidden" },
    ...(isPublished && !soloLectura
      ? ([
          { key: "s2", separator: true },
          { key: "close", label: t("share.closeSurvey"), hint: t("share.closeHint"), icon: Lock, danger: true, onClick: cerrar },
        ] satisfies MenuItem[])
      : []),
  ];

  // Lo del menú que no es un ajuste de los paneles también se encuentra buscando.
  const herramientas: Herramienta[] = menu.flatMap((m) =>
    "separator" in m || m.disabled || !m.onClick || ["undo", "redo", "design", "exam", "view", "close"].includes(m.key)
      ? []
      : [{ key: m.key, label: m.label, hint: m.hint, onClick: m.onClick }]
  );

  function irAOpcion(d: Destino, label: string) {
    if (d.panel === "design") abrirDiseno(d.tema);
    else if (d.panel === "survey") abrirTema(d.tema);
    else {
      // En la pregunta elegida si la tiene; si no, en la primera que la tenga.
      const q =
        selectedQuestion && aplicaA(selectedQuestion, d)
          ? selectedQuestion
          : state?.questions.find((x) => aplicaA(x, d));
      if (!q) return;
      setDesignOpen(false);
      setSelectedId(q.id);
      if (d.grupo) setGrupo(d.grupo);
      setVista("props");
    }
    setBuscada({ label, tema: d.panel === "question" ? d.grupo : d.tema });
  }

  return (
    <>
    {soloLectura && (
      <div role="status" className="fixed bottom-4 left-1/2 z-[55] flex -translate-x-1/2 items-center gap-3 rounded-full bg-neutral-900 px-4 py-2 text-xs text-white shadow-lg dark:bg-neutral-100 dark:text-neutral-900">
        {t("builder.readOnly")}
        <button type="button" onClick={() => setCommentsOpen(true)} className="inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline">
          <MessageSquare className="h-3.5 w-3.5" /> {t("builder.page.comments")}
        </button>
      </div>
    )}
    {/* Alto = pantalla menos el header del panel (3.5rem y su borde): el editor ocupa
        todo el ancho y nunca scrollea la página, sólo sus paneles. */}
    <div className="flex h-[calc(100dvh-3.5rem-1px)] flex-col bg-neutral-50 dark:bg-neutral-950">
      {/* Barra: guardar y publicar están SIEMPRE a la vista. Lo de uso frecuente
          aparece a medida que hay lugar; lo demás vive en el menú «Más». */}
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-neutral-200 bg-white px-2 dark:border-neutral-800 dark:bg-neutral-900 sm:px-4 lg:gap-3">
        <Link
          href="/surveys"
          aria-label={t("builder.page.surveys")}
          title={t("builder.page.surveys")}
          className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <input
          value={state.title}
          readOnly={soloLectura}
          onChange={(e) => mutate((prev) => ({ ...prev, title: e.target.value }))}
          placeholder={t("builder.page.titlePlaceholder")}
          aria-label={t("builder.page.titlePlaceholder")}
          className="min-w-0 flex-1 truncate border-b border-transparent bg-transparent py-1 text-sm font-semibold outline-none hover:border-neutral-200 focus:border-neutral-400 dark:hover:border-neutral-700 dark:focus:border-neutral-500 sm:text-base"
        />
        <span className="hidden sm:contents">
          <StatusBadge status={status} />
        </span>

        {!soloLectura && (
          <>
            <div className="hidden shrink-0 items-center sm:flex">
              <button
                onClick={historia.undo}
                disabled={!historia.canUndo}
                title={`${t("builder.page.undo")} (Ctrl+Z)`}
                aria-label={t("builder.page.undo")}
                className="rounded-md p-1.5 text-neutral-600 hover:bg-neutral-100 disabled:opacity-30 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                onClick={historia.redo}
                disabled={!historia.canRedo}
                title={`${t("builder.page.redo")} (Ctrl+Shift+Z)`}
                aria-label={t("builder.page.redo")}
                className="rounded-md p-1.5 text-neutral-600 hover:bg-neutral-100 disabled:opacity-30 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                <Redo2 className="h-4 w-4" />
              </button>
            </div>
            <button onClick={() => setGenOpen(true)} className={`${barra} hidden lg:inline-flex`} title={t("builder.page.aiTitle")}>
              <Sparkles className="h-4 w-4" /> {t("builder.page.ai")}
            </button>
            <button onClick={() => setBankOpen(true)} className={`${barra} hidden xl:inline-flex`} title={t("builder.bank.title")}>
              <Library className="h-4 w-4" /> {t("builder.page.bank")}
            </button>
            <button
              onClick={() => (designOpen ? setDesignOpen(false) : abrirDiseno())}
              aria-pressed={designOpen}
              className={`${barra} hidden lg:inline-flex ${designOpen ? "bg-neutral-100 dark:bg-neutral-800" : ""}`}
              title={t("builder.page.designTitle")}
            >
              <Palette className="h-4 w-4" /> {t("builder.page.design")}
            </button>
            <button
              onClick={() => abrirTema("exam")}
              className={`${barra} hidden xl:inline-flex`}
              style={state.evaluation.enabled ? { backgroundColor: state.accent, color: accentFg } : undefined}
              title={t("builder.page.examTitle")}
            >
              <GraduationCap className="h-4 w-4" /> {t("builder.page.exam")}
            </button>
          </>
        )}
        <Link href={`/surveys/${id}`} className={`${barra} ${soloLectura ? "inline-flex" : "hidden xl:inline-flex"}`}>
          <ListChecks className="h-4 w-4" /> {t("builder.page.responses")}
        </Link>

        <Menu
          label={t("builder.page.more")}
          trigger={<MoreHorizontal className="h-5 w-5" />}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
          items={menu}
        />

        {!soloLectura && (
          <>
            {/* Sólo se muestra si hay algo que atender: que está todo guardado
                ya lo dice el botón. */}
            {autoStatus === "conflict" ? (
              <button
                onClick={() => reload()}
                className="hidden max-w-[11rem] text-left text-xs font-medium leading-tight text-red-600 underline dark:text-red-400 sm:block"
                title={t("builder.page.conflictTitle")}
              >
                {t("builder.page.conflict")}
              </button>
            ) : autoStatus === "error" ? (
              <span role="status" className="hidden shrink-0 text-xs font-medium text-red-600 dark:text-red-400 sm:block" title={t("builder.page.unsavedTitle")}>
                {t("builder.page.unsaved")}
              </span>
            ) : null}
            <button
              onClick={() => save()}
              disabled={saving || !dirty}
              aria-label={guardarTxt}
              title={`${guardarTxt}${dirty && !saving ? " (Ctrl+S)" : ""}`}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-sm font-medium sm:min-w-[7.25rem] sm:px-3 ${
                autoStatus === "error" || autoStatus === "conflict"
                  ? "border-red-300 text-red-700 dark:border-red-800 dark:text-red-300"
                  : dirty && !saving
                    ? "border-neutral-300 text-neutral-800 hover:bg-neutral-50 dark:border-neutral-600 dark:text-neutral-100 dark:hover:bg-neutral-800"
                    : "border-transparent text-neutral-500 dark:text-neutral-400"
              }`}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : dirty ? <Save className="h-4 w-4" /> : <Check className="h-4 w-4" />}
              <span className="hidden sm:inline">{guardarTxt}</span>
            </button>
          </>
        )}
        {(isPublished || !soloLectura) && (
          <button
            onClick={isPublished ? () => setShareOpen("link") : publicar}
            disabled={publishing}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-60 sm:px-4"
            style={{ backgroundColor: state.accent, color: accentFg }}
          >
            {publishing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isPublished ? (
              <Share2 className="h-4 w-4" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {isPublished ? t("share.button") : status === "closed" ? t("builder.page.reopen") : t("builder.page.publish")}
          </button>
        )}
      </header>

      <fieldset disabled={soloLectura} className="contents">
      {state.passthrough.length > 0 && (
        <div className="shrink-0 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900 px-4 py-2 text-xs text-amber-800 dark:text-amber-300">
          {t("builder.page.passthroughPre", { n: state.passthrough.length })}{" "}
          <Link href={`/surveys/${id}`} className="underline font-medium">
            {t("builder.page.passthroughLink")}
          </Link>
          .
        </div>
      )}

      {/* Three-pane editor. En pantallas chicas mantenemos un ancho mínimo y
          dejamos scroll horizontal: así, al reducir el zoom del navegador, los
          tres paneles conservan su tamaño y la vista previa sigue siendo legible
          (en vez de que el panel central se aplaste a una franja). */}
      {/* Pantallas angostas (tablet en vertical): pestañas para ir de un panel a otro. */}
      <nav className="flex shrink-0 border-b border-neutral-200 bg-white text-sm dark:border-neutral-800 dark:bg-neutral-900 lg:hidden"
        aria-label={t("builder.panes.label")}>
        {(["list", "preview", "props"] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={vista === v}
            onClick={() => setVista(v)}
            className={`flex-1 py-2.5 font-medium ${vista === v ? "border-b-2 text-neutral-900 dark:text-neutral-100" : "text-neutral-500 dark:text-neutral-400"}`}
            style={vista === v ? { borderColor: state.accent } : undefined}
          >
            {t(`builder.panes.${v}`)}
          </button>
        ))}
      </nav>
      <div className="flex flex-1 min-h-0 overflow-x-auto">
        <div className="flex h-full w-full lg:min-w-[900px]">
        <aside className={`${vista === "list" ? "flex" : "hidden"} w-full flex-col shrink-0 border-r border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-950 lg:flex lg:w-[260px] xl:w-[300px]`}>
          <QuestionListPanel
            questions={state.questions}
            selectedId={selectedId}
            accent={state.accent}
            onAdd={(tipo) => {
              setDesignOpen(false);
              addQuestion(tipo);
            }}
            onReorder={reorder}
            onSelect={(qid) => {
              setSelectedId(qid);
              setDesignOpen(false);
              // En pantalla angosta, elegir una pregunta lleva a sus ajustes.
              if (qid) setVista("props");
            }}
            onDuplicate={duplicateQuestion}
            onDelete={deleteQuestion}
          />
        </aside>

        <main className={`${vista === "preview" ? "block" : "hidden"} min-w-0 flex-1 lg:block`}>
          <LivePreview
            schema={schema}
            accent={state.accent}
            design={state.design}
            language={language}
          />
        </main>

        <aside ref={panelRef} className={`${vista === "props" ? "block" : "hidden"} w-full shrink-0 overflow-y-auto border-l border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900 lg:block lg:w-[300px] xl:w-[340px]`}>
          {!soloLectura && (
            <div className="sticky top-0 z-10 border-b border-neutral-100 bg-white px-5 py-3 dark:border-neutral-800 dark:bg-neutral-900">
              <OptionsSearch
                questions={state.questions}
                examen={state.evaluation.enabled}
                herramientas={herramientas}
                onIr={irAOpcion}
              />
            </div>
          )}
          {designOpen ? (
            <DesignPanel
              tema={temaDiseno}
              onAbrirTema={setTemaDiseno}
              onClose={() => setDesignOpen(false)}
              design={state.design}
              onChange={setDesign}
              accent={state.accent}
              onAccentChange={(accent) => mutate((prev) => ({ ...prev, accent }))}
            />
          ) : (
            <Temas abierto={selectedQuestion ? grupo : tema} onAbrir={selectedQuestion ? setGrupo : setTema}>
              <PropertiesPanel
                question={selectedQuestion}
                questions={state.questions}
                onQuestionChange={patchQuestion}
                onBack={() => setSelectedId(null)}
                description={state.description}
                onePerPage={state.onePerPage}
                showProgress={state.showProgress}
                opensAt={state.opensAt}
                closesAt={state.closesAt}
                maxResponses={state.maxResponses}
                maxAttempts={state.maxAttempts}
                thankyouMessage={state.thankyouMessage}
                gradingMessage={state.gradingMessage}
                redirectUrl={state.redirectUrl}
                slug={slug}
                onSlugCommit={commitSlug}
                timezone={timezone}
                onSurveyChange={(patch) => mutate((prev) => ({ ...prev, ...patch }))}
                evaluation={state.evaluation}
                onEvaluationChange={setEvaluation}
                accent={state.accent}
                surveyId={id}
              />
              {!selectedQuestion && (
                <div className="px-5 pb-6">
                  <AccessSettings
                    surveyId={id}
                    accent={state.accent}
                    accessMode={accessMode}
                    accessPin={accessPin}
                    resultsMode={resultsMode}
                    resultsReleased={resultsReleased}
                    notifyEmails={notifyEmails}
                    requireCaptcha={requireCaptcha}
                    onChange={(patch) => {
                      if (patch.accessMode !== undefined) setAccessMode(patch.accessMode);
                      if (patch.accessPin !== undefined) setAccessPin(patch.accessPin);
                      if (patch.resultsMode !== undefined) setResultsMode(patch.resultsMode);
                      if (patch.resultsReleased !== undefined)
                        setResultsReleased(patch.resultsReleased);
                      if (patch.notifyEmails !== undefined)
                        setNotifyEmails(patch.notifyEmails);
                      if (patch.requireCaptcha !== undefined)
                        setRequireCaptcha(patch.requireCaptcha);
                    }}
                  />
                  {state.questions.length > 0 && (
                    <p className="border-t border-neutral-100 pt-4 text-xs leading-relaxed text-neutral-600 dark:border-neutral-800 dark:text-neutral-400">
                      {t("builder.props.selectQuestionHint")}
                    </p>
                  )}
                </div>
              )}
            </Temas>
          )}
        </aside>
        </div>
      </div>

      <GenerateDialog
        open={genOpen}
        accent={state.accent}
        language={language || "es"}
        surveyId={id}
        existingTitles={state.questions.map((q) => q.title).filter(Boolean)}
        onClose={() => setGenOpen(false)}
        onInsert={insertGenerated}
        onUsage={sumarUso}
      />

      {bankOpen && (
        <BankDialog
          surveyId={id}
          accent={state.accent}
          onClose={() => setBankOpen(false)}
          onInsert={insertElements}
          editorItems={(() => {
            const els = ((schema as { pages?: { elements?: Record<string, unknown>[] }[] }).pages ?? []).flatMap(
              (p) => p.elements ?? []
            );
            const ev = (builderToEvaluation(state)?.questions ?? {}) as Record<string, Record<string, unknown>>;
            return state.questions
              .map((q) => {
                const el = els.find((e) => e.name === q.name);
                return el ? { name: q.name, title: q.title, element: el, grading: ev[q.name] ?? null } : null;
              })
              .filter((x): x is NonNullable<typeof x> => x !== null);
          })()}
        />
      )}

      {versionsOpen && (
        <VersionHistoryDialog
          surveyId={id}
          currentSchema={schema}
          accent={state.accent}
          onClose={() => setVersionsOpen(false)}
          // Recarga la encuesta restaurada (y limpia deshacer: lo anterior
          // quedó guardado como versión).
          onRestored={reload}
        />
      )}

      {wordingOpen && (
        <WordingReviewDialog
          surveyId={id}
          questions={state.questions}
          accent={state.accent}
          onClose={() => setWordingOpen(false)}
          onUsage={sumarUso}
          onApply={(qid, title) =>
            mutate((prev) => ({
              ...prev,
              questions: prev.questions.map((q) => (q.id === qid ? { ...q, title } : q)),
            }))
          }
        />
      )}

      {langOpen && (
        <LanguagesDialog
          surveyId={id}
          accent={state.accent}
          beforeTranslate={async () => {
            if (dirty && !(await guardarTodo(true))) throw new Error(t("builder.page.saveError"));
          }}
          onClose={() => setLangOpen(false)}
          onUsage={sumarUso}
        />
      )}

      {/* Se muestra al cerrar el generador o la revisión (encima los taparía),
          con el consumo sumado de todas las llamadas de esa sesión. */}
      {lastUsage && !genOpen && !wordingOpen && !langOpen && (
        <UsageModal usage={lastUsage} onClose={() => setLastUsage(null)} />
      )}
      </fieldset>
    </div>
      {atajosOpen && <ShortcutsDialog onClose={() => setAtajosOpen(false)} />}
      {shareOpen && (
        <ShareDialog
          slug={slug}
          title={state.title}
          accent={state.accent}
          accessMode={accessMode}
          accessPin={accessPin}
          justPublished={shareOpen === "nueva"}
          onClose={() => setShareOpen(false)}
        />
      )}
      {commentsOpen && (
        <aside className="fixed bottom-4 right-4 top-20 z-50 flex w-[min(380px,calc(100vw-2rem))] flex-col rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-neutral-900"
          aria-label={t("collab.title")}>
          <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3 dark:border-neutral-800">
            <h2 className="text-sm font-semibold dark:text-neutral-100">{t("collab.title")}</h2>
            <button onClick={() => setCommentsOpen(false)} aria-label={t("builder.inv.close")} className="text-neutral-600 dark:text-neutral-400 hover:text-neutral-700">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            <CommentsPanel
              surveyId={id}
              questions={state.questions.filter((q) => q.type !== "section").map((q) => ({ name: q.name, title: q.title || q.name }))}
            />
          </div>
        </aside>
      )}

    </>
  );
}

function StatusBadge({ status }: { status: "draft" | "published" | "closed" }) {
  const { t } = useI18n();
  const map = {
    draft: { key: "builder.page.status.draft", cls: "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300" },
    published: { key: "builder.page.status.published", cls: "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300" },
    closed: { key: "builder.page.status.closed", cls: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
  } as const;
  const { key, cls } = map[status];
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${cls}`}>
      {t(key)}
    </span>
  );
}

function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const panelRef = useDialogA11y(onClose);
  const filas: [string, string][] = [
    ["Ctrl + Z", t("builder.page.undo")],
    ["Ctrl + Shift + Z", t("builder.page.redo")],
    ["Ctrl + S", t("builder.page.save")],
    ["Ctrl + D", t("builder.keys.duplicate")],
    ["Alt + ↑ / ↓", t("builder.keys.move")],
    ["Supr", t("builder.keys.delete")],
    ["?", t("builder.page.shortcuts")],
  ];
  return (
    <div
      className="fixed inset-0 z-[70] grid place-items-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t("builder.page.shortcuts")}
      onClick={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl outline-none dark:bg-neutral-900"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-3 text-sm font-semibold dark:text-neutral-100">{t("builder.page.shortcuts")}</h2>
        <dl className="space-y-1.5 text-sm">
          {filas.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-3">
              <dt className="text-neutral-600 dark:text-neutral-300">{v}</dt>
              <dd>
                <kbd className="rounded border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 font-mono text-xs dark:border-neutral-700 dark:bg-neutral-800">
                  {k}
                </kbd>
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400">{t("builder.keys.hint")}</p>
      </div>
    </div>
  );
}
