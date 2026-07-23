"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Badge, Button, Card, Input } from "@/components/ui";

type Session = {
  authenticated: boolean;
  adminConfigured: boolean;
  deploy?: Record<string, unknown>;
};

type Stats = {
  deploy?: Record<string, unknown>;
  features?: Record<string, boolean>;
  envHints?: Record<string, string>;
  routes?: Record<string, string>;
};

export default function AdminPage() {
  const [password, setPassword] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [health, setHealth] = useState<Record<string, unknown> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [s, h] = await Promise.all([
        fetch("/api/admin/session").then((r) => r.json()),
        fetch("/api/health").then((r) => r.json()),
      ]);
      setSession(s);
      setHealth(h);
      if (s.authenticated) {
        const st = await fetch("/api/admin/stats").then((r) => r.json());
        if (st.ok) setStats(st);
      } else {
        setStats(null);
      }
    } catch {
      setError("Could not reach admin API");
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || "Login failed");
      } else {
        setPassword("");
        await refresh();
      }
    } catch {
      setError("Network error");
    }
    setBusy(false);
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setStats(null);
    await refresh();
  }

  const authed = !!session?.authenticated;
  const deploy = (stats?.deploy || session?.deploy || health || {}) as Record<
    string,
    unknown
  >;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <section className="rounded-2xl border border-orange-500/25 bg-gradient-to-br from-orange-950/50 via-[#0a0610] to-purple-950/40 p-5 sm:p-7">
        <div className="flex flex-wrap gap-2">
          <Badge tone="warn">Admin</Badge>
          <Badge tone={authed ? "good" : "default"}>
            {authed ? "Signed in" : "Locked"}
          </Badge>
          {deploy.platform != null && (
            <Badge>{String(deploy.platform)}</Badge>
          )}
        </div>
        <h1 className="mt-3 text-2xl font-black text-white sm:text-4xl">
          Owner <span className="brand-gradient-text">control</span>
        </h1>
        <p className="mt-2 max-w-xl text-sm text-zinc-400">
          <strong className="text-orange-200">You only.</strong> This panel is
          not linked in the public studio nav. Studio users cannot sign in
          here. Password is your{" "}
          <code className="text-orange-200">ADMIN_PASSWORD</code> env var.
        </p>
      </section>

      {!authed && (
        <Card className="space-y-4 border-orange-500/20">
          <h2 className="text-lg font-bold text-white">Owner sign-in</h2>
          <p className="text-xs text-zinc-500">
            Browser login for the site operator. Wrong passwords are
            rate-limited. Regular visitors have no access.
          </p>
          {!session?.adminConfigured && (
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">
              Production needs <strong>ADMIN_PASSWORD</strong> in env. Local
              dev accepts <code>admin</code> or <code>epic</code> if unset.
            </p>
          )}
          <form onSubmit={login} className="space-y-3">
            <Input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Owner password"
              className="!min-h-[48px]"
            />
            {error && (
              <p className="text-sm font-semibold text-red-300">{error}</p>
            )}
            <Button
              type="submit"
              disabled={busy || !password.trim()}
              className="w-full !min-h-[48px]"
            >
              {busy ? "Checking…" : "Sign in as owner"}
            </Button>
          </form>
        </Card>
      )}

      {authed && (
        <>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => void refresh()}>
              Refresh
            </Button>
            <Button variant="ghost" onClick={() => void logout()}>
              Sign out
            </Button>
            <Button href="/media" variant="ghost">
              ← Studio
            </Button>
          </div>

          <Card className="space-y-3 border-orange-500/20">
            <h2 className="text-lg font-bold text-white">Deploy snapshot</h2>
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              {(
                [
                  ["Platform", deploy.platform],
                  ["Node env", deploy.nodeEnv],
                  ["Local only", deploy.localOnly ? "yes" : "no"],
                  ["Pixio", deploy.pixioConfigured ? "connected" : "off"],
                  [
                    "Supabase",
                    deploy.supabaseConfigured ? "configured" : "off",
                  ],
                  [
                    "Admin env",
                    deploy.adminConfigured ? "set (owner)" : "dev fallback",
                  ],
                  ["Uptime", `${deploy.uptimeSec ?? "—"}s`],
                  ["Region", deploy.region || "—"],
                  [
                    "Commit",
                    deploy.commit ? String(deploy.commit).slice(0, 10) : "—",
                  ],
                ] as [string, string | number | boolean | null | undefined][]
              ).map(([k, v]) => (
                <div
                  key={k}
                  className="rounded-xl border border-white/10 bg-black/30 px-3 py-2"
                >
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    {k}
                  </dt>
                  <dd className="mt-0.5 font-semibold text-zinc-100">
                    {String(v ?? "—")}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>

          {stats?.features && (
            <Card className="space-y-3">
              <h2 className="text-lg font-bold text-white">Features</h2>
              <div className="flex flex-wrap gap-2">
                {Object.entries(stats.features).map(([k, on]) => (
                  <Badge key={k} tone={on ? "good" : "default"}>
                    {k}: {on ? "on" : "off"}
                  </Badge>
                ))}
              </div>
            </Card>
          )}

          {stats?.envHints && (
            <Card className="space-y-3">
              <h2 className="text-lg font-bold text-white">Env (redacted)</h2>
              <ul className="space-y-1 text-sm text-zinc-400">
                {Object.entries(stats.envHints).map(([k, v]) => (
                  <li key={k} className="flex justify-between gap-3 border-b border-white/5 py-1.5">
                    <span className="font-mono text-xs text-zinc-500">{k}</span>
                    <span className="font-semibold text-zinc-200">{v}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card className="space-y-3">
            <h2 className="text-lg font-bold text-white">Quick links</h2>
            <div className="flex flex-wrap gap-2">
              <Button href="/media">Make</Button>
              <Button href="/brand" variant="secondary">
                Brand Kit
              </Button>
              <Button href="/library" variant="secondary">
                Library
              </Button>
              <a
                href="/api/health"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[44px] items-center rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold"
              >
                /api/health
              </a>
            </div>
          </Card>

          <Card className="border-dashed border-white/10 text-sm text-zinc-500">
            <p className="font-semibold text-zinc-300">Host env checklist</p>
            <ul className="mt-2 list-inside list-disc space-y-1">
              <li>
                <code>ADMIN_PASSWORD</code> — admin login (required in prod)
              </li>
              <li>
                <code>ADMIN_SECRET</code> — optional cookie signing secret
              </li>
              <li>
                <code>PIXIO_API_KEY</code> — optional Maker Mode
              </li>
              <li>
                <code>EPIC_LOCAL_ONLY=1</code> — force local SOTA path
              </li>
            </ul>
          </Card>
        </>
      )}

      <p className="text-center text-xs text-zinc-600">
        <Link href="/" className="text-orange-300 hover:underline">
          Home
        </Link>
        {" · "}
        media-pool admin works on every host that runs Next.js
      </p>
    </div>
  );
}
