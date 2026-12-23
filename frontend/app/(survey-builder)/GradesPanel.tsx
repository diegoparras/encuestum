"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Loader2,
  RefreshCw,
  Download,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  Check,
  Eye,
  FileText,
} from "lucide-react";
import {
  surveyApi,
  Analytics,
  ResponseItem,
  SURVEY_ACCENT,
} from "./surveyApi";
import { questionTypeLabel } from "./builder/model";
import { DesglosePregunta } from "./DesglosePregunta";
import { AppealsPanel, IntegrityFlags } from "./Examenes";
import { useI18n } from "@/lib/i18n";
import { plural, useFormato } from "@/lib/formato";
import { tinta } from "@/lib/tinta";
import { readableForeground } from "./builder/model";

interface Props {
  surveyId: string;
  accent?: string;
}

export function GradesPanel({ surveyId, accent = SURVEY_ACCENT }: Props) {
  const { t } = useI18n();
  const { numero } = useFormato();
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [responses, setResponses] = useState<ResponseItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [grading, setGrading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [onlyReview, setOnlyReview] = useState(false);
  // Títulos de las preguntas: sin esto la corrección listaba el nombre interno
  // (`radiogroup_1`) y corregir era adivinar de qué pregunta se hablaba.
  const [titles, setTitles] = useState<Record<string, string>>({});
  // Si la encuesta retiene el comentario de la IA, el corrector necesita saberlo:
  // sin su visto bueno nadie lo lee.
  const [revisaComentarios, setRevisaComentarios] = useState(false);
  // Fila de la tabla por pregunta sobre la que está el mouse (o el foco).
  const [desglose, setDesglose] = useState<{ name: string; rect: DOMRect } | null>(null);

  async function load() {
    try {
      const [an, resp, sv] = await Promise.all([
        surveyApi.analytics(surveyId),
        surveyApi.responses(surveyId),
        surveyApi.get(surveyId),
      ]);
      const mapa: Record<string, string> = {};
      for (const page of (sv.json_schema as any)?.pages ?? []) {
        for (const el of page?.elements ?? []) {
          if (el?.name) mapa[el.name] = el.title || el.name;
        }
      }
      setTitles(mapa);
      setRevisaComentarios((sv.evaluation as any)?.feedbackReview === "on");
      setAnalytics(an);
      setResponses(resp);
      setError(null);
    } catch (e: any) {
      setError(e?.message || t("gr.err.load"));
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surveyId]);

  async function gradeAll() {
    setGrading(true);
    setProgress(null);
    try {
      // Corre en segundo plano: se consulta el avance hasta que termina.
      const { job_id } = await surveyApi.gradeAll(surveyId);
      for (;;) {
        await new Promise((r) => setTimeout(r, 1500));
        const job = await surveyApi.getJob(surveyId, job_id);
        if (job.progress?.total) setProgress({ done: job.progress.done ?? 0, total: job.progress.total });
        if (job.status === "done") break;
        if (job.status === "failed") throw new Error(job.last_error || t("gr.err.job"));
      }
      await load();
    } catch (e: any) {
      setError(e?.message || t("gr.err.grade"));
    } finally {
      setGrading(false);
      setProgress(null);
    }
  }

  function exportCsv() {
    if (!responses) return;
    const cols = new Set<string>();
    responses.forEach((r) => Object.keys(r.answers || {}).forEach((k) => cols.add(k)));
    const answerCols = [...cols];
    const header = [
      "id",
      "submitted_at",
      "score",
      "max_score",
      "percent",
      "needs_review",
      ...answerCols,
    ];
    const rows = responses.map((r) => [
      r.id,
      r.submitted_at,
      r.score ?? "",
      r.max_score ?? "",
      r.grade?.percent ?? "",
      r.needs_review ? "1" : "0",
      ...answerCols.map((c) => csvCell(r.answers?.[c])),
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${t("gb.csvName")}-${surveyId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const shown = useMemo(() => {
    if (!responses) return [];
    return onlyReview ? responses.filter((r) => r.needs_review) : responses;
  }, [responses, onlyReview]);

  if (error)
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40">
        {error}
      </div>
    );
  if (!analytics || !responses)
    return (
      <div className="flex items-center gap-2 text-neutral-500 text-sm dark:text-neutral-400">
        <Loader2 className="w-4 h-4 animate-spin" /> {t("gr.loading")}
      </div>
    );

  return (
    <div className="space-y-6">
      {/* Summary tiles */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Tile label={t("gr.responses")} value={analytics.responses} />
        <Tile
          label={t("gr.average")}
          value={analytics.avg_percent != null ? `${numero(analytics.avg_percent)}%` : "—"}
          accent={accent}
        />
        <Tile
          label={t("gr.passRate")}
          value={analytics.pass_rate != null ? `${numero(analytics.pass_rate)}%` : "—"}
        />
        <Tile
          label={t("gb.review")}
          value={analytics.needs_review}
          warn={analytics.needs_review > 0}
        />
      </div>

      {analytics.reliability && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-neutral-200 bg-white px-4 py-3 text-sm dark:border-neutral-800 dark:bg-neutral-900">
          <span className="font-medium text-neutral-800 dark:text-neutral-100">
            {t("gr.reliability", { a: numero(analytics.reliability.alpha, 2, true) })}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-medium ${
              analytics.reliability.level === "buena"
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                : analytics.reliability.level === "aceptable"
                  ? "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300"
                  : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
            }`}
          >
            {t(`gr.rel.${analytics.reliability.level}`)}
          </span>
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            {t("gr.relHelp", { q: analytics.reliability.items, n: analytics.reliability.n })}
          </span>
        </div>
      )}

      <AppealsPanel surveyId={surveyId} accent={accent} onResolved={load} />

      {/* Distribution + actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <Distribution buckets={analytics.score_distribution} accent={accent} />
        <div className="flex items-center gap-2">
          <button
            onClick={gradeAll}
            disabled={grading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-60 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            {grading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            {grading && progress
              ? t("gr.progress", { a: progress.done, b: progress.total })
              : grading
                ? t("gr.grading")
                : t("gr.gradeAll")}
          </button>
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <Download className="w-4 h-4" /> CSV
          </button>
        </div>
      </div>

      {/* Per-question analytics */}
      {analytics.per_question.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
          <table className="min-w-full text-sm">
            <thead className="bg-neutral-50 text-neutral-500 dark:bg-neutral-950 dark:text-neutral-400">
              <tr>
                <th className="text-right font-medium px-3 py-2 w-12">{t("gr.col.n")}</th>
                <th className="text-left font-medium px-3 py-2">{t("gr.col.question")}</th>
                <th className="text-left font-medium px-3 py-2">{t("gr.col.type")}</th>
                <th className="text-left font-medium px-3 py-2">{t("gr.responses")}</th>
                <th className="text-left font-medium px-3 py-2">{t("gr.col.correct")}</th>
                <th className="text-left font-medium px-3 py-2">{t("gr.col.avg")}</th>
                <th
                  className="text-left font-medium px-3 py-2"
                  title={t("gr.discHelp")}
                >
                  {t("gr.col.disc")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {analytics.per_question.map((q) => {
                const hayDesglose = !!q.breakdown?.length;
                const mostrar = (e: React.SyntheticEvent<HTMLTableRowElement>) =>
                  hayDesglose &&
                  setDesglose({ name: q.name, rect: e.currentTarget.getBoundingClientRect() });
                return (
                <tr
                  key={q.name}
                  tabIndex={hayDesglose ? 0 : undefined}
                  onMouseEnter={mostrar}
                  onFocus={mostrar}
                  onMouseLeave={() => setDesglose(null)}
                  onBlur={() => setDesglose(null)}
                  className={hayDesglose ? "cursor-help outline-none hover:bg-neutral-50 focus:bg-neutral-50 dark:hover:bg-neutral-800/60 dark:focus:bg-neutral-800/60" : undefined}
                >
                  {/* El número de la pregunta EN LA ENCUESTA, para poder ir a
                      buscarla al editor. */}
                  <td className="px-3 py-2 text-right tabular-nums text-neutral-500 dark:text-neutral-400">
                    {q.number ?? "—"}
                  </td>
                  {/* El título completo queda en el tooltip: acá se corta para
                      que la tabla no se vuelva ilegible con preguntas largas. */}
                  <td className="px-3 py-2 max-w-[22rem] text-neutral-800 dark:text-neutral-200">
                    <div className="truncate" title={q.title || q.name}>
                      {q.title || q.name}
                    </div>
                    {/* Alertas del análisis de ítems, debajo del título: en una
                        columna propia la tabla se desbordaba. */}
                    {!!q.flags?.length && (
                      <div className="mt-1">
                        <ItemFlags flags={q.flags} distractors={q.distractors} />
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 text-neutral-600 dark:text-neutral-300">
                    {tipoPregunta(t, q.type)}
                  </td>
                  <td className="px-3 py-2">{q.responses}</td>
                  <td className="px-3 py-2">{numero(q.correct_rate)}%</td>
                  <td className="px-3 py-2">
                    {q.avg_score_pct != null ? `${numero(q.avg_score_pct)}%` : "—"}
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    <DiscBar value={q.discrimination ?? null} />
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {desglose &&
        (() => {
          const q = analytics.per_question.find((x) => x.name === desglose.name);
          return q ? (
            <DesglosePregunta
              titulo={q.title || q.name}
              opciones={q.breakdown || []}
              ancla={desglose.rect}
            />
          ) : null;
        })()}

      {/* Responses / scorecard */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">
            {t("gr.responses")} ({shown.length})
          </h3>
          <label className="flex items-center gap-1.5 text-xs text-neutral-600 cursor-pointer dark:text-neutral-400">
            <input
              type="checkbox"
              checked={onlyReview}
              onChange={(e) => setOnlyReview(e.target.checked)}
            />
            {t("gr.onlyReview")}
          </label>
        </div>
        <div className="space-y-2">
          {shown.map((r) => (
            <ResponseRow
              key={r.id}
              surveyId={surveyId}
              response={r}
              accent={accent}
              titles={titles}
              revisaComentarios={revisaComentarios}
              onSaved={load}
            />
          ))}
          {shown.length === 0 && (
            <div className="rounded-lg border border-dashed border-neutral-300 py-8 text-center text-neutral-600 text-sm dark:border-neutral-700 dark:text-neutral-400">
              {t(onlyReview ? "gr.noneReview" : "gr.none")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ResponseRow({
  surveyId,
  response,
  accent,
  titles,
  revisaComentarios,
  onSaved,
}: {
  surveyId: string;
  response: ResponseItem;
  accent: string;
  titles: Record<string, string>;
  revisaComentarios: boolean;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const { fechaHora, numero } = useFormato();
  const [open, setOpen] = useState(false);
  const [awards, setAwards] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const grade = response.grade;
  const pct = grade?.percent ?? null;
  const questions = grade?.questions ?? [];
  const aprobado = !!grade?.feedback_approved;
  const hayCambios =
    Object.keys(awards).length > 0 || Object.keys(feedback).length > 0;

  async function saveOverride(aprobar?: boolean) {
    setSaving(true);
    try {
      await surveyApi.override(surveyId, response.id, {
        awards,
        clear_review: true,
        ...(Object.keys(feedback).length ? { feedback } : {}),
        ...(aprobar === undefined ? {} : { approve_feedback: aprobar }),
      });
      setAwards({});
      setFeedback({});
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-lg border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left"
      >
        {open ? (
          <ChevronDown className="w-4 h-4 text-neutral-600 dark:text-neutral-400" />
        ) : (
          <ChevronRight className="w-4 h-4 text-neutral-600 dark:text-neutral-400" />
        )}
        <span className="text-xs text-neutral-600 shrink-0 dark:text-neutral-400">
          {fechaHora(response.submitted_at)}
        </span>
        <span className="flex-1" />
        {response.needs_review && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-700 px-2 py-0.5 text-[11px] font-medium dark:bg-amber-950/40">
            <AlertTriangle className="w-3 h-3" /> {t("gr.review")}
          </span>
        )}
        {typeof response.meta?.form === "string" && (
          <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
            title={t("gr.formTip")}>
            {t("gr.form", { f: response.meta.form })}
          </span>
        )}
        <IntegrityFlags meta={response.meta} compact />
        {grade?.overridden && (
          <span className="rounded-full bg-blue-100 text-blue-700 px-2 py-0.5 text-[11px] font-medium dark:bg-blue-950/40">
            {t("gr.adjusted")}
          </span>
        )}
        <span className="text-sm font-semibold" style={tinta(accent)}>
          {response.score ?? "—"}/{response.max_score ?? "—"}
          {pct != null ? ` · ${numero(pct)}%` : ""}
        </span>
      </button>

      {open && (
        <div className="px-4 pb-4 border-t border-neutral-100 pt-3 space-y-2 dark:border-neutral-800">
          {questions.length === 0 && (
            <p className="text-xs text-neutral-500 dark:text-neutral-400">{t("gr.notGraded")}</p>
          )}
          {questions.map((q: any) => (
            <div key={q.name} className="flex items-start gap-3">
              <VerdictDot verdict={q.verdict} />
              <div className="min-w-0 flex-1">
                <div className="text-sm text-neutral-800 dark:text-neutral-200">
                  {titles[q.name] || q.name}{" "}
                  <span
                    className="rounded px-1.5 py-0.5 text-[10px] font-medium text-neutral-500 ring-1 ring-inset ring-neutral-200 dark:text-neutral-400 dark:ring-neutral-700"
                    title={
                      q.grader === "llm"
                        ? t("gr.byAi")
                        : t("gr.byKey")
                    }
                  >
                    {q.grader === "llm" ? t("gr.ai") : t("gr.exact")}
                  </span>
                </div>
                {/* Qué contestó: quien corrige tenía la misma ceguera que el
                    alumno — veía el veredicto pero no la respuesta. */}
                <div className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-300">
                  <span className="text-neutral-500 dark:text-neutral-400">{t("appeals.answered")}</span>{" "}
                  {formatearRespuesta(response.answers?.[q.name], t)}
                </div>
                {/* El comentario es editable: lo que redacta la IA es un
                    borrador, y quien corrige es el que responde por él. */}
                {(q.feedback || q.feedback_edited) && (
                  <textarea
                    rows={2}
                    value={feedback[q.name] ?? q.feedback_edited ?? q.feedback ?? ""}
                    onChange={(e) =>
                      setFeedback((f) => ({ ...f, [q.name]: e.target.value }))
                    }
                    placeholder={t("gr.commentPlaceholder")}
                    className="mt-1 w-full resize-y rounded-md border border-neutral-200 bg-white px-2 py-1 text-xs text-neutral-600 outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                  />
                )}
                {q.feedback_edited && (
                  <div className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                    {t("gr.edited", { x: q.feedback ?? "" })}
                  </div>
                )}
                {Array.isArray(q.evidence) && q.evidence.length > 0 && (
                  <div className="text-[11px] text-neutral-500 italic mt-0.5 dark:text-neutral-400">
                    “{q.evidence.join("… ")}”
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <input
                  type="number"
                  min={0}
                  max={q.points}
                  step={0.5}
                  defaultValue={q.awarded}
                  onChange={(e) =>
                    setAwards((a) => ({ ...a, [q.name]: Number(e.target.value) }))
                  }
                  className="w-14 rounded-md border border-neutral-200 px-2 py-1 text-sm outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                />
                <span className="text-xs text-neutral-500 dark:text-neutral-400">/{q.points}</span>
              </div>
            </div>
          ))}

          <div className="flex items-center justify-between pt-1">
            <Link
              href={`/surveys/${surveyId}/report/${response.id}`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
            >
              <FileText className="w-3.5 h-3.5" /> {t("gr.report")}
            </Link>
            {questions.length > 0 && (
              <div className="flex items-center gap-2">
                {revisaComentarios && (
                  <button
                    onClick={() => saveOverride(!aprobado)}
                    disabled={saving}
                    title={
                      aprobado
                        ? t("gr.seen")
                        : t("gr.unseen")
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${
                      aprobado
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                        : "border-neutral-200 text-neutral-600 dark:border-neutral-700 dark:text-neutral-300"
                    }`}
                  >
                    {aprobado ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> {t("gr.published")}
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" /> {t("gr.publish")}
                      </>
                    )}
                  </button>
                )}
                <button
                  onClick={() => saveOverride()}
                  disabled={saving || !hayCambios}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  style={{ backgroundColor: accent, color: readableForeground(accent) }}
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  {t("gr.save")}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Tile({
  label,
  value,
  accent,
  warn,
}: {
  label: string;
  value: React.ReactNode;
  accent?: string;
  warn?: boolean;
}) {
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="text-[11px] font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
        {label}
      </div>
      <div
        className="mt-1 text-2xl font-bold text-neutral-800 dark:text-neutral-100"
        style={warn ? tinta("#d97706") : accent ? tinta(accent) : undefined}
      >
        {value}
      </div>
    </div>
  );
}

function Distribution({ buckets, accent }: { buckets: number[]; accent: string }) {
  const { t } = useI18n();
  const max = Math.max(1, ...buckets);
  return (
    <div>
      <div className="text-[11px] font-medium uppercase tracking-wide text-neutral-500 mb-1.5 dark:text-neutral-400">
        {t("gr.distribution")}
      </div>
      <div className="flex items-end gap-1 h-20">
        {buckets.map((b, i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <div
              className="w-5 rounded-t"
              style={{
                height: `${(b / max) * 64 + 2}px`,
                backgroundColor: accent,
                opacity: 0.35 + (i / (buckets.length - 1)) * 0.65,
              }}
              title={`${i * 10}-${i * 10 + 10}%: ${b}`}
            />
            <span className="text-[9px] text-neutral-500 dark:text-neutral-400">{i * 10}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function VerdictDot({ verdict }: { verdict: string }) {
  const color =
    verdict === "correct"
      ? "#22c55e"
      : verdict === "partial"
      ? "#f59e0b"
      : verdict === "ungraded"
      ? "#9ca3af"
      : "#ef4444";
  return (
    <span
      className="mt-1.5 w-2.5 h-2.5 rounded-full shrink-0"
      style={{ backgroundColor: color }}
      aria-hidden
    />
  );
}

function csvCell(v: any): string {
  if (v === undefined || v === null) return "";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}


/** La respuesta tal como se lee (booleanos y listas incluidos). */
function formatearRespuesta(v: any, t: (k: string) => string): React.ReactNode {
  if (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length))
    return <span className="italic text-neutral-500 dark:text-neutral-400">{t("gr.noAnswer")}</span>;
  if (typeof v === "boolean") return v ? t("common.yes") : t("common.no");
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

/** Señales del análisis de ítems: claves de la etiqueta y de la explicación. */
const FLAG_LABELS: Record<string, { label: string; tip?: string }> = {
  muy_facil: { label: "gr.flag.easy", tip: "gr.flag.easyTip" },
  muy_dificil: { label: "gr.flag.hard", tip: "gr.flag.hardTip" },
  discriminacion_negativa: { label: "gr.flag.key", tip: "gr.flag.keyTip" },
  discrimina_poco: { label: "gr.flag.low", tip: "gr.flag.lowTip" },
  distractor_inutil: { label: "gr.flag.unused" },
  distractor_ambiguo: { label: "gr.flag.ambiguous" },
};

function tipoPregunta(t: (k: string) => string, type?: string | null): string {
  if (!type) return "";
  const nombre = t(`builder.qtype.${type}`);
  // Un tipo que el editor no ofrece (encuesta importada): el nombre crudo.
  return nombre === `builder.qtype.${type}` ? questionTypeLabel(type) : nombre;
}

function ItemFlags({
  flags,
  distractors,
}: {
  flags: string[];
  distractors?: { never_chosen: string[]; attracts_top: { option: string; upper: number; lower: number }[] };
}) {
  const { t } = useI18n();
  if (!flags.length) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {flags.map((f) => {
        const info = FLAG_LABELS[f] ?? { label: f };
        let tip = info.tip ? t(info.tip) : "";
        if (f === "distractor_inutil" && distractors)
          tip = t("gr.flag.unusedTip", { x: distractors.never_chosen.join(", ") });
        if (f === "distractor_ambiguo" && distractors)
          tip = distractors.attracts_top
            .map(
              (d) =>
                t("gr.flag.ambiguousTip", { o: d.option, a: Math.round(d.upper * 100), b: Math.round(d.lower * 100) })
            )
            .join(". ");
        const grave = f === "discriminacion_negativa";
        return (
          <span
            key={f}
            title={tip}
            className={`cursor-help rounded-full px-1.5 py-0.5 text-[11px] font-medium ${
              grave
                ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
                : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
            }`}
          >
            {t(info.label)}
          </span>
        );
      })}
    </div>
  );
}

function DiscBar({ value }: { value: number | null }) {
  const { t } = useI18n();
  const { numero } = useFormato();
  if (value == null)
    return (
      <span className="text-xs text-neutral-500 dark:text-neutral-400" title={t("gr.disc10")}>
        —
      </span>
    );
  const color = value < 0 ? "#dc2626" : value < 0.2 ? "#d97706" : "#16a34a";
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="relative h-1.5 w-12 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
        <span
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ width: `${Math.min(100, Math.abs(value) * 100)}%`, backgroundColor: color }}
        />
      </span>
      <span style={tinta(color)}>{numero(value, 2, true)}</span>
    </span>
  );
}
