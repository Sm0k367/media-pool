"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useHabitat } from "@/lib/store";
import { shelfCounts } from "@/lib/organize";
import { Suspense } from "react";
import { HelpTip } from "@/components/HelpTip";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-dvh place-items-center bg-[#07050a] text-zinc-500">
          Loading…
        </div>
      }
    >
      <AppShellBody>{children}</AppShellBody>
    </Suspense>
  );
}

function AppShellBody({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const { state, ready, pixioConfigured } = useHabitat();
  const counts = shelfCounts(state.media);
  const shelf = search.get("shelf");
  const bareLegal =
    pathname.startsWith("/privacy") ||
    pathname.startsWith("/terms") ||
    pathname.startsWith("/aup");

  // Full white pages for Privacy / Terms / AUP (no dark studio chrome)
  if (bareLegal) {
    return (
      <div className="min-h-dvh bg-zinc-100 text-zinc-900">
        <main className="mx-auto w-full max-w-3xl px-3 py-6 sm:px-5 sm:py-10">
          {ready ? children : (
            <div className="py-16 text-center text-sm text-zinc-500">Loading…</div>
          )}
        </main>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="grid min-h-dvh place-items-center bg-[#07050a] text-zinc-500">
        Loading Studio…
      </div>
    );
  }

  const mainNav = [
    {
      href: "/media",
      label: "① Make",
      short: "Make",
      match: pathname === "/media",
      tip: "MAKE new pictures, videos, and music. Type what you want, press Generate.",
    },
    {
      href: "/brand",
      label: "Brand Kit",
      short: "Brand",
      match: pathname === "/brand",
      tip: "Your identity lock — name, character, colors, tone. Applied to every make when locked.",
    },
    {
      href: "/library",
      label: "② Library",
      short: "Library",
      match: pathname === "/library" && !shelf,
      tip: "See EVERYTHING you made, saved forever. Click anything to play it.",
    },
    {
      href: "/settings",
      label: "API Keys",
      short: "Keys",
      match: pathname === "/settings",
      tip: "Add your own Pixio API key (stays in this browser). Generate on any host.",
    },
    {
      href: "/admin",
      label: "Admin",
      short: "Admin",
      match: pathname === "/admin" || pathname.startsWith("/admin/"),
      tip: "Deploy-anywhere control panel — health, env, platform status.",
    },
    {
      href: "/library?shelf=videos",
      label: "Videos",
      short: "Videos",
      match: shelf === "videos",
      count: counts.videos,
      tip: "Only your videos (MP4). Click one to watch.",
    },
    {
      href: "/library?shelf=images",
      label: "Pictures",
      short: "Pics",
      match: shelf === "images",
      count: counts.images,
      tip: "Only your pictures. Click one to view big.",
    },
    {
      href: "/library?shelf=audio",
      label: "Sounds",
      short: "Audio",
      match: shelf === "audio",
      count: counts.audio,
      tip: "Only your music and sound files. Click to listen.",
    },
    {
      href: "/library?shelf=stitches",
      label: "Stitched",
      short: "Stitch",
      match: shelf === "stitches",
      count: counts.stitches,
      tip: "Videos you glued together. Sound is kept!",
    },
    {
      href: "/library?shelf=stars",
      label: "★ Favorites",
      short: "★",
      match: shelf === "stars",
      count: counts.stars,
      tip: "Your favorite pieces. Star things you love.",
    },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-[#07050a] text-[#f5f0e8]">
      <header className="sticky top-0 z-50 border-b border-orange-500/15 bg-[#07050a]/95 pt-[var(--safe-top)] backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-[1800px] flex-col gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex items-center justify-between gap-2 sm:gap-4">
            <HelpTip text="Epic OS Media Studio — make art, videos, and music with AI. Home of Epic Tech AI.">
              <Link
                href={state.onboarded ? "/media" : "/"}
                className="flex min-h-[var(--touch)] items-center gap-2 sm:gap-3"
              >
                <span className="brand-glow grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#ffc14a] via-[#ff6b2c] to-[#9b7bb8] text-sm font-black text-black sm:h-10 sm:w-10">
                  E
                </span>
                <div className="min-w-0 leading-tight">
                  <div className="truncate text-sm font-bold tracking-wide">
                    Epic OS{" "}
                    <span className="hidden text-[10px] font-semibold text-[#ff6b2c]/90 sm:inline">
                      Media Studio
                    </span>
                  </div>
                  <div className="hidden text-[10px] font-medium text-zinc-500 sm:block">
                    Make → Save → Play → Stitch
                  </div>
                </div>
              </Link>
            </HelpTip>

            {state.onboarded && (
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <HelpTip
                  text={
                    pixioConfigured
                      ? "Connected to Pixio AI — videos and music work. Everything you make is saved."
                      : "Pixio is offline. Pictures still work. Videos need Pixio connected."
                  }
                >
                  <span
                    className={`cursor-help rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wide sm:px-2.5 ${
                      pixioConfigured
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-amber-500/15 text-amber-200"
                    }`}
                  >
                    <span className="sm:hidden">
                      {pixioConfigured ? "●" : "!"}
                    </span>
                    <span className="hidden sm:inline">
                      {pixioConfigured
                        ? `Ready · ${state.media.length} saved`
                        : "Pictures only"}
                    </span>
                  </span>
                </HelpTip>
                <HelpTip text="Epic Tech AI on X — follow the creative chaos @Sm0ken42O">
                  <a
                    href="https://x.com/Sm0ken42O"
                    target="_blank"
                    rel="noreferrer"
                    className="hidden min-h-[var(--touch)] items-center rounded-full border border-white/10 px-2.5 py-1 text-[10px] font-semibold text-zinc-500 hover:border-orange-400/40 hover:text-orange-200 md:inline-flex"
                  >
                    @Sm0ken42O
                  </a>
                </HelpTip>
              </div>
            )}
          </div>

          {state.onboarded && (
            <nav
              className="scroll-x -mx-1 flex flex-nowrap items-center gap-1 px-1 pb-0.5"
              aria-label="Main"
            >
              {mainNav.map((item) => (
                <HelpTip key={item.href} text={item.tip} side="bottom">
                  <Link
                    href={item.href}
                    className={`inline-flex min-h-[40px] shrink-0 items-center rounded-full px-3 py-2 text-xs font-bold transition sm:min-h-[var(--touch)] sm:px-3.5 ${
                      item.match
                        ? "bg-gradient-to-r from-[#ffc14a] to-[#ff6b2c] text-black"
                        : "text-zinc-400 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <span className="sm:hidden">{item.short}</span>
                    <span className="hidden sm:inline">{item.label}</span>
                    {typeof item.count === "number" && item.count > 0 && (
                      <span className="ml-1 opacity-70">{item.count}</span>
                    )}
                  </Link>
                </HelpTip>
              ))}
            </nav>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1800px] flex-1 px-3 py-4 pb-[max(1.5rem,var(--safe-bottom))] sm:px-5 sm:py-6">
        {children}
      </main>

      {/* Mobile bottom dock — primary actions always one thumb away */}
      {state.onboarded && (
        <nav
          className="fixed inset-x-0 bottom-0 z-40 border-t border-orange-500/20 bg-[#07050a]/95 pb-[var(--safe-bottom)] backdrop-blur-xl md:hidden"
          aria-label="Quick"
        >
          <div className="mx-auto grid max-w-lg grid-cols-4 gap-1 px-2 py-1.5">
            {(
              [
                ["/media", "Make", pathname === "/media"],
                ["/brand", "Brand", pathname === "/brand"],
                [
                  "/library",
                  "Library",
                  pathname.startsWith("/library") && !shelf,
                ],
                [
                  "/library?shelf=stars",
                  "★ Favs",
                  shelf === "stars",
                ],
              ] as const
            ).map(([href, label, active]) => (
              <Link
                key={href}
                href={href}
                className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl text-[11px] font-bold ${
                  active
                    ? "bg-orange-500/20 text-orange-100"
                    : "text-zinc-400 active:bg-white/10"
                }`}
              >
                {label}
              </Link>
            ))}
          </div>
        </nav>
      )}

      {/* Spacer so fixed mobile dock doesn’t cover content */}
      {state.onboarded && <div className="h-16 md:hidden" aria-hidden />}

      <footer className="mt-auto border-t border-white/5 px-3 py-4 text-center text-[11px] text-zinc-600 sm:px-5">
        <nav className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <Link href="/privacy" className="hover:text-zinc-300">
            Privacy
          </Link>
          <Link href="/terms" className="hover:text-zinc-300">
            Terms
          </Link>
          <Link href="/aup" className="hover:text-zinc-300">
            Acceptable Use
          </Link>
          <Link href="/settings" className="hover:text-orange-300">
            Your API key
          </Link>
          <Link href="/admin" className="hover:text-zinc-300">
            Admin
          </Link>
        </nav>
        <p className="mt-2 text-[10px] text-zinc-700">
          Epic OS Media Pool · keys stay in your browser ·{" "}
          <a
            href="https://github.com/Sm0k367/media-pool"
            className="hover:text-zinc-400"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
        </p>
      </footer>
    </div>
  );
}
