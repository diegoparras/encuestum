"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2, LogIn } from "lucide-react";
import { login } from "@/utils/auth";
import { getApiUrl } from "@/utils/api";
import { safeNext } from "@/utils/nextUrl";
import { useI18n } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

function LoginForm() {
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  // A dónde volver después de entrar (p. ej. /accept-invite?token=…).
  const next = safeNext(searchParams.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // null = todavía no sabemos el modo de auth; true = SSO (Lockatus); false = local.
  const [sso, setSso] = useState<boolean | null>(null);
  const [ssoError, setSsoError] = useState(false);
  // SSO de la organización del email (OIDC propio de cada organización).
  const [orgSso, setOrgSso] = useState<{ start_url: string; enforce: boolean; organization: string | null } | null>(null);

  async function buscarSso(valor: string) {
    const v = valor.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
      setOrgSso(null);
      return;
    }
    try {
      const r = await fetch(getApiUrl(`/api/v1/auth/org-sso/lookup?email=${encodeURIComponent(v)}`), { cache: "no-store" });
      const d = await r.json();
      setOrgSso(d?.sso ? d : null);
    } catch {
      setOrgSso(null);
    }
  }

  useEffect(() => {
    fetch(getApiUrl("/api/v1/auth/config"), { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setSso(!!d?.sso))
      .catch(() => setSso(false));
    try {
      if (new URLSearchParams(window.location.search).get("sso_error")) setSsoError(true);
    } catch {
      /* ignore */
    }
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email.trim(), password);
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("auth.errors.loginFailed"));
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardContent className="py-6">
        <h1 className="text-xl font-semibold text-neutral-900 dark:text-neutral-100">{t("auth.login.title")}</h1>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          {t("auth.login.subtitle")}
        </p>

        {(ssoError || (sso && error)) && (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
            {t("auth.sso.error")}
          </p>
        )}

        {sso === null ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-neutral-400" />
          </div>
        ) : sso ? (
          // ── Modo federado (Lockatus SSO) ──
          <div className="mt-6">
            <a
              href={`${getApiUrl("/api/v1/auth/sso/login")}?next=${encodeURIComponent(next)}`}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90"
            >
              <LogIn className="h-4 w-4" />
              {t("auth.sso.button")}
            </a>
            <p className="mt-3 text-center text-xs text-neutral-400 dark:text-neutral-500">
              {t("auth.sso.hint")}
            </p>
          </div>
        ) : (
          // ── Modo local (cuentas propias) ──
          <>
            <form onSubmit={onSubmit} className="mt-6 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">{t("auth.email.label")}</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={(e) => buscarSso(e.target.value)}
                  placeholder={t("auth.email.placeholder")}
                />
              </div>

              {orgSso && (
                <a
                  href={`${getApiUrl(orgSso.start_url)}&next=${encodeURIComponent(next)}`}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90"
                >
                  <LogIn className="h-4 w-4" />
                  {orgSso.organization
                    ? t("auth.orgSso.buttonOrg", { org: orgSso.organization })
                    : t("auth.orgSso.button")}
                </a>
              )}

              {!orgSso?.enforce && (
              <>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">{t("auth.password.label")}</Label>
                  <Link href="/forgot" className="text-xs font-medium text-[#5d7109] dark:text-primary hover:underline">
                    {t("auth.login.forgotLink")}
                  </Link>
                </div>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>

              {error && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
                  {error}
                </p>
              )}

              <Button type="submit" className="w-full" disabled={loading} variant={orgSso ? "outline" : "primary"}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {loading ? t("auth.login.submitting") : t("auth.login.submit")}
              </Button>
              </>
              )}
            </form>

            <p className="mt-6 text-center text-sm text-neutral-500 dark:text-neutral-400">
              {t("auth.login.noAccount")}{" "}
              <Link
                href={`/register?next=${encodeURIComponent(next)}`}
                className="font-medium text-[#5d7109] dark:text-primary hover:underline"
              >
                {t("auth.actions.createAccount")}
              </Link>
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  // useSearchParams necesita un límite de Suspense en el App Router.
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-neutral-400 dark:text-neutral-500">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
