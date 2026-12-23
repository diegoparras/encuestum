"use client";

import React, { useRef, useState } from "react";
import { Check, Copy, Download, ExternalLink, KeyRound, Mail, MessageCircle, PartyPopper, Send, Share2, Smartphone, Users, X } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { toast } from "sonner";
import { useDialogA11y } from "@/lib/useDialogA11y";
import { useI18n } from "@/lib/i18n";
import { useMe } from "./MeContext";
import { readableForeground } from "./builder/model";

/** Dirección para compartir: con el dominio de la organización, si tiene. */
export function usePublicUrl(slug: string) {
  const me = useMe();
  const org = me.orgs.find((o) => o.id === me.active_org_id) ?? me.orgs[0];
  const origen = typeof window !== "undefined" ? window.location.origin : "";
  return org?.subdomain && me.base_domain
    ? `https://${org.subdomain}.${me.base_domain}/s/${slug}`
    : `${origen}/s/${slug}`;
}

/** Todo lo que hace falta para que la encuesta llegue a la gente, en un lugar.
 *  Se abre sola al publicar y después desde «Compartir». */
export function ShareDialog({
  slug,
  title,
  accent,
  accessMode,
  accessPin,
  justPublished = false,
  onClose,
}: {
  slug: string;
  title: string;
  accent: string;
  accessMode?: string | null;
  accessPin?: string | null;
  justPublished?: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const panel = useDialogA11y(onClose);
  const url = usePublicUrl(slug);
  const lienzo = useRef<HTMLDivElement>(null);
  const [copiado, setCopiado] = useState<"link" | "embed" | null>(null);
  const embed = `<iframe src="${url}" width="100%" height="700" frameborder="0" style="border:0"></iframe>`;

  async function copiar(que: "link" | "embed") {
    try {
      await navigator.clipboard.writeText(que === "link" ? url : embed);
      setCopiado(que);
      setTimeout(() => setCopiado(null), 1800);
    } catch {
      toast.error(t("share.copyError"));
    }
  }

  function bajarQr() {
    const c = lienzo.current?.querySelector("canvas");
    if (!c) return;
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `qr-${slug}.png`;
    a.click();
  }

  const enc = encodeURIComponent;
  const texto = title ? `${title}: ${url}` : url;
  const medios = [
    { key: "whatsapp", href: `https://wa.me/?text=${enc(texto)}`, Icon: MessageCircle },
    { key: "telegram", href: `https://t.me/share/url?url=${enc(url)}&text=${enc(title)}`, Icon: Send },
    { key: "sms", href: `sms:?&body=${enc(texto)}`, Icon: Smartphone },
    { key: "email", href: `mailto:?subject=${enc(title)}&body=${enc(texto)}`, Icon: Mail },
  ];
  const chip =
    "inline-flex items-center gap-1.5 rounded-full border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800";

  return (
    <div
      className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-title"
      onClick={onClose}
    >
      <div
        ref={panel}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl outline-none dark:bg-neutral-900 sm:p-6"
      >
        <div className="flex items-start gap-3">
          {justPublished && (
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ backgroundColor: `${accent}26` }}>
              <PartyPopper className="h-5 w-5 text-neutral-800 dark:text-neutral-100" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h2 id="share-title" className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
              {justPublished ? t("share.published") : t("share.title")}
            </h2>
            <p className="mt-0.5 text-sm text-neutral-500 dark:text-neutral-400">{t("share.hint")}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t("builder.inv.close")} className="rounded-md p-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <input
            readOnly
            value={url}
            aria-label={t("share.link")}
            onFocus={(e) => e.currentTarget.select()}
            className="min-w-0 flex-1 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2.5 font-mono text-sm text-neutral-800 outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-200"
          />
          <button
            type="button"
            autoFocus
            onClick={() => copiar("link")}
            className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
            style={{ backgroundColor: accent, color: readableForeground(accent) }}
          >
            {copiado === "link" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copiado === "link" ? t("surveys.copied") : t("share.copyLink")}
          </button>
        </div>
        <span role="status" className="sr-only">{copiado ? t("surveys.copied") : ""}</span>

        {(accessMode === "list" || accessMode === "pin") && (
          <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            {accessMode === "list" ? <Users className="mt-0.5 h-4 w-4 shrink-0" /> : <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />}
            {accessMode === "list" ? t("share.accessList") : t("share.accessPin", { pin: accessPin || "—" })}
          </p>
        )}

        <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row sm:items-start">
          <div className="shrink-0 text-center">
            <div ref={lienzo} className="rounded-xl border border-neutral-200 bg-white p-2 dark:border-neutral-700">
              {/* Se dibuja grande y se achica: así el archivo sirve para imprimir. */}
              <QRCodeCanvas value={url} size={640} level="M" includeMargin style={{ width: 136, height: 136 }} aria-label={t("surveys.qrTitle")} role="img" />
            </div>
            <button type="button" onClick={bajarQr} className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-neutral-100">
              <Download className="h-3.5 w-3.5" /> {t("share.qrDownload")}
            </button>
          </div>
          <div className="min-w-0 flex-1 space-y-4">
            <div>
              <p className="mb-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">{t("surveys.shareVia")}</p>
              <div className="flex flex-wrap gap-2">
                {medios.map(({ key, href, Icon }) => (
                  <a key={key} href={href} target={key === "sms" || key === "email" ? undefined : "_blank"} rel="noreferrer" className={chip}>
                    <Icon className="h-3.5 w-3.5" /> {t(`surveys.share.${key}`)}
                  </a>
                ))}
                {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
                  <button type="button" className={chip} onClick={() => navigator.share({ title, text: title, url }).catch(() => {})}>
                    <Share2 className="h-3.5 w-3.5" /> {t("surveys.share.more")}
                  </button>
                )}
              </div>
            </div>
            <a href={`/s/${slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-700 underline-offset-2 hover:underline dark:text-neutral-200">
              {t("share.preview")} <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        <details className="mt-5 border-t border-neutral-100 pt-3 dark:border-neutral-800">
          <summary className="cursor-pointer text-sm text-neutral-600 dark:text-neutral-300">{t("surveys.embedHeading")}</summary>
          <div className="mt-2 flex items-start gap-2">
            <code className="min-w-0 flex-1 break-all rounded-md bg-neutral-50 p-2.5 font-mono text-xs text-neutral-700 dark:bg-neutral-950 dark:text-neutral-300">{embed}</code>
            <button type="button" onClick={() => copiar("embed")} aria-label={t("surveys.copy")} title={t("surveys.copy")} className="rounded-md border border-neutral-200 p-2 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:border-neutral-700 dark:hover:text-neutral-100">
              {copiado === "embed" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
        </details>
      </div>
    </div>
  );
}
