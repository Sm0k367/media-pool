"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  clearUserKeys,
  hasUserPixioKey,
  loadUserKeys,
  maskKey,
  saveUserKeys,
  type UserKeys,
} from "@/lib/user-keys";
import { useHabitat } from "@/lib/store";
import { Badge, Button, Card, Input } from "@/components/ui";
import { HelpDot, HelpTip } from "@/components/HelpTip";

type SetupReport = {
  ready?: boolean;
  projectRef?: string | null;
  sqlEditor?: string | null;
  authProviders?: string | null;
  nextSteps?: string[];
  checks?: Record<string, { ok: boolean; detail: string; action?: string }>;
};

export default function SettingsPage() {
  const { refreshPixio, pixioConfigured, cloudStatus, syncCloud } = useHabitat();
  const [keys, setKeys] = useState<UserKeys | null>(null);
  const [draftKey, setDraftKey] = useState("");
  const [draftBase, setDraftBase] = useState("");
  const [prefer, setPrefer] = useState(true);
  const [showKey, setShowKey] = useState(false);
  const [status, setStatus] = useState("");
  const [testing, setTesting] = useState(false);
  const [setup, setSetup] = useState<SetupReport | null>(null);

  useEffect(() => {
    const k = loadUserKeys();
    setKeys(k);
    setDraftBase(k.pixioBaseUrl);
    setPrefer(k.preferUserKey);
    // never prefill full key in the input for security — show mask only
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const r = await fetch("/api/studio/setup");
        setSetup(await r.json());
      } catch {
        setSetup(null);
      }
    })();
  }, [cloudStatus]);

  function save() {
    const next = saveUserKeys({
      pixioApiKey: draftKey.trim() || keys?.pixioApiKey || "",
      pixioBaseUrl: draftBase.trim(),
      preferUserKey: prefer,
    });
    setKeys(next);
    setDraftKey("");
    setStatus("Saved in this browser only. Not sent to our servers for storage.");
    void refreshPixio();
  }

  function clear() {
    clearUserKeys();
    setKeys(loadUserKeys());
    setDraftKey("");
    setDraftBase("");
    setPrefer(true);
    setStatus("Your browser key was cleared.");
    void refreshPixio();
  }

  async function testKey() {
    setTesting(true);
    setStatus("Testing key…");
    // Save draft first if present
    if (draftKey.trim()) {
      saveUserKeys({
        pixioApiKey: draftKey.trim(),
        pixioBaseUrl: draftBase.trim(),
        preferUserKey: prefer,
      });
      setDraftKey("");
    }
    try {
      const { apiFetch } = await import("@/lib/user-keys");
      const res = await apiFetch("/api/pixio/models");
      const data = await res.json();
      if (data.configured && data.models?.length) {
        setStatus(
          `Connected · ${data.models.length} models available (Maker Mode).`,
        );
        void refreshPixio();
      } else if (data.error) {
        setStatus(`Failed: ${data.error}`);
      } else {
        setStatus(
          "Key not accepted or no models. Check the key and base URL.",
        );
      }
    } catch {
      setStatus("Network error testing key.");
    }
    setKeys(loadUserKeys());
    setTesting(false);
  }

  const hasKey = hasUserPixioKey() || !!(keys?.pixioApiKey);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <section className="rounded-2xl border border-orange-500/25 bg-gradient-to-br from-orange-950/40 via-[#0a0610] to-purple-950/30 p-5 sm:p-7">
        <div className="flex flex-wrap gap-2">
          <Badge tone="warn">Settings</Badge>
          <Badge tone={hasKey || pixioConfigured ? "good" : "default"}>
            {hasKey ? "Your key active" : pixioConfigured ? "Host key" : "Local only"}
          </Badge>
          <Badge
            tone={
              cloudStatus === "cloud"
                ? "good"
                : cloudStatus === "error"
                  ? "warn"
                  : "default"
            }
          >
            Cloud: {cloudStatus}
          </Badge>
        </div>
        <h1 className="mt-3 text-2xl font-black text-white sm:text-4xl">
          Your <span className="brand-gradient-text">API key</span>
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          Bring your own Pixio key to generate real video, music, and HD voice
          on <strong className="text-zinc-200">any deploy</strong> (Vercel,
          Railway, local…). The key stays in{" "}
          <strong className="text-zinc-200">your browser</strong> and is only
          sent over HTTPS to this app’s API routes — we never write it to our
          database.
        </p>
      </section>

      <Card className="space-y-3 border-orange-500/20">
        <h2 className="text-lg font-bold text-white">Cloud library (Supabase)</h2>
        <p className="text-xs leading-relaxed text-zinc-500">
          Media + Brand Kit sync to Supabase. Private per browser (anonymous
          auth or service-role device). Local storage remains offline cache.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            tone={
              setup?.ready || cloudStatus === "cloud" ? "good" : "default"
            }
          >
            {setup?.ready
              ? "Cloud ready"
              : cloudStatus === "cloud"
                ? "Synced"
                : cloudStatus === "syncing"
                  ? "Syncing…"
                  : cloudStatus === "error"
                    ? "Needs setup"
                    : cloudStatus === "local"
                      ? "Local only"
                      : "Checking…"}
          </Badge>
          <Button
            type="button"
            variant="secondary"
            className="!min-h-[40px]"
            onClick={() => void syncCloud()}
          >
            Sync now
          </Button>
          {setup?.sqlEditor && (
            <a
              href={setup.sqlEditor}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-semibold text-orange-300 underline"
            >
              Open SQL Editor
            </a>
          )}
          {setup?.authProviders && (
            <a
              href={setup.authProviders}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-semibold text-orange-300 underline"
            >
              Auth providers
            </a>
          )}
        </div>
        {setup?.checks && (
          <ul className="space-y-1 text-xs text-zinc-400">
            {Object.entries(setup.checks).map(([k, v]) => (
              <li key={k} className="flex gap-2">
                <span className={v.ok ? "text-emerald-400" : "text-amber-300"}>
                  {v.ok ? "✓" : "○"}
                </span>
                <span>
                  <span className="text-zinc-500">{k}:</span> {v.detail}
                  {v.action ? (
                    <span className="block text-amber-200/90">{v.action}</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
        {setup?.nextSteps && setup.nextSteps.length > 0 && !setup.ready && (
          <ol className="list-decimal space-y-1 pl-4 text-xs text-zinc-300">
            {setup.nextSteps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        )}
      </Card>

      <Card className="space-y-4 border-orange-500/20">
        <h2 className="text-lg font-bold text-white">Pixio (Maker Mode)</h2>
        <p className="text-xs text-zinc-500">
          Get a key from{" "}
          <a
            href="https://pixio.myapps.ai"
            target="_blank"
            rel="noreferrer"
            className="text-orange-300 underline"
          >
            pixio.myapps.ai
          </a>
          . Host env key (if set) works as fallback when you leave this empty.
        </p>

        <label className="block space-y-1.5">
          <span className="flex items-center text-xs font-bold uppercase tracking-wider text-zinc-500">
            API key
            <HelpDot text="Stored only in this browser (obfuscated). Cleared if you clear site data." />
          </span>
          <Input
            type={showKey ? "text" : "password"}
            autoComplete="off"
            spellCheck={false}
            value={draftKey}
            onChange={(e) => setDraftKey(e.target.value)}
            placeholder={
              hasKey
                ? `Saved: ${maskKey(keys?.pixioApiKey || "••••")}`
                : "Paste your Pixio API key"
            }
            className="!min-h-[48px] !font-mono !text-sm"
          />
          <button
            type="button"
            className="text-xs text-zinc-500 underline"
            onClick={() => setShowKey((v) => !v)}
          >
            {showKey ? "Hide while typing" : "Show while typing"}
          </button>
        </label>

        <label className="block space-y-1.5">
          <span className="flex items-center text-xs font-bold uppercase tracking-wider text-zinc-500">
            Base URL (optional)
            <HelpDot text="Leave blank for default Pixio beta API." />
          </span>
          <Input
            value={draftBase}
            onChange={(e) => setDraftBase(e.target.value)}
            placeholder="https://beta.pixio.myapps.ai"
            className="!min-h-[44px] !font-mono !text-sm"
          />
        </label>

        <label className="flex cursor-pointer items-center gap-3 text-sm text-zinc-300">
          <input
            type="checkbox"
            checked={prefer}
            onChange={(e) => setPrefer(e.target.checked)}
            className="h-4 w-4 accent-orange-500"
          />
          Prefer my key over the host’s key for this browser
        </label>

        {status && (
          <p className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-orange-100">
            {status}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button onClick={save} className="!min-h-[48px]">
            Save key
          </Button>
          <HelpTip text="Calls Pixio models list with your key — does not log the key.">
            <Button
              variant="secondary"
              onClick={() => void testKey()}
              disabled={testing}
              className="!min-h-[48px]"
            >
              {testing ? "Testing…" : "Test connection"}
            </Button>
          </HelpTip>
          <Button variant="ghost" onClick={clear} className="!min-h-[48px]">
            Clear my key
          </Button>
        </div>
      </Card>

      <Card className="space-y-2 border-white/10 text-sm text-zinc-400">
        <h2 className="text-base font-bold text-white">Security</h2>
        <ul className="list-inside list-disc space-y-1.5">
          <li>Keys are not stored on our servers or in git.</li>
          <li>Requests use HTTPS; the key is only used to call Pixio on your behalf.</li>
          <li>Clear site data or “Clear my key” removes it from this device.</li>
          <li>
            Shared / public computers: do not save a key, or clear it when done.
          </li>
          <li>
            See{" "}
            <Link href="/privacy" className="text-orange-300 underline">
              Privacy Policy
            </Link>{" "}
            and{" "}
            <Link href="/terms" className="text-orange-300 underline">
              Terms
            </Link>
            .
          </li>
        </ul>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button href="/media">← Back to Make</Button>
        <Button href="/admin" variant="ghost">
          Admin
        </Button>
      </div>
    </div>
  );
}
