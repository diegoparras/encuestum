"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Copy,
  Download,
  ExternalLink,
  LayoutTemplate,
  Loader2,
  Lock,
  MoreHorizontal,
  Pencil,
  Save,
  Send,
  Share2,
} from "lucide-react";
import { toast } from "sonner";
import {
  surveyApi,
  ResponseItem,
  SURVEY_ACCENT,
  downloadResponses,
} from "../../surveyApi";
import { useAsyncData } from "@/lib/useAsyncData";
import { LoadError } from "@/components/LoadError";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { useI18n } from "@/lib/i18n";
import { GradesPanel } from "../../GradesPanel";
import { GradebookPanel } from "../../GradebookPanel";
import { InsightsPanel } from "../../InsightsPanel";
import { FunnelCard, SummaryPanel } from "../../SummaryPanel";
import { ReportPanel } from "../../ReportPanel";
import { ResponsesPanel } from "../../ResponsesPanel";
import { ApprovalBanner, CommentsPanel } from "../../Colaboracion";
import { ShareDialog } from "../../ShareDialog";
import { useMe } from "../../MeContext";
import { readableForeground, themeToAccent } from "../../builder/model";

type Tab = "gradebook" | "grading" | "responses" | "summary" | "report";
const TABS_ENCUESTA: Tab[] = ["summary", "responses", "report"];
const TABS_EXAMEN: Tab[] = ["gradebook", "grading", ...TABS_ENCUESTA];

export default function SurveyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { t } = useI18n();
  const me = useMe();
  // Sólo la encuesta se carga al montar. La lista completa de respuestas es
  // pesada: se baja recién cuando se abre su pestaña.
  const {
    data: survey,
    status,
    error,
    reload,
    setData: setSurvey,
  } = useAsyncData((signal) => surveyApi.get(id, signal), [id]);

  const [title, setTitle] = useState("");
  const [schemaText, setSchemaText] = useState("");
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shareOpen, setShareOpen] = useState<false | "nueva" | "link">(false);
  const [exporting, setExporting] = useState<"csv" | "xlsx" | null>(null);

  // Lista completa de respuestas: carga perezosa. `null` = todavía no pedida.
  const [responses, setResponses] = useState<ResponseItem[] | null>(null);
  const [responsesError, setResponsesError] = useState<string | null>(null);
  // Conteo liviano (agregado del embudo, sin bajar la lista) para la pestaña y
  // para habilitar la exportación.
  const [count, setCount] = useState<number | null>(null);

  // Al cambiar de encuesta, olvidamos las respuestas de la anterior.
  useEffect(() => {
    setResponses(null);
    setResponsesError(null);
    setCount(null);
  }, [id]);

  const loadResponses = useCallback(() => {
    setResponsesError(null);
    surveyApi
      .responses(id)
      .then((r) => {
        setResponses(r);
        setCount(r.length);
      })
      .catch((e) => setResponsesError((e as Error)?.message || t("common.loadError.body")));
  }, [id, t]);

  const esExamen = !!survey?.evaluation?.enabled;
  // La pestaña vive en la dirección: recargar o compartir el link abre la misma.
  const pedida = useSearchParams().get("tab") as Tab | null;
  const permitidas = esExamen ? TABS_EXAMEN : TABS_ENCUESTA;
  const tab: Tab = pedida && permitidas.includes(pedida) ? pedida : permitidas[0];
  const setTab = (x: Tab) => window.history.replaceState(null, "", `?tab=${x}`);

  useEffect(() => {
    if (survey && tab === "responses" && responses === null && !responsesError) loadResponses();
  }, [survey, tab, responses, responsesError, loadResponses]);

  useEffect(() => {
    let cancelled = false;
    surveyApi
      .getFunnel(id)
      .then((f) => !cancelled && setCount((c) => c ?? f.responses))
      .catch(() => {
        /* sólo es el número de la pestaña: si falla, no se muestra */
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Título y JSON editables: se refrescan sólo si cambió ESE dato, para que
  // guardar el título no se lleve puesto lo que se esté escribiendo en el JSON.
  const tituloGuardado = survey?.title ?? "";
  const schemaGuardado = useMemo(() => (survey ? JSON.stringify(survey.json_schema, null, 2) : ""), [survey]);
  useEffect(() => setTitle(tituloGuardado), [tituloGuardado]);
  useEffect(() => setSchemaText(schemaGuardado), [schemaGuardado]);

  const parsed = useMemo(() => {
    try {
      return { value: JSON.parse(schemaText) as Record<string, any>, error: null };
    } catch (e: any) {
      return { value: null, error: e?.message as string };
    }
  }, [schemaText]);

  const activeOrg = me.orgs.find((o) => o.id === me.active_org_id) ?? me.orgs[0];
  // Borrar respuestas es irreversible: la UI solo lo ofrece a admin/owner (el
  // backend lo exige igual).
  const puedeBorrar = ["admin", "owner"].includes(activeOrg?.role ?? "");
  const soloLectura = activeOrg?.role === "viewer";

  // El título se guarda solo al salir del campo (o con Enter).
  async function saveTitle() {
    const nuevo = title.trim();
    if (!survey || soloLectura || nuevo === tituloGuardado) return;
    if (!nuevo) {
      setTitle(tituloGuardado);
      return;
    }
    try {
      setSurvey(await surveyApi.update(id, { title: nuevo }));
      toast.success(t("surveys.detail.saved"));
    } catch (e: any) {
      toast.error(e?.message || t("surveys.detail.saveError"));
    }
  }

  async function saveSchema() {
    if (!survey || !parsed.value) return;
    setSaving(true);
    try {
      // Con la huella de lo que se cargó: si el editor visual la cambió
      // mientras tanto, el servidor avisa en vez de pisar ese trabajo.
      setSurvey(
        await surveyApi.update(id, { json_schema: parsed.value, base_content_hash: survey.content_hash ?? null })
      );
      toast.success(t("surveys.detail.saved"));
    } catch (e: any) {
      toast.error(e?.message || t("surveys.detail.saveError"));
    } finally {
      setSaving(false);
    }
  }

  async function publicar() {
    if (!(survey?.json_schema?.pages ?? []).some((p: any) => p?.elements?.length)) {
      toast.error(t("builder.page.publishEmpty"));
      return;
    }
    setBusy(true);
    try {
      const updated = await surveyApi.publish(id);
      setSurvey(updated);
      if (updated.status === "published") setShareOpen("nueva");
      // Con aprobación obligatoria, "publicar" queda como pedido.
      else if (updated.approval?.state === "pending") toast.success(t("collab.approval.requested"));
    } catch (e: any) {
      toast.error(e?.message || t("surveys.detail.statusError"));
    } finally {
      setBusy(false);
    }
  }

  async function cerrar() {
    if (!window.confirm(t("share.closeConfirm"))) return;
    setBusy(true);
    try {
      setSurvey(await surveyApi.close(id));
      toast.success(t("share.closed"));
    } catch (e: any) {
      toast.error(e?.message || t("surveys.detail.statusError"));
    } finally {
      setBusy(false);
    }
  }

  async function exportResponses(format: "csv" | "xlsx") {
    if (exporting) return;
    setExporting(format);
    try {
      await downloadResponses(id, format);
    } catch (e: any) {
      toast.error(e?.message || t("surveys.toast.exportError"));
    } finally {
      setExporting(null);
    }
  }

  async function duplicate() {
    setBusy(true);
    try {
      const copy = await surveyApi.duplicateSurvey(id);
      toast.success(t("surveys.toast.duplicatedOpening"));
      router.push(`/surveys/${copy.id}/edit`);
    } catch (e: any) {
      toast.error(e?.message || t("surveys.toast.duplicateError"));
      setBusy(false);
    }
  }

  async function saveTemplate() {
    try {
      await surveyApi.saveTemplate(id);
      toast.success(t("surveys.templateSaved"));
    } catch (e: any) {
      toast.error(e?.message || t("surveys.templateError"));
    }
  }

  if (status === "error" && !survey) {
    return (
      <div className="mx-auto max-w-5xl">
        <BackLink />
        <div className="mt-6">
          <LoadError message={error} onRetry={reload} />
        </div>
      </div>
    );
  }

  if (!survey) {
    return (
      <div className="mx-auto flex max-w-5xl items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
        <Loader2 className="h-4 w-4 animate-spin" /> {t("surveys.loading")}
      </div>
    );
  }

  const isPublished = survey.status === "published";
  const accent = themeToAccent(survey.theme);
  const conCuenta = count ? t("surveys.tabResponsesCount", { n: count }) : t("surveys.tabResponses");
  const tabs: [Tab, string][] = esExamen
    ? [
        ["gradebook", t("surveys.tabGrades")],
        ["grading", t("surveys.tabGrading")],
        ["responses", conCuenta],
        ["summary", t("surveys.tabSummary")],
        ["report", t("surveys.tabReport")],
      ]
    : [
        ["summary", t("surveys.tabSummary")],
        ["responses", conCuenta],
        ["report", t("surveys.tabReport")],
      ];

  const menu: MenuItem[] = [
    ...(isPublished
      ? [{ key: "open", label: t("surveys.open"), icon: ExternalLink, onClick: () => window.open(`/s/${survey.slug}`, "_blank", "noopener") }]
      : []),
    ...(soloLectura
      ? []
      : [
          { key: "dup", label: t("surveys.duplicate"), hint: t("surveys.duplicateDraftTitle"), icon: Copy, onClick: duplicate },
          { key: "tpl", label: t("surveys.saveAsTemplate"), hint: t("surveys.saveAsTemplateHint"), icon: LayoutTemplate, onClick: saveTemplate },
        ]),
    ...(isPublished && !soloLectura
      ? ([
          { key: "s", separator: true },
          { key: "close", label: t("share.closeSurvey"), hint: t("share.closeHint"), icon: Lock, danger: true, onClick: cerrar },
        ] satisfies MenuItem[])
      : []),
  ];

  const seccion =
    "rounded-xl border border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900";

  return (
    <div className="mx-auto max-w-5xl">
      <BackLink />

      <div className="mt-3 flex flex-col gap-4 md:flex-row md:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <input
            value={title}
            readOnly={soloLectura}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
            aria-label={t("surveys.detail.titlePlaceholder")}
            placeholder={t("surveys.detail.titlePlaceholder")}
            className="min-w-0 flex-1 truncate border-b border-transparent bg-transparent pb-1 text-2xl font-semibold outline-none hover:border-neutral-200 focus:border-neutral-400 dark:hover:border-neutral-700 dark:focus:border-neutral-500"
          />
          <span
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
              isPublished
                ? "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300"
                : survey.status === "closed"
                  ? "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                  : "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
            }`}
          >
            {t(`surveys.status.${survey.status}`)}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href={`/surveys/${id}/edit`}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800 md:flex-none"
          >
            <Pencil className="h-4 w-4" /> {t("share.edit")}
          </Link>
          {/* Un lector no publica (el backend lo exige igual), pero sí comparte. */}
          {(isPublished || !soloLectura) && (
            <button
              onClick={isPublished ? () => setShareOpen("link") : publicar}
              disabled={busy}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60 md:flex-none"
              style={{ backgroundColor: SURVEY_ACCENT, color: readableForeground(SURVEY_ACCENT) }}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isPublished ? (
                <Share2 className="h-4 w-4" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {isPublished ? t("share.button") : survey.status === "closed" ? t("builder.page.reopen") : t("surveys.publish")}
            </button>
          )}
          {menu.length > 0 && (
            <Menu
              label={t("builder.page.more")}
              trigger={<MoreHorizontal className="h-5 w-5" />}
              className="grid h-9 w-9 place-items-center rounded-lg text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
              items={menu}
            />
          )}
        </div>
      </div>

      <ApprovalBanner
        survey={survey}
        isAdmin={puedeBorrar}
        onChange={(s) => {
          setSurvey(s);
          if (s.status === "published") setShareOpen("nueva");
        }}
      />

      {/* Resultados: es a lo que se viene a esta pantalla. */}
      <div className="mt-8 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label={t("builder.page.responses")} className="flex max-w-full overflow-x-auto rounded-lg border border-neutral-200 bg-neutral-100/60 p-0.5 dark:border-neutral-800 dark:bg-neutral-950">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === key
                  ? "bg-white text-neutral-900 shadow-sm dark:bg-neutral-800 dark:text-neutral-100"
                  : "text-neutral-600 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {/* «Notas» tiene su propia descarga (la planilla): dos juntas confundían. */}
        {(tab === "responses" || tab === "grading") && (
          <ExportButtons exporting={exporting} disabled={count === 0} onExport={exportResponses} />
        )}
      </div>

      {tab === "gradebook" ? (
        <GradebookPanel surveyId={id} accent={accent} />
      ) : tab === "grading" ? (
        <GradesPanel surveyId={id} accent={accent} />
      ) : tab === "report" ? (
        <ReportPanel surveyId={id} accent={accent} surveyTitle={survey.title || t("surveys.untitled")} />
      ) : tab === "summary" ? (
        <div className="space-y-4">
          {/* Embudo de conversión: vistas → comenzaron → completaron */}
          <FunnelCard surveyId={id} accent={accent} />
          <SummaryPanel surveyId={id} accent={accent} />
        </div>
      ) : responsesError ? (
        <LoadError message={responsesError} onRetry={loadResponses} compact />
      ) : responses === null ? (
        <div className="flex items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
          <Loader2 className="h-4 w-4 animate-spin" /> {t("surveys.loading")}
        </div>
      ) : responses.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-300 px-4 py-10 text-center text-sm text-neutral-500 dark:border-neutral-700 dark:text-neutral-400">
          <p>{t("surveys.noResponses")}</p>
          {isPublished && (
            <button onClick={() => setShareOpen("link")} className="mt-3 inline-flex items-center gap-1.5 font-medium text-neutral-800 underline underline-offset-2 dark:text-neutral-100">
              <Share2 className="h-4 w-4" /> {t("share.title")}
            </button>
          )}
        </div>
      ) : (
        <ResponsesPanel
          responses={responses}
          schema={survey.json_schema}
          accent={accent}
          surveyId={id}
          canDelete={puedeBorrar}
          onReload={loadResponses}
        />
      )}

      {hasOpenText(survey.json_schema) && (
        <div className="mt-12">
          <InsightsPanel surveyId={id} accent={accent} />
        </div>
      )}

      <div className="mt-12 space-y-3">
        <details className={seccion}>
          <summary className="cursor-pointer text-sm font-medium text-neutral-700 dark:text-neutral-300">
            {t("collab.title")}
          </summary>
          <div className="mt-3">
            <CommentsPanel surveyId={id} />
          </div>
        </details>

        {/* El JSON crudo, al fondo y cerrado: es para ajustes finos. El camino
            recomendado es el editor visual. */}
        <details className={seccion}>
          <summary className="cursor-pointer text-sm font-medium text-neutral-700 dark:text-neutral-300">
            {t("surveys.schemaHeading")}
            <span className="ml-2 text-xs font-normal text-neutral-500 dark:text-neutral-400">{t("surveys.schemaAdvanced")}</span>
          </summary>
          <textarea
            value={schemaText}
            readOnly={soloLectura}
            onChange={(e) => setSchemaText(e.target.value)}
            spellCheck={false}
            aria-label={t("surveys.schemaHeading")}
            className="mt-3 h-80 w-full rounded-lg border border-neutral-300 bg-white p-3 font-mono text-xs outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
          />
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 basis-64 text-xs text-neutral-500 dark:text-neutral-400">
              {parsed.error ? (
                <span className="text-red-600 dark:text-red-400">{t("surveys.jsonInvalid", { error: parsed.error })}</span>
              ) : (
                <>
                  {t("surveys.schemaHelpBefore")}{" "}
                  <Link href={`/surveys/${id}/edit`} className="underline">
                    {t("surveys.schemaHelpLink")}
                  </Link>
                  {t("surveys.schemaHelpAfter")}
                </>
              )}
            </p>
            {!soloLectura && (
              <button
                onClick={saveSchema}
                disabled={saving || !!parsed.error || schemaText === schemaGuardado}
                className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-700 dark:hover:bg-neutral-800"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {t("share.saveJson")}
              </button>
            )}
          </div>
        </details>
      </div>

      {shareOpen && (
        <ShareDialog
          slug={survey.slug}
          title={survey.title || ""}
          accent={SURVEY_ACCENT}
          accessMode={survey.access_mode}
          accessPin={survey.access_pin}
          justPublished={shareOpen === "nueva"}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}

function ExportButtons({
  exporting,
  disabled,
  onExport,
}: {
  exporting: "csv" | "xlsx" | null;
  disabled: boolean;
  onExport: (format: "csv" | "xlsx") => void;
}) {
  const { t } = useI18n();
  const btn =
    "inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium hover:bg-neutral-50 dark:hover:bg-neutral-800 disabled:opacity-50 disabled:cursor-not-allowed";
  return (
    <div className="flex items-center gap-2 shrink-0">
      <button
        onClick={() => onExport("csv")}
        disabled={disabled || !!exporting}
        className={btn}
        title={disabled ? t("surveys.exportNoneTitle") : t("surveys.exportCsvTitle")}
      >
        {exporting === "csv" ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Download className="w-3.5 h-3.5" />
        )}
        CSV
      </button>
      <button
        onClick={() => onExport("xlsx")}
        disabled={disabled || !!exporting}
        className={btn}
        title={disabled ? t("surveys.exportNoneTitle") : t("surveys.exportXlsxTitle")}
      >
        {exporting === "xlsx" ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Download className="w-3.5 h-3.5" />
        )}
        Excel
      </button>
    </div>
  );
}

function hasOpenText(schema: Record<string, any> | null | undefined): boolean {
  for (const p of schema?.pages ?? []) {
    for (const el of p?.elements ?? []) {
      if (el?.type === "comment") return true;
      if (el?.type === "text" && el?.inputType !== "email") return true;
    }
  }
  return false;
}

function BackLink() {
  const { t } = useI18n();
  return (
    <Link
      href="/surveys"
      className="inline-flex items-center gap-1 text-sm text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100"
    >
      <ArrowLeft className="w-4 h-4" /> {t("surveys.back")}
    </Link>
  );
}
