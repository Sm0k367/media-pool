"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useHabitat } from "@/lib/store";
import { Button, Card, Field, Input } from "@/components/ui";

export default function LandingPage() {
  const { state, ready, enter, pixioConfigured } = useHabitat();
  const router = useRouter();
  const [name, setName] = useState("");

  useEffect(() => {
    if (ready && state.onboarded) router.replace("/media");
  }, [ready, state.onboarded, router]);

  function go(e: React.FormEvent) {
    e.preventDefault();
    enter(name || "Creator");
    router.push("/media");
  }

  return (
    <div className="relative overflow-hidden py-6 sm:py-10">
      <div className="pointer-events-none absolute -left-32 top-0 h-72 w-72 rounded-full bg-[#ff3d00]/15 blur-[100px] sm:h-96 sm:w-96" />
      <div className="pointer-events-none absolute -right-32 bottom-0 h-72 w-72 rounded-full bg-[#9b7bb8]/15 blur-[100px] sm:h-96 sm:w-96" />

      <div className="relative mx-auto grid max-w-5xl gap-8 lg:grid-cols-2 lg:items-center lg:gap-10">
        <div className="space-y-5 sm:space-y-6">
          <div className="inline-flex rounded-full border border-orange-400/30 bg-orange-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-orange-200">
            Epic Tech AI · Media Studio
          </div>
          <h1 className="text-3xl font-black tracking-tight text-white sm:text-5xl md:text-6xl">
            Make the{" "}
            <span className="brand-gradient-text">chaos</span>
            <span className="mt-2 block text-xl font-semibold text-zinc-400 sm:text-3xl">
              Music · video · AI art · stitch it all
            </span>
          </h1>
          <p className="max-w-md text-base text-zinc-400 sm:text-lg">
            Epic OS Media Studio — generate any subject, keep a permanent
            library, stitch with original audio. Fueled by the same creative
            energy as{" "}
            <a
              href="https://x.com/Sm0ken42O"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-orange-300 hover:underline"
            >
              @Sm0ken42O
            </a>
            .
          </p>
          <ul className="grid grid-cols-1 gap-2 text-sm text-zinc-400 sm:grid-cols-2">
            {[
              "Images · any subject",
              "Video · 15s+ MP4",
              "Audio · MP3 / music",
              "Stitch with audio kept",
              "Organized library",
              "Maker Mode models",
            ].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#ff6b2c]" />
                {t}
              </li>
            ))}
          </ul>
          <p className="text-xs text-zinc-600">
            Pixio:{" "}
            {pixioConfigured === null
              ? "checking…"
              : pixioConfigured
                ? "connected"
                : "offline"}
          </p>
        </div>

        <Card className="border-orange-500/20 bg-white/[0.04]">
          <form onSubmit={go} className="space-y-4">
            <h2 className="text-lg font-bold text-white">Enter the studio</h2>
            <Field label="Your name / brand">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Epic Tech · your name"
                autoFocus
                autoComplete="name"
                enterKeyHint="go"
              />
            </Field>
            <Button type="submit" className="w-full !min-h-[52px] !py-3 text-base">
              Open Media Studio →
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
