/**
 * Bring-Your-Own-Key (BYOK) — client-side only.
 * Keys never leave the browser except as Authorization on OUR API routes
 * (HTTPS), which forward to Pixio. We do not store user keys on the server.
 */

const STORAGE_KEY = "epic-os-user-keys-v1";

export type UserKeys = {
  pixioApiKey: string;
  pixioBaseUrl: string;
  /** When true, always send user key (overrides host key for that browser) */
  preferUserKey: boolean;
  updatedAt: string;
};

function empty(): UserKeys {
  return {
    pixioApiKey: "",
    pixioBaseUrl: "",
    preferUserKey: true,
    updatedAt: "",
  };
}

/** Light obfuscation so casual localStorage inspection isn't plain text */
function encode(plain: string): string {
  if (typeof btoa === "undefined") return plain;
  try {
    return btoa(unescape(encodeURIComponent(plain)));
  } catch {
    return plain;
  }
}

function decode(blob: string): string {
  if (typeof atob === "undefined") return blob;
  try {
    return decodeURIComponent(escape(atob(blob)));
  } catch {
    return blob;
  }
}

export function loadUserKeys(): UserKeys {
  if (typeof window === "undefined") return empty();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty();
    const j = JSON.parse(raw) as Partial<UserKeys> & { _k?: string };
    const key = j.pixioApiKey
      ? j.pixioApiKey
      : j._k
        ? decode(j._k)
        : "";
    return {
      pixioApiKey: key,
      pixioBaseUrl: typeof j.pixioBaseUrl === "string" ? j.pixioBaseUrl : "",
      preferUserKey: j.preferUserKey !== false,
      updatedAt: j.updatedAt || "",
    };
  } catch {
    return empty();
  }
}

export function saveUserKeys(patch: Partial<UserKeys>): UserKeys {
  const prev = loadUserKeys();
  const next: UserKeys = {
    ...prev,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        pixioBaseUrl: next.pixioBaseUrl,
        preferUserKey: next.preferUserKey,
        updatedAt: next.updatedAt,
        // store key obfuscated
        _k: next.pixioApiKey ? encode(next.pixioApiKey.trim()) : "",
        // never keep plain in storage object
        pixioApiKey: "",
      }),
    );
  } catch {
    /* private mode */
  }
  return next;
}

export function clearUserKeys(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function hasUserPixioKey(): boolean {
  return !!loadUserKeys().pixioApiKey.trim();
}

/** Headers to attach to our API calls (never log these) */
export function pixioAuthHeaders(): Record<string, string> {
  const k = loadUserKeys();
  const key = k.pixioApiKey.trim();
  if (!key || !k.preferUserKey) return {};
  const h: Record<string, string> = {
    "X-Pixio-Api-Key": key,
  };
  if (k.pixioBaseUrl.trim()) {
    h["X-Pixio-Base-Url"] = k.pixioBaseUrl.trim();
  }
  return h;
}

/** Fetch wrapper that injects BYOK headers securely */
export async function apiFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const extra = pixioAuthHeaders();
  const headers = new Headers(init?.headers || {});
  for (const [k, v] of Object.entries(extra)) {
    if (v) headers.set(k, v);
  }
  return fetch(input, { ...init, headers });
}

export function maskKey(key: string): string {
  const t = key.trim();
  if (t.length < 12) return t ? "••••••••" : "";
  return `${t.slice(0, 6)}…${t.slice(-4)}`;
}
