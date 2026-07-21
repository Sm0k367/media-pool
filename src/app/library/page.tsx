"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useHabitat } from "@/lib/store";
import type { MediaItem } from "@/lib/types";
import {
  SHELVES,
  filterByShelf,
  groupByFolder,
  shelfCounts,
  type ShelfId,
} from "@/lib/organize";
import { Badge, Button, Card } from "@/components/ui";
import { EasySteps, HelpDot, HelpTip } from "@/components/HelpTip";

export default function LibraryPage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-[50vh] place-items-center text-zinc-500">
          Loading library…
        </div>
      }
    >
      <LibraryBody />
    </Suspense>
  );
}

function LibraryBody() {
  const {
    state,
    ready,
    toggleWinner,
    refreshPending,
    syncFromPixio,
    setLibraryShelf,
    stitchMedia,
    deleteMedia,
    remixMedia,
    pollAllPending,
  } = useHabitat();
  const router = useRouter();
  const search = useSearchParams();
  const shelfParam = (search.get("shelf") || state.libraryShelf || "all") as ShelfId;

  const [shelf, setShelf] = useState<ShelfId>(
    SHELVES.some((s) => s.id === shelfParam) ? shelfParam : "all",
  );
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [stitching, setStitching] = useState(false);
  const [status, setStatus] = useState("");
  const [groupMode, setGroupMode] = useState<"flat" | "folders">("folders");
  const [selected, setSelected] = useState<string[]>([]);
  const [remixBusy, setRemixBusy] = useState<string | null>(null);
  const [libStatus, setLibStatus] = useState("");

  useEffect(() => {
    if (ready && !state.onboarded) router.replace("/");
  }, [ready, state.onboarded, router]);

  async function onRemix(id: string) {
    setRemixBusy(id);
    setLibStatus("Remixing…");
    const r = await remixMedia(id);
    if (r.error) setLibStatus(r.error);
    else {
      setLibStatus(`Remix ready · ${r.items.length} new`);
      window.setTimeout(() => void pollAllPending(), 3000);
    }
    setRemixBusy(null);
  }

  useEffect(() => {
    setLibraryShelf(shelf);
    const url = shelf === "all" ? "/library" : `/library?shelf=${shelf}`;
    router.replace(url, { scroll: false });
  }, [shelf]); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = useMemo(() => shelfCounts(state.media), [state.media]);

  const items = useMemo(
    () => filterByShelf(state.media, shelf),
    [state.media, shelf],
  );

  const folders = useMemo(() => groupByFolder(items), [items]);

  const openViewer = (id: string) => {
    const idx = items.findIndex((m) => m.id === id);
    if (idx >= 0) setViewerIndex(idx);
  };

  const goNext = useCallback(() => {
    setViewerIndex((i) => {
      if (i === null || !items.length) return i;
      return (i + 1) % items.length;
    });
  }, [items.length]);

  const goPrev = useCallback(() => {
    setViewerIndex((i) => {
      if (i === null || !items.length) return i;
      return (i - 1 + items.length) % items.length;
    });
  }, [items.length]);

  useEffect(() => {
    if (viewerIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "n" || e.key === "N") {
        e.preventDefault();
        goNext();
      }
      if (e.key === "ArrowLeft" || e.key === "p" || e.key === "P") {
        e.preventDefault();
        goPrev();
      }
      if (e.key === "Escape") setViewerIndex(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewerIndex, goNext, goPrev]);

  useEffect(() => {
    if (viewerIndex !== null && viewerIndex >= items.length) {
      setViewerIndex(items.length ? items.length - 1 : null);
    }
  }, [items.length, viewerIndex]);

  const viewer = viewerIndex !== null ? items[viewerIndex] : null;

  async function onSync() {
    setSyncing(true);
    await syncFromPixio();
    setSyncing(false);
  }

  function toggleSelect(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function onStitch(
    mode: "auto" | "merge_videos" | "add_audio" | "merge_then_audio" | "client_reel",
  ) {
    if (!selected.length) {
      setStatus("Select items with the stitch checkbox first.");
      return;
    }
    setStitching(true);
    setStatus("Stitching with original audio…");
    const r = await stitchMedia({ mode, ids: selected });
    if (r.error) setStatus(r.error);
    else {
      setStatus(`Stitch done · ${r.items.length} new`);
      setSelected([]);
      setShelf("stitches");
    }
    setStitching(false);
  }

  function removeItem(id: string) {
    if (!window.confirm("Remove this item from your library?")) return;
    deleteMedia(id);
    setSelected((s) => s.filter((x) => x !== id));
    if (viewer?.id === id) {
      if (items.length <= 1) setViewerIndex(null);
      else goNext();
    }
  }

  return (
    <div className="flex min-h-[50vh] flex-col gap-4 lg:min-h-[70vh] lg:flex-row">
      <aside className="w-full shrink-0 lg:w-56">
        {/* Mobile: horizontal shelf scroller · Desktop: sticky sidebar */}
        <div className="rounded-2xl border border-orange-500/15 bg-white/[0.03] p-2 sm:p-3 lg:sticky lg:top-20 lg:space-y-1">
          <p className="hidden px-2 pb-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500 lg:block">
            Folders
            <HelpDot text="Click a folder to only see those files. Like drawers for your art!" />
          </p>
          <div className="scroll-x flex flex-nowrap gap-1.5 lg:flex-col lg:gap-1">
            {SHELVES.map((s) => (
              <HelpTip
                key={s.id}
                text={`Open the ${s.label} drawer. You have ${counts[s.id]} items here.`}
                side="bottom"
              >
                <button
                  type="button"
                  onClick={() => {
                    setShelf(s.id);
                    setViewerIndex(null);
                  }}
                  className={`inline-flex min-h-[44px] shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm transition lg:w-full ${
                    shelf === s.id
                      ? "bg-gradient-to-r from-[#ffc14a] to-[#ff6b2c] font-bold text-black"
                      : "text-zinc-400 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span className="whitespace-nowrap">{s.label}</span>
                  <span className="text-[11px] tabular-nums opacity-70">
                    {counts[s.id]}
                  </span>
                </button>
              </HelpTip>
            ))}
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#ff6b2c]/80">
              Epic OS · Your stuff
            </p>
            <h1 className="text-3xl font-black text-white">
              {SHELVES.find((s) => s.id === shelf)?.label}
            </h1>
            <p className="text-sm text-zinc-500">
              Click any card to play · use Next → to see more
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <HelpTip text="Go make something new.">
              <Button href="/media">① Make more</Button>
            </HelpTip>
            <HelpTip text="Group files by date folders.">
              <Button
                variant={groupMode === "folders" ? "secondary" : "ghost"}
                onClick={() => setGroupMode("folders")}
              >
                By date
              </Button>
            </HelpTip>
            <HelpTip text="Show everything in one big grid.">
              <Button
                variant={groupMode === "flat" ? "secondary" : "ghost"}
                onClick={() => setGroupMode("flat")}
              >
                All grid
              </Button>
            </HelpTip>
            <HelpTip text="Download finished videos from Pixio so they play here.">
              <Button
                variant="secondary"
                onClick={() => void onSync()}
                disabled={syncing}
              >
                {syncing ? "Getting…" : "Get finished files"}
              </Button>
            </HelpTip>
          </div>
        </div>

        <EasySteps
          steps={[
            {
              n: "1",
              title: "Click a card to play",
              tip: "Videos play, pictures go big, sounds play music.",
            },
            {
              n: "2",
              title: "Press Next →",
              tip: "Jump to the next item without closing. Keys: → or N",
            },
            {
              n: "3",
              title: "Check “Glue me”",
              tip: "Select clips in order, then press Glue!",
            },
            {
              n: "4",
              title: "Star favorites ★",
              tip: "Find them later under ★ Favorites.",
            },
          ]}
        />

        {/* STITCH FROM LIBRARY */}
        <Card className="border-orange-500/20 bg-gradient-to-r from-orange-950/30 to-purple-950/20 !p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center text-sm font-bold text-white">
                Glue from library
                <HelpDot text="Same as Studio stitch. Tick clips, then Glue. Sound is kept!" />
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
                {selected.length} picked · original sound stays with videos
              </p>
              {status && (
                <p className="mt-1 text-xs text-orange-200/90">{status}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <HelpTip text="Check every ready video/picture on this shelf.">
                <Button
                  variant="ghost"
                  onClick={() =>
                    setSelected(
                      items
                        .filter((m) => m.mediaUrl || m.imageUrl)
                        .map((m) => m.id),
                    )
                  }
                >
                  Pick all ready
                </Button>
              </HelpTip>
              <HelpTip text="Uncheck everything.">
                <Button variant="ghost" onClick={() => setSelected([])}>
                  Unpick
                </Button>
              </HelpTip>
              <HelpTip text="Smart glue — joins videos and can add music. Keeps sound.">
                <Button
                  variant="secondary"
                  disabled={stitching || selected.length < 1}
                  onClick={() => void onStitch("auto")}
                >
                  {stitching ? "Gluing…" : "Glue!"}
                </Button>
              </HelpTip>
              <HelpTip text="Join 2+ videos into one long movie with audio.">
                <Button
                  variant="secondary"
                  disabled={stitching || selected.length < 2}
                  onClick={() => void onStitch("merge_videos")}
                >
                  Join videos
                </Button>
              </HelpTip>
              <HelpTip text="Join videos, then put a music track underneath.">
                <Button
                  disabled={stitching || selected.length < 1}
                  onClick={() => void onStitch("merge_then_audio")}
                >
                  Join + music
                </Button>
              </HelpTip>
            </div>
          </div>
        </Card>

        {!items.length && (
          <Card className="py-16 text-center text-zinc-500">
            Empty shelf. Generate in Studio — everything lands here.
          </Card>
        )}

        {groupMode === "folders"
          ? folders.map((g) => (
              <section key={g.folder} className="space-y-3">
                <h2 className="text-sm font-bold text-orange-200/80">
                  📁 {g.folder}{" "}
                  <span className="text-zinc-600">{g.items.length}</span>
                </h2>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {g.items.map((m) => (
                    <LibraryCard
                      key={m.id}
                      item={m}
                      selected={selected.includes(m.id)}
                      selectOrder={selected.indexOf(m.id)}
                      onToggleSelect={() => toggleSelect(m.id)}
                      onOpen={() => openViewer(m.id)}
                      onStar={() => toggleWinner(m.id)}
                      onRemove={() => removeItem(m.id)}
                      onRemix={() => void onRemix(m.id)}
                      remixing={remixBusy === m.id}
                      onPoll={
                        m.status === "pending" && m.generationId
                          ? () => void refreshPending(m.id)
                          : undefined
                      }
                    />
                  ))}
                </div>
              </section>
            ))
          : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((m) => (
                  <LibraryCard
                    key={m.id}
                    item={m}
                    selected={selected.includes(m.id)}
                    selectOrder={selected.indexOf(m.id)}
                    onToggleSelect={() => toggleSelect(m.id)}
                    onOpen={() => openViewer(m.id)}
                    onStar={() => toggleWinner(m.id)}
                    onRemove={() => removeItem(m.id)}
                    onRemix={() => void onRemix(m.id)}
                    remixing={remixBusy === m.id}
                    onPoll={
                      m.status === "pending" && m.generationId
                        ? () => void refreshPending(m.id)
                        : undefined
                    }
                  />
                ))}
              </div>
            )}
        {libStatus && (
          <p className="text-sm font-semibold text-orange-200/90">{libStatus}</p>
        )}

        {viewer && viewerIndex !== null && (
          <LibraryViewer
            item={viewer}
            index={viewerIndex}
            total={items.length}
            onClose={() => setViewerIndex(null)}
            onNext={goNext}
            onPrev={goPrev}
            onStar={() => toggleWinner(viewer.id)}
            onRemove={() => removeItem(viewer.id)}
          />
        )}
      </div>
    </div>
  );
}

function LibraryCard({
  item,
  selected,
  selectOrder,
  onToggleSelect,
  onOpen,
  onStar,
  onRemove,
  onRemix,
  remixing,
  onPoll,
}: {
  item: MediaItem;
  selected: boolean;
  selectOrder: number;
  onToggleSelect: () => void;
  onOpen: () => void;
  onStar: () => void;
  onRemove: () => void;
  onRemix?: () => void;
  remixing?: boolean;
  onPoll?: () => void;
}) {
  return (
    <Card
      className={`!p-0 overflow-hidden transition ${
        selected
          ? "border-orange-400/50 ring-1 ring-orange-400/20"
          : "hover:border-orange-400/30"
      }`}
    >
      <div className="flex items-center justify-between border-b border-white/5 px-2 py-1.5">
        <HelpTip text="Check to glue this into a longer video. Numbers show order.">
          <label className="flex cursor-pointer items-center gap-2 text-[10px] font-bold text-zinc-500">
            <input
              type="checkbox"
              checked={selected}
              onChange={onToggleSelect}
              className="accent-orange-500"
            />
            Glue me
            {selected && (
              <span className="text-orange-300">#{selectOrder + 1}</span>
            )}
          </label>
        </HelpTip>
        {item.status === "pending" && (
          <span className="text-[10px] text-amber-200">pending</span>
        )}
      </div>

      <button
        type="button"
        onClick={onOpen}
        className="group relative block w-full cursor-pointer text-left"
      >
        <MediaThumb item={item} />
        <div className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition group-hover:bg-black/35 group-hover:opacity-100">
          <span className="rounded-full bg-gradient-to-r from-[#ffc14a] to-[#ff6b2c] px-4 py-2 text-xs font-bold text-black">
            {item.modality === "video" || item.modality === "audio"
              ? "▶ Play"
              : "View"}
          </span>
        </div>
      </button>

      <div className="space-y-2 p-3">
        <button
          type="button"
          onClick={onOpen}
          className="line-clamp-2 w-full text-left text-sm font-semibold text-white hover:text-orange-200"
        >
          {item.title || "Untitled"}
        </button>
        <p className="truncate text-[10px] text-zinc-600">
          📁 {item.folder || "Stored"}
        </p>
        <div className="flex flex-wrap gap-1">
          <Badge>{item.modality}</Badge>
          <Badge>{item.kind}</Badge>
          {item.quality && <Badge tone="warn">{item.quality}</Badge>}
          {item.model && (
            <Badge tone="good">
              {item.model.replace(/^pixio\//, "").slice(0, 22)}
            </Badge>
          )}
        </div>
        <InfoRow label="Created" value={item.createdAt ? new Date(item.createdAt).toLocaleString() : undefined} />
        {item.notes && (
          <p className="line-clamp-2 text-[10px] text-zinc-500">{item.notes}</p>
        )}
        <div className="flex flex-wrap items-center gap-1 pt-1">
          <HelpTip text="Open big view and play this file.">
            <Button
              variant="secondary"
              onClick={onOpen}
              className="!px-2 !py-1.5 text-[11px]"
            >
              ▶ Play
            </Button>
          </HelpTip>
          {(item.mediaUrl || item.imageUrl) && (
            <HelpTip text="Open the real file in a new browser tab.">
              <a
                href={item.mediaUrl || item.imageUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center rounded-xl bg-white/10 px-2 py-1.5 text-[11px] font-semibold text-zinc-200 hover:bg-white/15"
              >
                File
              </a>
            </HelpTip>
          )}
          {onRemix && (
            <HelpTip text="Fresh variations with same DNA + Brand Kit.">
              <Button
                variant="secondary"
                onClick={onRemix}
                disabled={remixing}
                className="!px-2 !py-1.5 text-[11px]"
              >
                {remixing ? "Remix…" : "♻ Remix"}
              </Button>
            </HelpTip>
          )}
          <HelpTip text="Mark as favorite so it shows under ★ Favorites.">
            <Button
              variant="ghost"
              onClick={onStar}
              className="!px-2 !py-1.5 text-[11px]"
            >
              {item.winner ? "Unstar" : "★"}
            </Button>
          </HelpTip>
          {onPoll && (
            <HelpTip text="Ask Pixio if this video is finished yet.">
              <Button
                variant="ghost"
                onClick={onPoll}
                className="!px-2 !py-1.5 text-[11px]"
              >
                Ready?
              </Button>
            </HelpTip>
          )}
          <HelpTip text="Take this out of your library. Only if you really want — it asks first.">
            <button
              type="button"
              onClick={onRemove}
              className="ml-auto px-1.5 py-1 text-[10px] text-zinc-600 hover:text-zinc-400"
            >
              remove
            </button>
          </HelpTip>
        </div>
      </div>
    </Card>
  );
}

function InfoRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="flex gap-2 text-[10px]">
      <span className="shrink-0 font-semibold uppercase text-zinc-600">
        {label}
      </span>
      <span className="truncate text-zinc-400">{value}</span>
    </div>
  );
}

function MediaThumb({ item }: { item: MediaItem }) {
  if (item.modality === "video" && item.mediaUrl) {
    return (
      <video
        src={item.mediaUrl}
        className="aspect-video w-full bg-black object-cover"
        muted
        playsInline
        preload="metadata"
      />
    );
  }
  if (item.modality === "audio") {
    return (
      <div className="grid aspect-video place-items-center bg-gradient-to-br from-orange-950 to-black">
        <div className="text-3xl opacity-50">♪</div>
      </div>
    );
  }
  if (item.frames?.[0]) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={item.frames[0].imageUrl}
        alt=""
        className="aspect-video w-full object-cover"
      />
    );
  }
  const src = item.imageUrl || item.mediaUrl;
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" className="aspect-video w-full object-cover" />
    );
  }
  return (
    <div className="grid aspect-video place-items-center bg-zinc-900 text-xs text-zinc-600">
      Stored
    </div>
  );
}

function LibraryViewer({
  item,
  index,
  total,
  onClose,
  onNext,
  onPrev,
  onStar,
  onRemove,
}: {
  item: MediaItem;
  index: number;
  total: number;
  onClose: () => void;
  onNext: () => void;
  onPrev: () => void;
  onStar: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[100] flex h-dvh max-h-dvh flex-col bg-black/95 pt-[var(--safe-top)] backdrop-blur-md">
      <div className="flex flex-col gap-2 border-b border-orange-500/15 px-3 py-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:px-4 sm:py-3">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#ff6b2c]/80">
            {index + 1} / {total} · 📁 {item.folder || "Stored"}
          </p>
          <h2 className="truncate text-base font-bold text-white sm:text-lg">
            {item.title}
          </h2>
        </div>
        <div className="scroll-x flex flex-nowrap items-center gap-2 pb-0.5">
          <HelpTip text="Go to the previous item in this shelf.">
            <Button variant="secondary" onClick={onPrev} className="shrink-0 !text-xs sm:!text-sm">
              ← Back
            </Button>
          </HelpTip>
          <HelpTip text="Go to the next item. Also press → or N on your keyboard.">
            <Button variant="secondary" onClick={onNext} className="shrink-0 !text-xs sm:!text-sm">
              Next →
            </Button>
          </HelpTip>
          <HelpTip text="Save as a favorite.">
            <Button variant="ghost" onClick={onStar} className="shrink-0 !text-xs sm:!text-sm">
              {item.winner ? "Unstar" : "★"}
            </Button>
          </HelpTip>
          {(item.mediaUrl || item.imageUrl) && (
            <HelpTip text="Open the real file outside the app.">
              <a
                href={item.mediaUrl || item.imageUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white sm:px-4 sm:text-sm"
              >
                Open file
              </a>
            </HelpTip>
          )}
          <HelpTip text="Remove this item. We'll ask 'are you sure?' first.">
            <button
              type="button"
              onClick={onRemove}
              className="min-h-[44px] shrink-0 px-2 text-[11px] text-zinc-600 hover:text-zinc-400"
            >
              remove
            </button>
          </HelpTip>
          <HelpTip text="Close this big view. Press Esc works too.">
            <Button variant="ghost" onClick={onClose} className="shrink-0 !text-xs sm:!text-sm">
              Close
            </Button>
          </HelpTip>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="relative flex min-h-[35vh] flex-1 items-center justify-center bg-black p-2 sm:min-h-[40vh] sm:p-4">
          <button
            type="button"
            onClick={onPrev}
            className="absolute left-1 top-1/2 z-10 flex h-12 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-xl text-white hover:bg-white/20 sm:left-2 sm:h-auto sm:w-auto sm:px-3 sm:py-6"
            aria-label="Previous"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={onNext}
            className="absolute right-1 top-1/2 z-10 flex h-12 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-xl text-white hover:bg-white/20 sm:right-2 sm:h-auto sm:w-auto sm:px-3 sm:py-6"
            aria-label="Next"
          >
            ›
          </button>
          <ViewerPlayer item={item} key={item.id} />
        </div>
        <aside className="max-h-[40vh] w-full overflow-y-auto overscroll-contain border-t border-white/10 bg-[#0a0610] p-3 pb-[max(1rem,var(--safe-bottom))] sm:p-4 lg:max-h-none lg:w-[min(380px,36vw)] lg:border-l lg:border-t-0">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
            Full details
          </h3>
          <dl className="mt-3 space-y-3 text-sm">
            <Detail label="Folder" value={item.folder} />
            <Detail label="Tags" value={item.tags?.join(", ")} />
            <Detail label="Title" value={item.title} />
            <Detail label="Modality" value={item.modality} />
            <Detail label="Kind" value={item.kind} />
            <Detail label="Status" value={item.status} />
            <Detail label="Model" value={item.model} />
            <Detail label="Quality" value={item.quality} />
            <Detail label="Provider" value={item.provider} />
            <Detail label="Aspect" value={item.aspect} />
            <Detail label="Style" value={item.style} />
            <Detail label="Subject" value={item.subject} />
            <Detail label="Generation ID" value={item.generationId} />
            <Detail
              label="Created"
              value={
                item.createdAt
                  ? new Date(item.createdAt).toLocaleString()
                  : undefined
              }
            />
            <Detail label="Notes" value={item.notes} />
            <Detail label="Prompt" value={item.prompt} long />
            <Detail label="Full prompt" value={item.fullPrompt} long />
            {(item.mediaUrl || item.imageUrl) && (
              <div>
                <dt className="text-[10px] font-bold uppercase text-zinc-600">
                  File
                </dt>
                <dd className="mt-1 break-all text-[10px] text-orange-300/80">
                  <a
                    href={item.mediaUrl || item.imageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:underline"
                  >
                    {item.mediaUrl || item.imageUrl}
                  </a>
                </dd>
              </div>
            )}
          </dl>
          <p className="mt-6 text-[10px] text-zinc-600">
            ← → / N P · Esc · remove only if you ask
          </p>
        </aside>
      </div>
    </div>
  );
}

function ViewerPlayer({ item }: { item: MediaItem }) {
  if (item.modality === "video" && item.mediaUrl) {
    return (
      <video
        key={item.mediaUrl}
        src={item.mediaUrl}
        controls
        autoPlay
        playsInline
        className="max-h-[70vh] w-full max-w-5xl rounded-xl bg-black object-contain"
      />
    );
  }
  if (item.modality === "audio" && item.mediaUrl) {
    return (
      <div className="w-full max-w-lg space-y-4 rounded-2xl border border-orange-500/20 bg-zinc-900 p-8 text-center">
        <div className="text-5xl opacity-40">♪</div>
        <audio
          key={item.mediaUrl}
          src={item.mediaUrl}
          controls
          autoPlay
          className="w-full"
        />
      </div>
    );
  }
  if (item.frames?.length) {
    return (
      <div className="grid max-h-[70vh] max-w-5xl grid-cols-2 gap-2 overflow-auto md:grid-cols-3">
        {item.frames.map((f, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={i}
            src={f.imageUrl}
            alt={f.label}
            className="rounded-lg object-cover"
          />
        ))}
      </div>
    );
  }
  const src = item.imageUrl || item.mediaUrl;
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={item.title}
        className="max-h-[70vh] max-w-full rounded-xl object-contain"
      />
    );
  }
  if (item.textBody) {
    return (
      <pre className="max-h-[70vh] max-w-2xl overflow-auto whitespace-pre-wrap rounded-xl bg-zinc-900 p-6 text-sm text-zinc-300">
        {item.textBody}
      </pre>
    );
  }
  return <p className="text-zinc-500">No playable file yet</p>;
}

function Detail({
  label,
  value,
  long,
}: {
  label: string;
  value?: string;
  long?: boolean;
}) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-[10px] font-bold uppercase tracking-wide text-zinc-600">
        {label}
      </dt>
      <dd
        className={`mt-0.5 text-zinc-300 ${long ? "max-h-32 overflow-auto whitespace-pre-wrap text-xs" : "break-words"}`}
      >
        {value}
      </dd>
    </div>
  );
}
