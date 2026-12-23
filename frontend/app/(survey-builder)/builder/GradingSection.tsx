"use client";

import React from "react";
import { Switch } from "@/components/ui/switch";
import { BuilderQuestion, Choice, RevealMode, newRubricItem, rankingCorrectOrder } from "./model";
import { RubricEditor } from "./RubricEditor";
import { resolveAssetUrl } from "./design";
import { useI18n } from "@/lib/i18n";
import { toast } from "sonner";
import { surveyApi } from "../surveyApi";
import { tinta } from "@/lib/tinta";
import { readableForeground } from "./model";

interface Props {
  question: BuilderQuestion;
  accent: string;
  onChange: (patch: Partial<BuilderQuestion>) => void;
  /** Para pedirle a la IA las explicaciones de esta pregunta. */
  surveyId?: string;
}

const OPEN_TYPES = new Set(["text", "email", "comment"]);

export function GradingSection({ question: q, accent, onChange, surveyId }: Props) {
  const { t } = useI18n();
  const isOpen = OPEN_TYPES.has(q.type);
  const grader = q.grader ?? (isOpen ? "llm" : "auto");
  const choiceTexts = (q.choices ?? []).map((c) => c.text).filter((t) => t.trim());

  return (
    <div
      className="mt-5 rounded-xl border p-3"
      style={{ borderColor: `${accent}44`, backgroundColor: `${accent}0a` }}
    >
      <div className="flex items-center justify-between">
        <div className="text-xs font-semibold" style={tinta(accent)}>
          {t("builder.grade.title")}
        </div>
        <Switch
          checked={!!q.gradable}
          onCheckedChange={(v) =>
            onChange({ gradable: v, grader: q.grader ?? (isOpen ? "llm" : "auto") })
          }
        />
      </div>

      {q.gradable && (
        <div className="mt-3 space-y-3">
          <div className="flex items-center gap-3">
            <label className="text-xs font-medium text-neutral-600 dark:text-neutral-300">{t("builder.grade.points")}</label>
            <input
              type="number"
              min={0}
              step={0.5}
              value={q.points ?? 1}
              onChange={(e) => onChange({ points: Number(e.target.value) })}
              className="w-20 rounded-md border border-neutral-200 px-2 py-1.5 text-sm outline-none focus:border-neutral-400 dark:bg-neutral-800 dark:border-neutral-700 dark:text-neutral-100 dark:placeholder:text-neutral-500"
            />
          </div>

          {isOpen && (
            <div>
              <div className="text-xs font-medium text-neutral-600 dark:text-neutral-300 mb-1.5">
                {t("builder.grade.howGraded")}
              </div>
              <div className="flex gap-1 rounded-lg bg-neutral-100 dark:bg-neutral-800 p-0.5 text-xs">
                <GraderTab
                  active={grader === "llm"}
                  onClick={() => onChange({ grader: "llm" })}
                  accent={accent}
                >
                  {t("builder.grade.ai")}
                </GraderTab>
                <GraderTab
                  active={grader === "auto"}
                  onClick={() => onChange({ grader: "auto" })}
                  accent={accent}
                >
                  {t("builder.grade.exact")}
                </GraderTab>
              </div>
            </div>
          )}

          {/* Answer key by type */}
          {(q.type === "radiogroup" || q.type === "dropdown") && (
            <SingleCorrect
              choices={choiceTexts}
              value={q.correctText?.[0]}
              onChange={(v) => onChange({ correctText: v ? [v] : [] })}
            />
          )}

          {q.type === "checkbox" && (
            <MultiCorrect
              choices={choiceTexts}
              value={q.correctChoices ?? []}
              partial={!!q.partialCredit}
              onChange={(vals) => onChange({ correctChoices: vals })}
              onPartial={(v) => onChange({ partialCredit: v })}
            />
          )}

          {q.type === "ranking" && (
            <RankingCorrect
              order={rankingCorrectOrder(q)}
              partial={!!q.partialCredit}
              onChange={(v) => onChange({ correctOrder: v })}
              onPartial={(v) => onChange({ partialCredit: v })}
            />
          )}

          {q.type === "matrix" && (
            <MatrixCorrect
              rows={(q.matrixRows ?? []).map((r) => r.text).filter((x) => x.trim())}
              columns={(q.matrixColumns ?? []).map((c) => c.text).filter((x) => x.trim())}
              value={q.correctMatrix ?? {}}
              partial={!!q.partialCredit}
              onChange={(v) => onChange({ correctMatrix: v })}
              onPartial={(v) => onChange({ partialCredit: v })}
            />
          )}

          {q.type === "imagepicker" &&
            (q.multiSelect ? (
              <ImageMultiCorrect
                choices={q.choices ?? []}
                value={q.correctChoices ?? []}
                partial={!!q.partialCredit}
                onChange={(vals) => onChange({ correctChoices: vals })}
                onPartial={(v) => onChange({ partialCredit: v })}
              />
            ) : (
              <ImageSingleCorrect
                choices={q.choices ?? []}
                value={q.correctChoices?.[0]}
                onChange={(v) => onChange({ correctChoices: v ? [v] : [] })}
              />
            ))}

          {q.type === "boolean" && (
            <Field label={t("builder.grade.correctAnswer")}>
              <div className="flex gap-2">
                <PillButton
                  active={q.correctBool === true}
                  onClick={() => onChange({ correctBool: true })}
                  accent={accent}
                >
                  {q.labelTrue ?? "Sí"}
                </PillButton>
                <PillButton
                  active={q.correctBool === false}
                  onClick={() => onChange({ correctBool: false })}
                  accent={accent}
                >
                  {q.labelFalse ?? "No"}
                </PillButton>
              </div>
            </Field>
          )}

          {(q.type === "rating" || q.type === "number" || q.type === "slider") && (
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("builder.grade.correctValue")}>
                <input
                  type="number"
                  value={q.correctNumber ?? ""}
                  onChange={(e) =>
                    onChange({
                      correctNumber:
                        e.target.value === "" ? undefined : Number(e.target.value),
                    })
                  }
                  className="w-full rounded-md border border-neutral-200 px-2.5 py-1.5 text-sm outline-none focus:border-neutral-400 dark:bg-neutral-800 dark:border-neutral-700 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                />
              </Field>
              <Field label={t("builder.grade.tolerance")}>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={q.tolerance ?? 0}
                  onChange={(e) => onChange({ tolerance: Number(e.target.value) })}
                  className="w-full rounded-md border border-neutral-200 px-2.5 py-1.5 text-sm outline-none focus:border-neutral-400 dark:bg-neutral-800 dark:border-neutral-700 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                />
              </Field>
            </div>
          )}

          {isOpen && grader === "auto" && (
            <>
              <Field label={t("builder.grade.acceptedAnswers")}>
                <textarea
                  value={(q.correctText ?? []).join("\n")}
                  onChange={(e) =>
                    onChange({
                      correctText: e.target.value
                        .split("\n")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  rows={3}
                  className="w-full rounded-md border border-neutral-200 px-2.5 py-2 text-sm outline-none focus:border-neutral-400 dark:bg-neutral-800 dark:border-neutral-700 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                />
              </Field>
              <ToggleRow
                label={t("builder.grade.caseSensitive")}
                checked={!!q.caseSensitive}
                onChange={(v) => onChange({ caseSensitive: v })}
              />
            </>
          )}

          {isOpen && grader === "llm" && (
            <>
              <Field label={t("builder.grade.modelAnswer")}>
                <textarea
                  value={q.modelAnswer ?? ""}
                  onChange={(e) => onChange({ modelAnswer: e.target.value })}
                  rows={3}
                  placeholder={t("builder.grade.modelAnswerPlaceholder")}
                  className="w-full rounded-md border border-neutral-200 px-2.5 py-2 text-sm outline-none focus:border-neutral-400 dark:bg-neutral-800 dark:border-neutral-700 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                />
              </Field>
              <Field label={t("builder.grade.keyConcepts")}>
                <input
                  value={(q.keyConcepts ?? []).join(", ")}
                  onChange={(e) =>
                    onChange({
                      keyConcepts: e.target.value
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full rounded-md border border-neutral-200 px-2.5 py-1.5 text-sm outline-none focus:border-neutral-400 dark:bg-neutral-800 dark:border-neutral-700 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                />
              </Field>
              <Field label={t("builder.grade.rubric")}>
                <RubricEditor
                  rubric={q.rubric ?? []}
                  onChange={(rubric) => onChange({ rubric })}
                />
                {surveyId && <SuggestRubricButton q={q} surveyId={surveyId} onChange={onChange} />}
              </Field>
            </>
          )}

          <ExplanationsBlock q={q} accent={accent} choiceTexts={choiceTexts} onChange={onChange} surveyId={surveyId} />
        </div>
      )}
    </div>
  );
}

/**
 * Por qué la respuesta estaba mal, y si se revela la correcta.
 *
 * En preguntas de opción, la explicación va POR OPCIÓN: el motivo del error
 * depende de qué eligió la persona, y un texto genérico no despeja la duda.
 * Para el resto (y como red) hay una explicación de toda la pregunta.
 */
function ExplanationsBlock({
  q,
  accent,
  choiceTexts,
  onChange,
  surveyId,
}: {
  q: BuilderQuestion;
  accent: string;
  choiceTexts: string[];
  onChange: (patch: Partial<BuilderQuestion>) => void;
  surveyId?: string;
}) {
  const { t } = useI18n();
  const [abierto, setAbierto] = React.useState(false);
  const [redactando, setRedactando] = React.useState(false);
  const expl = q.explanations ?? {};
  const correctas = new Set(
    (q.correctChoices ?? []).concat(q.correctText ?? []).map(String)
  );
  const incorrectas = choiceTexts.filter((c) => !correctas.has(c));

  function setOpcion(opcion: string, texto: string) {
    onChange({ explanations: { ...expl, [opcion]: texto } });
  }

  return (
    <div className="mt-3 border-t pt-3" style={{ borderColor: `${accent}33` }}>
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        className="mb-2 flex w-full items-center gap-1 text-xs font-semibold"
        style={tinta(accent)}
      >
        {abierto ? "▾" : "▸"} {t("builder.grade.whyWrong")}
      </button>

      {abierto && (
        <>
          <label className="mb-3 flex items-start justify-between gap-3">
            <span className="text-xs text-neutral-600 dark:text-neutral-300">
              {t("builder.grade.revealCorrect")}
              <span className="mt-0.5 block text-[11px] text-neutral-500 dark:text-neutral-400">
                {t("builder.grade.revealCorrectHint")}
              </span>
            </span>
            <select
              value={q.revealCorrect ?? "inherit"}
              onChange={(e) =>
                onChange({
                  revealCorrect:
                    e.target.value === "inherit"
                      ? undefined
                      : (e.target.value as RevealMode),
                })
              }
              className="shrink-0 rounded-md border border-neutral-200 bg-white px-2 py-1 text-xs dark:border-neutral-700 dark:bg-neutral-800"
            >
              <option value="inherit">{t("builder.grade.revealInherit")}</option>
              <option value="always">{t("builder.grade.revealYes")}</option>
              <option value="onClose">{t("builder.grade.revealOnClose")}</option>
              <option value="never">{t("builder.grade.revealNo")}</option>
            </select>
          </label>

          {incorrectas.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {t("builder.grade.perOptionHint")}
                </p>
                {surveyId && (
                  <button
                    type="button"
                    disabled={redactando}
                    onClick={async () => {
                      setRedactando(true);
                      try {
                        const { explanations } = await surveyApi.explainOptions(surveyId, {
                          title: q.title,
                          correct: [...correctas],
                          wrong: incorrectas,
                        });
                        // No pisa lo que el autor ya escribió a mano.
                        const mezcla = { ...explanations, ...expl };
                        onChange({ explanations: mezcla });
                        toast.success(t("builder.grade.explainDone"));
                      } catch (e: any) {
                        toast.error(e?.message || t("builder.grade.explainError"));
                      } finally {
                        setRedactando(false);
                      }
                    }}
                    className="shrink-0 rounded-md border px-2 py-1 text-[11px] font-medium disabled:opacity-60"
                    style={{ borderColor: accent, ...tinta(accent) }}
                  >
                    {redactando ? t("builder.grade.explaining") : t("builder.grade.explainWithAi")}
                  </button>
                )}
              </div>
              {incorrectas.map((opcion) => (
                <label key={opcion} className="block">
                  <span className="mb-1 block truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                    {opcion}
                  </span>
                  <input
                    value={expl[opcion] ?? ""}
                    onChange={(e) => setOpcion(opcion, e.target.value)}
                    placeholder={t("builder.grade.perOptionPlaceholder")}
                    className="w-full rounded-md border border-neutral-200 px-2.5 py-1.5 text-sm outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                  />
                </label>
              ))}
            </div>
          )}

          <label className="mt-3 block">
            <span className="mb-1 block text-[11px] text-neutral-500 dark:text-neutral-400">
              {t("builder.grade.generalExplanation")}
            </span>
            <textarea
              value={q.explanation ?? ""}
              onChange={(e) => onChange({ explanation: e.target.value })}
              rows={2}
              placeholder={t("builder.grade.generalExplanationPlaceholder")}
              className="w-full rounded-md border border-neutral-200 px-2.5 py-2 text-sm outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
            />
          </label>
        </>
      )}
    </div>
  );
}

function SingleCorrect({
  choices,
  value,
  onChange,
}: {
  choices: string[];
  value?: string;
  onChange: (v: string) => void;
}) {
  const { t } = useI18n();
  if (!choices.length)
    return <Hint>{t("builder.grade.addOptionsSingle")}</Hint>;
  return (
    <Field label={t("builder.grade.correctOption")}>
      <div className="space-y-1">
        {choices.map((c) => (
          <label key={c} className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="radio"
              checked={value === c}
              onChange={() => onChange(c)}
            />
            {c}
          </label>
        ))}
      </div>
    </Field>
  );
}

function MultiCorrect({
  choices,
  value,
  partial,
  onChange,
  onPartial,
}: {
  choices: string[];
  value: string[];
  partial: boolean;
  onChange: (v: string[]) => void;
  onPartial: (v: boolean) => void;
}) {
  const { t } = useI18n();
  if (!choices.length)
    return <Hint>{t("builder.grade.addOptionsMulti")}</Hint>;
  function toggle(c: string) {
    onChange(value.includes(c) ? value.filter((x) => x !== c) : [...value, c]);
  }
  return (
    <Field label={t("builder.grade.correctOptions")}>
      <div className="space-y-1">
        {choices.map((c) => (
          <label key={c} className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={value.includes(c)}
              onChange={() => toggle(c)}
            />
            {c}
          </label>
        ))}
      </div>
      <div className="mt-2">
        <ToggleRow
          label={t("builder.grade.partialCredit")}
          checked={partial}
          onChange={onPartial}
        />
      </div>
    </Field>
  );
}

// Answer key for imagepicker: choose the correct option(s) by their thumbnail
// and label. Stores the option text in q.correctChoices (matching the model).
function choiceKey(c: Choice, i: number): string {
  return c.text?.trim() ? c.text : `Opción ${i + 1}`;
}

function ImageChoiceThumb({ choice }: { choice: Choice }) {
  if (!choice.imageUrl)
    return (
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded bg-neutral-100 dark:bg-neutral-800 text-[10px] text-neutral-600 dark:text-neutral-400">
        —
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={resolveAssetUrl(choice.imageUrl)}
      alt=""
      className="h-9 w-9 shrink-0 rounded object-cover bg-neutral-100 dark:bg-neutral-800"
    />
  );
}

function ImageSingleCorrect({
  choices,
  value,
  onChange,
}: {
  choices: Choice[];
  value?: string;
  onChange: (v: string) => void;
}) {
  const { t } = useI18n();
  if (!choices.length)
    return <Hint>{t("builder.grade.addOptionsSingle")}</Hint>;
  return (
    <Field label={t("builder.grade.correctImage")}>
      <div className="space-y-1">
        {choices.map((c, i) => {
          const key = choiceKey(c, i);
          return (
            <label
              key={c.id}
              className="flex items-center gap-2 text-sm cursor-pointer"
            >
              <input
                type="radio"
                checked={value === key}
                onChange={() => onChange(key)}
              />
              <ImageChoiceThumb choice={c} />
              <span className="truncate">{key}</span>
            </label>
          );
        })}
      </div>
    </Field>
  );
}

function ImageMultiCorrect({
  choices,
  value,
  partial,
  onChange,
  onPartial,
}: {
  choices: Choice[];
  value: string[];
  partial: boolean;
  onChange: (v: string[]) => void;
  onPartial: (v: boolean) => void;
}) {
  const { t } = useI18n();
  if (!choices.length)
    return <Hint>{t("builder.grade.addOptionsMulti")}</Hint>;
  function toggle(key: string) {
    onChange(value.includes(key) ? value.filter((x) => x !== key) : [...value, key]);
  }
  return (
    <Field label={t("builder.grade.correctImages")}>
      <div className="space-y-1">
        {choices.map((c, i) => {
          const key = choiceKey(c, i);
          return (
            <label
              key={c.id}
              className="flex items-center gap-2 text-sm cursor-pointer"
            >
              <input
                type="checkbox"
                checked={value.includes(key)}
                onChange={() => toggle(key)}
              />
              <ImageChoiceThumb choice={c} />
              <span className="truncate">{key}</span>
            </label>
          );
        })}
      </div>
      <div className="mt-2">
        <ToggleRow label={t("builder.grade.partialCredit")} checked={partial} onChange={onPartial} />
      </div>
    </Field>
  );
}

function GraderTab({
  active,
  onClick,
  accent,
  children,
}: {
  active: boolean;
  onClick: () => void;
  accent: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 rounded-md px-2 py-1 font-medium transition-colors ${
        active ? "bg-white dark:bg-neutral-900 shadow-sm" : "text-neutral-500 dark:text-neutral-400"
      }`}
      style={active ? tinta(accent) : undefined}
    >
      {children}
    </button>
  );
}

function PillButton({
  active,
  onClick,
  accent,
  children,
}: {
  active: boolean;
  onClick: () => void;
  accent: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
        active ? "text-white border-transparent" : "border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300"
      }`}
      style={active ? { backgroundColor: accent, color: readableForeground(accent) } : undefined}
    >
      {children}
    </button>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-300 mb-1.5">{label}</span>
      {children}
    </label>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-neutral-500 dark:text-neutral-400">{children}</p>;
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-neutral-700 dark:text-neutral-300">{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

/** Rúbrica propuesta por la IA leyendo hasta 10 respuestas reales de esta
 *  pregunta (sólo tiene sentido una vez que hay respuestas). */
function SuggestRubricButton({
  q,
  surveyId,
  onChange,
}: {
  q: BuilderQuestion;
  surveyId: string;
  onChange: (patch: Partial<BuilderQuestion>) => void;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = React.useState(false);
  const [errores, setErrores] = React.useState<string[]>([]);

  async function sugerir() {
    if ((q.rubric ?? []).length && !window.confirm(t("builder.grade.suggestRubricConfirm"))) return;
    setBusy(true);
    try {
      const r = await surveyApi.suggestRubric(surveyId, q.name, {
        title: q.title,
        model_answer: q.modelAnswer,
        points: q.points,
      });
      onChange({
        rubric: r.rubric.map((c) => newRubricItem(c.description ? `${c.label}: ${c.description}` : c.label, c.points)),
        keyConcepts: r.keyConcepts.length ? r.keyConcepts : q.keyConcepts,
      });
      setErrores(r.common_errors);
      toast.success(t("builder.grade.suggestRubricDone", { n: r.sample_size }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={sugerir}
        disabled={busy}
        title={t("builder.grade.suggestRubricTitle")}
        className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 px-2 py-1 text-xs font-medium text-neutral-600 hover:bg-neutral-50 disabled:opacity-60 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
      >
        {busy ? "…" : "✨"} {t("builder.grade.suggestRubric")}
      </button>
      {errores.length > 0 && (
        <p className="mt-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
          {t("builder.grade.commonErrors", { list: errores.join(" · ") })}
        </p>
      )}
    </div>
  );
}

function RankingCorrect({
  order,
  partial,
  onChange,
  onPartial,
}: {
  order: string[];
  partial: boolean;
  onChange: (v: string[]) => void;
  onPartial: (v: boolean) => void;
}) {
  const { t } = useI18n();
  if (order.length < 2) return <Hint>{t("builder.grade.addOptionsMulti")}</Hint>;
  function mover(i: number, d: number) {
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    const v = [...order];
    [v[i], v[j]] = [v[j], v[i]];
    onChange(v);
  }
  return (
    <Field label={t("builder.grade.correctOrder")}>
      <ol className="space-y-1">
        {order.map((c, i) => (
          <li key={c} className="flex items-center gap-2 rounded-md border border-neutral-200 px-2 py-1 text-sm dark:border-neutral-700">
            <span className="w-4 text-xs tabular-nums text-neutral-500 dark:text-neutral-400">{i + 1}</span>
            <span className="flex-1">{c}</span>
            <button type="button" aria-label={t("builder.grade.moveUp")} disabled={i === 0} onClick={() => mover(i, -1)} className="px-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 disabled:opacity-30">↑</button>
            <button type="button" aria-label={t("builder.grade.moveDown")} disabled={i === order.length - 1} onClick={() => mover(i, 1)} className="px-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 disabled:opacity-30">↓</button>
          </li>
        ))}
      </ol>
      <label className="mt-2 flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300">
        <input type="checkbox" checked={partial} onChange={(e) => onPartial(e.target.checked)} />
        {t("builder.grade.partialRanking")}
      </label>
    </Field>
  );
}

function MatrixCorrect({
  rows,
  columns,
  value,
  partial,
  onChange,
  onPartial,
}: {
  rows: string[];
  columns: string[];
  value: Record<string, string>;
  partial: boolean;
  onChange: (v: Record<string, string>) => void;
  onPartial: (v: boolean) => void;
}) {
  const { t } = useI18n();
  if (!rows.length || !columns.length) return <Hint>{t("builder.grade.addRowsColumns")}</Hint>;
  return (
    <Field label={t("builder.grade.correctPerRow")}>
      <div className="space-y-1.5">
        {rows.map((r) => (
          <label key={r} className="flex items-center gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate">{r}</span>
            <select
              value={value[r] ?? ""}
              onChange={(e) => {
                const v = { ...value };
                if (e.target.value) v[r] = e.target.value;
                else delete v[r];
                onChange(v);
              }}
              className="rounded-md border border-neutral-200 bg-white px-1.5 py-1 text-sm dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
            >
              <option value="">—</option>
              {columns.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        ))}
      </div>
      <label className="mt-2 flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300">
        <input type="checkbox" checked={partial} onChange={(e) => onPartial(e.target.checked)} />
        {t("builder.grade.partialMatrix")}
      </label>
    </Field>
  );
}
