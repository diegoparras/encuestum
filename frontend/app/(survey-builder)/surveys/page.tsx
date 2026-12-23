"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Plus,
  ExternalLink,
  Loader2,
  LayoutTemplate,
  X,
  Copy,
  Trash2,
  RotateCcw,
  AlertTriangle,
  BarChart3,
  GraduationCap,
  MoreHorizontal,
} from "lucide-react";
import {
  surveyApi,
  SurveySummary,
  STARTER_SCHEMA,
  SURVEY_ACCENT,
} from "../surveyApi";
import {
  SURVEY_TEMPLATES,
  SurveyTemplate,
  templatePayload,
} from "../builder/templates";
import { useAsyncData } from "@/lib/useAsyncData";
import { FolderTree, SIN_CLASIFICAR, TODAS } from "../FolderTree";
import { LoadError, LoadErrorInline } from "@/components/LoadError";
import { Menu } from "@/components/ui/menu";
import { useI18n } from "@/lib/i18n";
import { useMe } from "../MeContext";
import { readableForeground } from "../builder/model";

const STATUS_STYLE: Record<SurveySummary["status"], string> = {
  draft: "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300",
  published: "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300",
  closed: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
};

export default function SurveysListPage() {
  const router = useRouter();
  const { t } = useI18n();
  const me = useMe();
  const soloLectura = me.orgs.find((o) => o.id === me.active_org_id)?.role === "viewer";
  const {
    data: surveys,
    status,
    error,
    reload,
  } = useAsyncData(() => surveyApi.list(), []);
  const [creating, setCreating] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [creatingId, setCreatingId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [trashOpen, setTrashOpen] = useState(false);
  const [trashingId, setTrashingId] = useState<string | null>(null);
  // Carpetas: se cargan aparte del listado para poder recargar una sin la otra.
  const { data: folders, reload: reloadFolders } = useAsyncData(
    () => surveyApi.listFolders(),
    []
  );
  const [carpeta, setCarpeta] = useState<string | null>(null);

  // Lista filtrada por la carpeta elegida. `null`/TODAS muestran todo; los
  // conteos se calculan sobre el total para que no bailen al filtrar.
  const visibles = (surveys ?? []).filter((s) => {
    if (!carpeta || carpeta === TODAS) return true;
    if (carpeta === SIN_CLASIFICAR) return !s.folder_id;
    return s.folder_id === carpeta;
  });
  const sinCarpeta = (surveys ?? []).filter((s) => !s.folder_id).length;

  // Borrar manda a la papelera (nada se destruye). Ofrecemos deshacer en el
  // toast, que es el momento en que el usuario se da cuenta del error.
  async function trashSurvey(id: string) {
    if (trashingId) return;
    setTrashingId(id);
    try {
      await surveyApi.remove(id);
      reload();
      toast.success(t("surveys.toast.trashed"), {
        action: {
          label: t("surveys.undo"),
          onClick: async () => {
            try {
              await surveyApi.restore(id);
              reload();
              toast.success(t("surveys.toast.restored"));
            } catch (e: any) {
              toast.error(e?.message || t("surveys.toast.restoreError"));
            }
          },
        },
      });
    } catch (e: any) {
      toast.error(e?.message || t("surveys.toast.trashError"));
    } finally {
      setTrashingId(null);
    }
  }

  async function createSurvey() {
    setCreating(true);
    try {
      const created = await surveyApi.create({
        title: t("surveys.newSurveyDefaultTitle"),
        json_schema: STARTER_SCHEMA,
        language: "es",
      });
      window.location.href = `/surveys/${created.id}/edit`;
    } catch (e: any) {
      toast.error(e?.message || t("surveys.toast.createError"));
      setCreating(false);
    }
  }

  async function duplicate(id: string) {
    if (duplicatingId) return;
    setDuplicatingId(id);
    try {
      const copy = await surveyApi.duplicateSurvey(id);
      toast.success(t("surveys.toast.duplicated"));
      router.push(`/surveys/${copy.id}/edit`);
    } catch (e: any) {
      toast.error(e?.message || t("surveys.toast.duplicateError"));
      setDuplicatingId(null);
    }
  }

  async function createFromTemplate(tpl: SurveyTemplate) {
    if (creatingId) return;
    setCreatingId(tpl.id);
    try {
      const created = await surveyApi.create(templatePayload(tpl));
      router.push(`/surveys/${created.id}/edit`);
    } catch (e: any) {
      toast.error(e?.message || t("surveys.toast.templateCreateError"));
      setCreatingId(null);
    }
  }

  return (
    <div>
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold">{t("surveys.title")}</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            {t("surveys.subtitle")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setTrashOpen(true)}
            aria-label={t("surveys.trash")}
            title={t("surveys.trash")}
            className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 dark:border-neutral-700 px-4 py-2 text-sm font-medium hover:bg-neutral-50 dark:hover:bg-neutral-800"
          >
            <Trash2 className="w-4 h-4" />
            <span className="hidden sm:inline">{t("surveys.trash")}</span>
          </button>
          {!soloLectura && (<>
          <button
            onClick={() => setGalleryOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 dark:border-neutral-700 px-4 py-2 text-sm font-medium hover:bg-neutral-50 dark:hover:bg-neutral-800"
          >
            <LayoutTemplate className="w-4 h-4" />
            {t("surveys.fromTemplate")}
          </button>
          <button
            onClick={createSurvey}
            disabled={creating}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60"
            style={{ backgroundColor: SURVEY_ACCENT, color: readableForeground(SURVEY_ACCENT) }}
          >
            {creating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            {t("surveys.newSurvey")}
          </button>
          </>)}
        </div>
      </div>

      {status === "loading" && (
        <div className="flex items-center gap-2 text-neutral-500 dark:text-neutral-400 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" /> {t("surveys.loading")}
        </div>
      )}

      {status === "error" && (
        <LoadError message={error} onRetry={reload} compact />
      )}

      {surveys && surveys.length === 0 && (
        <Onboarding
          soloLectura={soloLectura}
          onTemplate={() => setGalleryOpen(true)}
          onBlank={createSurvey}
          onDemo={(s) => router.push(`/surveys/${s.id}`)}
        />
      )}

      {surveys && surveys.length > 0 && (
        <div className="flex flex-col gap-6 sm:flex-row">
          <FolderTree
            folders={folders ?? []}
            selected={carpeta}
            onSelect={setCarpeta}
            onChanged={() => {
              reloadFolders();
              reload();
            }}
            looseCount={sinCarpeta}
            totalCount={surveys.length}
          />
          <div className="min-w-0 flex-1 divide-y divide-neutral-200 dark:divide-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
          {visibles.length === 0 && (
            <p className="px-5 py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
              {t("surveys.emptyFolder")}
            </p>
          )}
          {visibles.map((s) => (
            <div
              key={s.id}
              // Arrastrar la fila hasta una carpeta la mueve (ver FolderTree).
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/survey-id", s.id);
                e.dataTransfer.effectAllowed = "move";
              }}
              className="flex items-center gap-2 px-4 py-4 sm:gap-3 sm:px-5 hover:bg-neutral-50 dark:hover:bg-neutral-800"
            >
              <div className="min-w-0 flex-1">
                <Link
                  href={`/surveys/${s.id}/edit`}
                  className="font-medium hover:underline truncate block"
                >
                  {s.title || t("surveys.untitled")}
                </Link>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500 dark:text-neutral-400">
                  <span
                    className={`rounded-full px-2 py-0.5 font-medium ${STATUS_STYLE[s.status]}`}
                  >
                    {t(`surveys.status.${s.status}`)}
                  </span>
                  <Link href={`/surveys/${s.id}`} className="underline-offset-2 hover:underline">
                    {t("surveys.responsesCount", { n: s.response_count })}
                  </Link>
                  {s.is_evaluation && (
                    <span className="rounded-full bg-neutral-900/5 dark:bg-white/10 px-2 py-0.5 font-medium text-neutral-600 dark:text-neutral-400">
                      {t("surveys.exam")}
                    </span>
                  )}
                  <span className="hidden font-mono sm:inline">/s/{s.slug}</span>
                </div>
              </div>
              <Link
                href={`/surveys/${s.id}`}
                aria-label={t("builder.page.responses")}
                title={t("builder.page.responses")}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg p-2 text-sm font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-700 dark:hover:text-neutral-100 sm:px-3"
              >
                <BarChart3 className="h-4 w-4" />
                <span className="hidden sm:inline">{t("builder.page.responses")}</span>
              </Link>
              {(s.status === "published" || !soloLectura) && (
                <Menu
                  label={t("builder.page.more")}
                  trigger={
                    duplicatingId === s.id || trashingId === s.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <MoreHorizontal className="h-5 w-5" />
                    )
                  }
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-700 dark:hover:text-neutral-100"
                  items={[
                    ...(s.status === "published"
                      ? [{ key: "view", label: t("surveys.view"), icon: ExternalLink, onClick: () => window.open(`/s/${s.slug}`, "_blank", "noopener") }]
                      : []),
                    ...(soloLectura
                      ? []
                      : [
                          { key: "dup", label: t("surveys.duplicate"), icon: Copy, onClick: () => duplicate(s.id), disabled: !!duplicatingId },
                          { key: "del", label: t("surveys.deleteTitle"), icon: Trash2, danger: true, onClick: () => trashSurvey(s.id), disabled: !!trashingId },
                        ]),
                  ]}
                />
              )}
            </div>
          ))}
          </div>
        </div>
      )}

      {trashOpen && (
        <TrashPanel
          onClose={() => setTrashOpen(false)}
          onRestored={reload}
        />
      )}

      {galleryOpen && (
        <TemplateGallery
          creatingId={creatingId}
          onClose={() => {
            if (!creatingId) setGalleryOpen(false);
          }}
          onPick={createFromTemplate}
        />
      )}
    </div>
  );
}

// Papelera: restaurar es de un click; eliminar del todo pide una segunda
// confirmación en el propio botón (sin un confirm() nativo que se acepta sin
// leer), porque ahí sí se destruyen la encuesta y todas sus respuestas.
function TrashPanel({
  onClose,
  onRestored,
}: {
  onClose: () => void;
  onRestored: () => void;
}) {
  const { t, lang } = useI18n();
  const { data: trashed, status, error, reload } = useAsyncData(
    () => surveyApi.listTrash(),
    []
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  async function restore(id: string) {
    if (busyId) return;
    setBusyId(id);
    try {
      await surveyApi.restore(id);
      toast.success(t("surveys.toast.restored"));
      reload();
      onRestored();
    } catch (e: any) {
      toast.error(e?.message || t("surveys.toast.restoreError"));
    } finally {
      setBusyId(null);
    }
  }

  async function purge(id: string) {
    if (confirmId !== id) {
      setConfirmId(id); // primer click: pedir confirmación
      return;
    }
    if (busyId) return;
    setBusyId(id);
    try {
      await surveyApi.purge(id);
      toast.success(t("surveys.toast.purged"));
      setConfirmId(null);
      reload();
    } catch (e: any) {
      toast.error(e?.message || t("surveys.toast.purgeError"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 px-4 py-10"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-white dark:bg-neutral-900 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-neutral-200 dark:border-neutral-800 px-6 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Trash2 className="h-5 w-5 text-neutral-500 dark:text-neutral-400" />
              {t("surveys.trash.title")}
            </h2>
            <p className="mt-0.5 text-sm text-neutral-500 dark:text-neutral-400">
              {t("surveys.trash.subtitle")}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-700 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-300"
            aria-label={t("surveys.closeModal")}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          {status === "loading" && (
            <div className="flex items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
              <Loader2 className="h-4 w-4 animate-spin" /> {t("surveys.loading")}
            </div>
          )}

          {status === "error" && <LoadError message={error} onRetry={reload} compact />}

          {trashed && trashed.length === 0 && (
            <p className="py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
              {t("surveys.trash.empty")}
            </p>
          )}

          {trashed && trashed.length > 0 && (
            <div className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
              {trashed.map((s) => (
                <div key={s.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {s.title || t("surveys.untitled")}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-neutral-500 dark:text-neutral-400">
                        <span>{t("surveys.responsesCount", { n: s.response_count })}</span>
                        {s.deleted_at && (
                          <span>
                            {t("surveys.trash.deletedAt", {
                              d: new Date(s.deleted_at).toLocaleDateString(lang, {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              }),
                            })}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <button
                        onClick={() => restore(s.id)}
                        disabled={!!busyId}
                        className="inline-flex items-center gap-1 text-sm font-medium text-neutral-600 hover:text-neutral-900 disabled:opacity-50 dark:text-neutral-300 dark:hover:text-neutral-100"
                      >
                        {busyId === s.id && confirmId !== s.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                        {t("surveys.trash.restore")}
                      </button>
                      <button
                        onClick={() => purge(s.id)}
                        disabled={!!busyId}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm font-medium disabled:opacity-50 ${
                          confirmId === s.id
                            ? "bg-red-600 text-white hover:bg-red-700"
                            : "text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                        }`}
                      >
                        {busyId === s.id && confirmId === s.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                        {confirmId === s.id
                          ? t("surveys.trash.purgeConfirm")
                          : t("surveys.trash.purge")}
                      </button>
                    </div>
                  </div>

                  {confirmId === s.id && (
                    <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-red-50 p-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      {t("surveys.trash.purgeWarning")}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TemplateGallery({
  creatingId,
  onClose,
  onPick,
}: {
  creatingId: string | null;
  onClose: () => void;
  onPick: (t: SurveyTemplate) => void;
}) {
  const { t } = useI18n();
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 px-4 py-10"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-2xl bg-white dark:bg-neutral-900 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-neutral-200 dark:border-neutral-800 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold">{t("surveys.gallery.title")}</h2>
            <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
              {t("surveys.gallery.subtitle")}
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={!!creatingId}
            className="rounded-md p-1 text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-700 dark:hover:text-neutral-300 disabled:opacity-40"
            aria-label={t("surveys.closeModal")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <OrgTemplates disabled={!!creatingId} />

        <div className="grid grid-cols-1 gap-3 p-6 sm:grid-cols-2">
          {SURVEY_TEMPLATES.map((tpl) => {
            const isLoading = creatingId === tpl.id;
            const disabled = !!creatingId && !isLoading;
            return (
              <button
                key={tpl.id}
                onClick={() => onPick(tpl)}
                disabled={!!creatingId}
                className={`group relative flex flex-col items-start rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 text-left transition hover:border-neutral-300 dark:hover:border-neutral-700 hover:shadow-sm ${
                  disabled ? "opacity-50" : ""
                }`}
              >
                <div className="mb-2 flex w-full items-center justify-between gap-2">
                  <span
                    className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: tpl.accent }}
                  />
                  <span className="ml-auto rounded-full bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                    {t(`tpl.cat.${tpl.category}`)}
                  </span>
                </div>
                <div className="font-medium text-neutral-900 dark:text-neutral-100">{t(`tpl.name.${tpl.id}`)}</div>
                <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400 leading-snug">
                  {t(`tpl.desc.${tpl.id}`)}
                </p>
                {isLoading && (
                  <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> {t("surveys.creating")}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Plantillas guardadas por la organización (arriba de las de Encuestum). */
function OrgTemplates({ disabled }: { disabled: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const { data, setData, status, error, reload } = useAsyncData(() => surveyApi.listTemplates(), []);
  const [busy, setBusy] = useState<string | null>(null);
  if (status === "error")
    return (
      <div className="border-b border-neutral-200 px-6 py-4 dark:border-neutral-800">
        <LoadErrorInline message={error} onRetry={reload} />
      </div>
    );
  if (!data?.length) return null;
  return (
    <div className="border-b border-neutral-200 px-6 py-4 dark:border-neutral-800">
      <h3 className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t("surveys.orgTemplates")}</h3>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {data.map((tpl) => (
          <div key={tpl.id} className="flex items-start gap-2 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
            <button
              type="button"
              disabled={disabled || !!busy}
              onClick={async () => {
                setBusy(tpl.id);
                try {
                  const s = await surveyApi.useTemplate(tpl.id);
                  router.push(`/surveys/${s.id}/edit`);
                } catch (e) {
                  toast.error((e as Error)?.message || t("surveys.templateError"));
                  setBusy(null);
                }
              }}
              className="min-w-0 flex-1 text-left disabled:opacity-50"
            >
              <div className="font-medium text-neutral-900 dark:text-neutral-100">{tpl.title}</div>
              <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                {tpl.description || t("surveys.templateMeta", { n: tpl.questions, uses: tpl.uses })}
              </p>
              {busy === tpl.id && <Loader2 className="mt-1 h-3.5 w-3.5 animate-spin" />}
            </button>
            <button
              type="button"
              aria-label={t("surveys.deleteTemplate")}
              title={t("surveys.deleteTemplate")}
              onClick={async () => {
                if (!window.confirm(t("surveys.deleteTemplateConfirm", { name: tpl.title }))) return;
                try {
                  await surveyApi.deleteTemplate(tpl.id);
                  setData((cur) => (cur ?? []).filter((x) => x.id !== tpl.id));
                } catch (e) {
                  toast.error((e as Error)?.message || t("common.actionError"));
                }
              }}
              className="text-neutral-300 hover:text-red-600 dark:text-neutral-600"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Bienvenida cuando la organización todavía no tiene encuestas. */
function Onboarding({
  soloLectura,
  onTemplate,
  onBlank,
  onDemo,
}: {
  soloLectura: boolean;
  onTemplate: () => void;
  onBlank: () => void;
  onDemo: (s: { id: string }) => void;
}) {
  const { t } = useI18n();
  const [cargando, setCargando] = useState<"survey" | "exam" | null>(null);
  if (soloLectura)
    return (
      <div className="rounded-xl border border-dashed border-neutral-300 py-16 text-center text-neutral-500 dark:border-neutral-700 dark:text-neutral-400">
        {t("onboarding.viewerEmpty")}
      </div>
    );
  async function demo(kind: "survey" | "exam") {
    setCargando(kind);
    try {
      onDemo(await surveyApi.createDemo(kind));
    } catch (e) {
      toast.error((e as Error)?.message || t("onboarding.error"));
      setCargando(null);
    }
  }
  const tarjeta = "flex flex-col items-start gap-2 rounded-xl border border-neutral-200 bg-white p-5 text-left transition hover:border-neutral-300 hover:shadow-sm disabled:opacity-60 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-700";
  return (
    <section aria-labelledby="onb-title" className="rounded-2xl border border-neutral-200 bg-neutral-50/60 p-6 dark:border-neutral-800 dark:bg-neutral-900/40">
      <h2 id="onb-title" className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">{t("onboarding.title")}</h2>
      <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{t("onboarding.subtitle")}</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <button type="button" className={tarjeta} onClick={onTemplate}>
          <LayoutTemplate className="h-5 w-5" style={{ color: SURVEY_ACCENT }} />
          <span className="font-medium text-neutral-900 dark:text-neutral-100">{t("onboarding.template.title")}</span>
          <span className="text-sm text-neutral-500 dark:text-neutral-400">{t("onboarding.template.desc")}</span>
        </button>
        <button type="button" className={tarjeta} disabled={!!cargando} onClick={() => demo("survey")}>
          {cargando === "survey" ? <Loader2 className="h-5 w-5 animate-spin" /> : <BarChart3 className="h-5 w-5" style={{ color: SURVEY_ACCENT }} />}
          <span className="font-medium text-neutral-900 dark:text-neutral-100">{t("onboarding.demoSurvey.title")}</span>
          <span className="text-sm text-neutral-500 dark:text-neutral-400">{t("onboarding.demoSurvey.desc")}</span>
        </button>
        <button type="button" className={tarjeta} disabled={!!cargando} onClick={() => demo("exam")}>
          {cargando === "exam" ? <Loader2 className="h-5 w-5 animate-spin" /> : <GraduationCap className="h-5 w-5" style={{ color: SURVEY_ACCENT }} />}
          <span className="font-medium text-neutral-900 dark:text-neutral-100">{t("onboarding.demoExam.title")}</span>
          <span className="text-sm text-neutral-500 dark:text-neutral-400">{t("onboarding.demoExam.desc")}</span>
        </button>
      </div>
      <p className="mt-4 text-sm text-neutral-500 dark:text-neutral-400">
        <button type="button" onClick={onBlank} className="font-medium underline hover:text-neutral-700 dark:hover:text-neutral-200">
          {t("onboarding.blank")}
        </button>
        {" · "}
        <Link href="/members" className="font-medium underline hover:text-neutral-700 dark:hover:text-neutral-200">
          {t("onboarding.invite")}
        </Link>
      </p>
    </section>
  );
}
