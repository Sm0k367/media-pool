"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useHabitat } from "@/lib/store";
import { brandKitFilled } from "@/lib/brand-kit";
import { Badge, Button, Card, Input, TextArea } from "@/components/ui";
import { EasySteps, HelpDot, HelpTip } from "@/components/HelpTip";

export default function BrandKitPage() {
  const { state, ready, updateBrandKit } = useHabitat();
  const router = useRouter();
  const kit = state.brandKit ?? {
    brandName: "",
    tagline: "",
    colors: "",
    tone: "",
    character: "",
    logoNotes: "",
    voiceNotes: "",
    avoid: "",
    referenceNotes: "",
    locked: true,
  };
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (ready && !state.onboarded) router.replace("/");
  }, [ready, state.onboarded, router]);

  function saveFlash() {
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  }

  function setField<K extends keyof typeof kit>(key: K, value: (typeof kit)[K]) {
    updateBrandKit({ [key]: value });
    saveFlash();
  }

  const filled = brandKitFilled(kit);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <section className="relative overflow-hidden rounded-2xl border border-orange-500/25 bg-gradient-to-br from-orange-950/50 via-[#0a0610] to-purple-950/40 p-5 sm:rounded-3xl sm:p-7">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Badge tone="warn">Brand Kit</Badge>
            <Badge tone={kit.locked ? "good" : "default"}>
              {kit.locked ? "Locked on every make" : "Unlocked"}
            </Badge>
            {filled && <Badge>Ready</Badge>}
          </div>
          <h1 className="text-2xl font-black text-white sm:text-4xl">
            Your <span className="brand-gradient-text">identity</span>
          </h1>
          <p className="max-w-xl text-sm text-zinc-400 sm:text-base">
            Fill this once. Every picture, movie, and voice keeps the{" "}
            <strong className="text-zinc-200">same brand and character</strong>.
            That&apos;s how you beat one-shot generators.
          </p>
        </div>
      </section>

      <EasySteps
        steps={[
          {
            n: "1",
            title: "Name + character",
            tip: "Who are you? What person, car, or mascot must always look the same?",
          },
          {
            n: "2",
            title: "Colors + tone",
            tip: "Ember orange, smoke purple… hype, luxury, calm… plain words work.",
          },
          {
            n: "3",
            title: "Keep locked on",
            tip: "When locked, every Make / Remix / Week Pack uses this kit.",
          },
          {
            n: "4",
            title: "Go make",
            tip: "Back to Make or run a Week Pack — identity stays glued.",
          },
        ]}
      />

      <Card className="space-y-5 border-orange-500/20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-black text-white">Brand fields</h2>
          <div className="flex flex-wrap items-center gap-2">
            {saved && (
              <span className="text-xs font-bold text-emerald-300">Saved ✓</span>
            )}
            <HelpTip text="When on, every generation injects your brand lock. Turn off only for experiments.">
              <button
                type="button"
                onClick={() => setField("locked", !kit.locked)}
                className={`min-h-[44px] rounded-full px-4 py-2 text-xs font-black uppercase tracking-wide ${
                  kit.locked
                    ? "bg-gradient-to-r from-[#ffc14a] to-[#ff6b2c] text-black"
                    : "bg-white/10 text-zinc-400"
                }`}
              >
                {kit.locked ? "🔒 Lock ON" : "Lock OFF"}
              </button>
            </HelpTip>
          </div>
        </div>

        <label className="block space-y-1.5">
          <span className="flex items-center text-xs font-bold uppercase tracking-wider text-zinc-500">
            Brand name
            <HelpDot text="Your company or creator name. Example: Epic Tech AI" />
          </span>
          <Input
            value={kit.brandName}
            onChange={(e) => setField("brandName", e.target.value)}
            placeholder="Epic Tech AI"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="flex items-center text-xs font-bold uppercase tracking-wider text-zinc-500">
            Tagline
            <HelpDot text="Short energy line. Example: Creative chaos · production fire" />
          </span>
          <Input
            value={kit.tagline}
            onChange={(e) => setField("tagline", e.target.value)}
            placeholder="Creative chaos · production fire"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="flex items-center text-xs font-bold uppercase tracking-wider text-zinc-500">
            Character / product lock
            <HelpDot text="The thing that must look the same every time — person, jeep, mascot, logo mark." />
          </span>
          <Input
            value={kit.character}
            onChange={(e) => setField("character", e.target.value)}
            placeholder="e.g. electric blue Jeep with Epic Tech logos, Maya the fox mascot…"
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="flex items-center text-xs font-bold uppercase tracking-wider text-zinc-500">
              Colors
              <HelpDot text="Palette in plain words: ember orange, gold, smoke purple, black." />
            </span>
            <Input
              value={kit.colors}
              onChange={(e) => setField("colors", e.target.value)}
              placeholder="ember orange, smoke purple, gold"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="flex items-center text-xs font-bold uppercase tracking-wider text-zinc-500">
              Tone / vibe
              <HelpDot text="How it should feel: hype, luxury, calm, street, cinematic…" />
            </span>
            <Input
              value={kit.tone}
              onChange={(e) => setField("tone", e.target.value)}
              placeholder="hype, premium, cinematic"
            />
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="flex items-center text-xs font-bold uppercase tracking-wider text-zinc-500">
            Logo notes
            <HelpDot text="How the mark looks. Optional but great for brand consistency." />
          </span>
          <Input
            value={kit.logoNotes}
            onChange={(e) => setField("logoNotes", e.target.value)}
            placeholder="Fire + smoke monogram, clean mark, no clutter"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="flex items-center text-xs font-bold uppercase tracking-wider text-zinc-500">
            Voice notes
            <HelpDot text="How VO should sound for Week Pack Sunday and Voice makes." />
          </span>
          <Input
            value={kit.voiceNotes}
            onChange={(e) => setField("voiceNotes", e.target.value)}
            placeholder="Deep imposing trailer voice, confident, not cartoon"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="flex items-center text-xs font-bold uppercase tracking-wider text-zinc-500">
            Never do this
            <HelpDot text="Hard no’s: watermarks, tiny text, wrong colors, kids content, etc." />
          </span>
          <TextArea
            rows={2}
            value={kit.avoid}
            onChange={(e) => setField("avoid", e.target.value)}
            placeholder="No watermarks, no tiny unreadable text, no random faces replacing our character"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="flex items-center text-xs font-bold uppercase tracking-wider text-zinc-500">
            Extra references
            <HelpDot text="Anything else the AI should remember every time." />
          </span>
          <TextArea
            rows={2}
            value={kit.referenceNotes}
            onChange={(e) => setField("referenceNotes", e.target.value)}
            placeholder="Epic Tech AI · @Sm0ken42O energy · media studio control deck vibes"
          />
        </label>

        <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
          <Button href="/media" className="!min-h-[48px]">
            Make with this kit →
          </Button>
          <Button href="/media#week-pack" variant="secondary" className="!min-h-[48px]">
            Run Week Pack
          </Button>
          <Button href="/library" variant="ghost" className="!min-h-[48px]">
            Library
          </Button>
        </div>
      </Card>

      <Card className="border-dashed border-white/10 bg-black/20 text-sm text-zinc-500">
        Tip: star winners ★ on the wall, then hit <strong className="text-zinc-300">Remix</strong> —
        brand lock + winner DNA stack for better next shots.
      </Card>
    </div>
  );
}
