"use client";

import React, { useEffect, useState } from "react";
import { Sparkles, Loader2, Quote, RefreshCw, MessageSquareText } from "lucide-react";
import { surveyApi, Insights, InsightTheme } from "./surveyApi";
import { derivePalette } from "./builder/model";
import { useI18n } from "@/lib/i18n";
import { plural, useFormato } from "@/lib/formato";

interface Props {
  surveyId: string;
  accent: string;
}

const SENTIMENT: Record<string, { label: string; bg: string; fg: string }> = {
  positive: { label: "ins.positive", bg: "#dcfce7", fg: "#15803d" },
  negative: { label: "ins.negative", bg: "#fee2e2", fg: "#b91c1c" },
  neutral: { label: "ins.neutral", bg: "#f1f5f9", fg: "#475569" },
  mixed: { label: "ins.mixed", bg: "#fef3c7", fg: "#b45309" },
};

export function InsightsPanel({ surveyId, accent }: Props) {
  const { t } = useI18n();
  const { fechaHora } = useFormato();
  const pal = derivePalette(accent);
  const [insights, setInsights] = useState<Insights | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        setInsights(await surveyApi.getInsights(surveyId));
      } catch (e: any) {
        // Sin análisis todavía llega vacío, no como error: esto es una falla.
        setError(e?.message || t("ins.err.load"));
      } finally {
        setLoading(false);
      }
    })();
  }, [surveyId]);

  async function generate() {
    setGenerating(true);
    setError(null);
    try {
      setInsights(await surveyApi.generateInsights(surveyId));
    } catch (e: any) {
      setError(
        e?.message?.includes("open-text")
          ? t("ins.err.noText")
          : e?.message || t("ins.err.gen")
      );
    } finally {
      setGenerating(false);
    }
  }

  const has = insights && insights.questions.length > 0;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span
            className="grid place-items-center w-8 h-8 rounded-lg"
            style={{ backgroundColor: pal.light, color: pal.strong }}
          >
            <Sparkles className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">{t("ins.title")}</h3>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {t("ins.sub")}
            </p>
          </div>
        </div>
        <button
          onClick={generate}
          disabled={generating}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
          style={{ backgroundColor: pal.accent, color: pal.fg }}
        >
          {generating ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : has ? (
            <RefreshCw className="w-4 h-4" />
          ) : (
            <Sparkles className="w-4 h-4" />
          )}
          {has ? t("ins.regen") : t("ins.gen")}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-neutral-500 text-sm dark:text-neutral-400">
          <Loader2 className="w-4 h-4 animate-spin" /> {t("common.loading")}
        </div>
      ) : !has && !error ? (
        <div
          className="rounded-2xl border border-dashed p-10 text-center"
          style={{ borderColor: pal.soft }}
        >
          <MessageSquareText className="w-7 h-7 mx-auto mb-2" style={{ color: pal.accent }} />
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            {t("ins.empty")}
          </p>
          <p className="text-xs text-neutral-500 mt-1 dark:text-neutral-400">
            {t("ins.emptySub")}
          </p>
        </div>
      ) : (
        has && (
          <div className="space-y-5">
            {insights!.generated_at && (
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {t("ins.when", { d: fechaHora(insights!.generated_at) })}
                {insights!.response_count != null &&
                  insights!.current_count != null &&
                  insights!.current_count > insights!.response_count && (
                    <span className="ml-1 font-medium text-amber-700 dark:text-amber-400">
                      · {plural(t, "ins.stale", insights!.current_count - insights!.response_count)}
                    </span>
                  )}
              </p>
            )}
            {insights!.questions.map((q) => (
              <QuestionCard key={q.name} title={q.title} n={q.n} summary={q.summary} pal={pal} />
            ))}
          </div>
        )
      )}
    </div>
  );
}

function QuestionCard({
  title,
  n,
  summary,
  pal,
}: {
  title: string;
  n: number;
  summary: { overall: string; themes: InsightTheme[]; key_takeaways: string[] };
  pal: ReturnType<typeof derivePalette>;
}) {
  const { t } = useI18n();
  return (
    <div
      className="rounded-2xl border bg-white overflow-hidden dark:bg-neutral-900"
      style={{ borderColor: pal.soft }}
    >
      <div className="px-5 py-4" style={{ backgroundColor: pal.light }}>
        <div className="flex items-center justify-between gap-3">
          <h4 className="text-sm font-semibold" style={{ color: pal.strong }}>
            {title}
          </h4>
          <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 shrink-0">
            {plural(t, "common.responses", n)}
          </span>
        </div>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">{summary.overall}</p>
      </div>

      <div className="p-5 space-y-4">
        {summary.themes.map((tema, i) => {
          const s = SENTIMENT[tema.sentiment] || SENTIMENT.neutral;
          return (
            <div key={i}>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">{tema.label}</span>
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{ backgroundColor: s.bg, color: s.fg }}
                >
                  {t(s.label)}
                </span>
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{ backgroundColor: pal.light, color: pal.strong }}
                >
                  {tema.count}
                </span>
              </div>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">{tema.summary}</p>
              {tema.evidence?.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  {tema.evidence.map((e, j) => (
                    <div
                      key={j}
                      className="flex gap-2 text-xs text-neutral-500 pl-3 border-l-2 dark:text-neutral-400"
                      style={{ borderColor: pal.ring }}
                    >
                      <Quote className="w-3 h-3 shrink-0 mt-0.5" style={{ color: pal.accent }} />
                      <span className="italic">{e}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {summary.key_takeaways?.length > 0 && (
          <div className="pt-3 border-t" style={{ borderColor: pal.soft }}>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500 mb-2 dark:text-neutral-400">
              {t("ins.takeaways")}
            </div>
            <ul className="space-y-1">
              {summary.key_takeaways.map((k, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-neutral-600 dark:text-neutral-300">
                  <span
                    className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: pal.accent }}
                  />
                  {k}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
