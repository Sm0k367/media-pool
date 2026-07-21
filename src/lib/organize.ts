import type { MediaItem, MediaModality } from "./types";

/** Permanent shelf layout — every asset is filed automatically */
export const SHELVES = [
  { id: "all", label: "All media", path: "" },
  { id: "videos", label: "Videos", path: "Videos" },
  { id: "images", label: "Images", path: "Images" },
  { id: "audio", label: "Audio", path: "Audio" },
  { id: "stitches", label: "Stitches", path: "Stitches" },
  { id: "packages", label: "Packages", path: "Packages" },
  { id: "stars", label: "Stars", path: "Stars" },
  { id: "pending", label: "In progress", path: "In progress" },
] as const;

export type ShelfId = (typeof SHELVES)[number]["id"];

/** Auto-file an item into the right permanent place */
export function organizeItem(item: MediaItem): MediaItem {
  const tags = new Set(item.tags || []);
  tags.add(item.modality);
  tags.add(item.kind);
  if (item.provider) tags.add(item.provider);
  if (item.quality) tags.add(item.quality);
  if (item.winner) tags.add("star");
  if (item.status === "pending") tags.add("pending");
  if (item.status === "succeeded" || item.status === "local") tags.add("ready");

  const notes = (item.notes || "").toLowerCase();
  const title = (item.title || "").toLowerCase();
  const isStitch =
    notes.includes("stitch") ||
    notes.includes("merge") ||
    title.includes("stitch") ||
    item.model === "pixio/video-ops/merge" ||
    item.model === "pixio/video-ops/add-audio" ||
    item.id.includes("stitch");

  if (isStitch) tags.add("stitch");

  const date = item.createdAt
    ? item.createdAt.slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  const primary =
    isStitch
      ? "Stitches"
      : item.modality === "video"
        ? "Videos"
        : item.modality === "audio"
          ? "Audio"
          : item.modality === "package"
            ? "Packages"
            : "Images";

  const folder = item.folder || `${primary}/${date}`;

  return {
    ...item,
    folder,
    tags: [...tags],
    stored: true,
  };
}

export function organizeAll(items: MediaItem[]): MediaItem[] {
  return items.map(organizeItem);
}

export function filterByShelf(
  items: MediaItem[],
  shelf: ShelfId,
): MediaItem[] {
  switch (shelf) {
    case "videos":
      return items.filter((m) => m.modality === "video");
    case "images":
      return items.filter((m) => m.modality === "image");
    case "audio":
      return items.filter((m) => m.modality === "audio");
    case "packages":
      return items.filter((m) => m.modality === "package");
    case "stitches":
      return items.filter(
        (m) =>
          m.tags?.includes("stitch") ||
          m.folder?.startsWith("Stitches") ||
          (m.notes || "").toLowerCase().includes("stitch"),
      );
    case "stars":
      return items.filter((m) => m.winner);
    case "pending":
      return items.filter((m) => m.status === "pending");
    case "all":
    default:
      return items;
  }
}

export function groupByFolder(items: MediaItem[]): { folder: string; items: MediaItem[] }[] {
  const map = new Map<string, MediaItem[]>();
  for (const m of items) {
    const f = m.folder || "Unsorted";
    if (!map.has(f)) map.set(f, []);
    map.get(f)!.push(m);
  }
  return [...map.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([folder, list]) => ({
      folder,
      items: list.sort(
        (x, y) =>
          new Date(y.createdAt).getTime() - new Date(x.createdAt).getTime(),
      ),
    }));
}

export function shelfCounts(items: MediaItem[]): Record<ShelfId, number> {
  const counts = {} as Record<ShelfId, number>;
  for (const s of SHELVES) {
    counts[s.id] = filterByShelf(items, s.id).length;
  }
  return counts;
}

export function modalityFolder(m: MediaModality): string {
  if (m === "video") return "Videos";
  if (m === "audio") return "Audio";
  if (m === "package") return "Packages";
  return "Images";
}
