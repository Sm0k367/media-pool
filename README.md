# Epic OS · Media Pool

### Make anything. Keep everything. Run anywhere.

<p align="center">
  <strong>Live studio</strong> ·
  <a href="https://media-pool.vercel.app">media-pool.vercel.app</a>
  &nbsp;·&nbsp;
  <a href="https://media-pool.vercel.app/media">Make</a>
  &nbsp;·&nbsp;
  <a href="https://media-pool.vercel.app/library">Library</a>
  &nbsp;·&nbsp;
  <a href="https://media-pool.vercel.app/settings">API Keys</a>
</p>

<p align="center">
  <em>Epic Tech AI · creative chaos, production fire · <a href="https://x.com/Sm0ken42O">@Sm0ken42O</a></em>
</p>

---

**Media Pool** is a media-first creative studio: type the impossible, render the proof, stitch the world, shelf it forever.

| | |
|---|---|
| **Local-first** | Works with zero API keys — images, Brand Kit, Remix, Week Pack, library, stitch |
| **Optional power** | Paste your own Pixio key in Settings (BYOK) for real MP4 / music / HD voice |
| **Any device** | Phone, tablet, desktop — safe-area layout, one-tap spoken intro |
| **Deploy anywhere** | Vercel · Railway · Render · Docker · local desktop one-click |
| **Owner admin** | `/admin` is for you only — not in the public nav |

---

## Why it hits different

```
  ┌─────────────┐     ┌─────────────┐     ┌─────────────┐
  │  ① MAKE     │ ──► │  ② LIBRARY  │ ──► │  ③ STITCH   │
  │  any subject│     │  forever    │     │  keep audio │
  └─────────────┘     └─────────────┘     └─────────────┘
         │                   │
         ▼                   ▼
   Brand Kit lock      Remix winners
   Week Pack 7-day     FFmpeg.wasm reel
```

- **Spoken cinematic intro** — bundled female HD voice-over + soft score (mobile-safe tap-to-play)
- **Apex WebGL2 engine** — custom GPU cinema, not a toy scene graph
- **Brand Kit** — lock name, character, colors, tone; every make respects identity
- **Week Pack** — Mon–Sun content plan in one fire
- **Remix** — take a winner, twist the DNA, generate variants
- **Stitch** — glue clips in-browser; original audio kept when possible
- **Library shelves** — Videos · Pictures · Audio · Stitches · Stars (localStorage, permanent on device)
- **BYOK security** — keys stay in *your* browser (obfuscated), sent only over HTTPS to *this* app’s routes
- **Legal white pages** — [Privacy](https://media-pool.vercel.app/privacy) · [Terms](https://media-pool.vercel.app/terms) · [AUP](https://media-pool.vercel.app/aup)

---

## Quick start (local)

```bash
git clone https://github.com/Sm0k367/media-pool.git
cd media-pool
npm install
npm run dev
```

Open **http://localhost:3000**

| One-click | |
|-----------|--|
| Windows | Double-click `START-MEDIA-STUDIO.bat` (or Desktop launcher) |

**No keys required.** Everything creative lands in browser `localStorage`.

### Optional: Maker Mode (real video / music / voice)

```bash
cp .env.example .env.local
# PIXIO_API_KEY=your_key_here
# ADMIN_PASSWORD=your_owner_password
npm run dev
```

Or skip host env entirely: open **Settings → Your API key** and paste a Pixio key in the browser (BYOK).

Force pure local even if a host key exists:

```env
EPIC_LOCAL_ONLY=1
```

---

## Product map

| Route | What it is |
|-------|------------|
| [`/media`](https://media-pool.vercel.app/media) | **Make** — pictures, video plans, music, Week Pack, stitch |
| [`/brand`](https://media-pool.vercel.app/brand) | **Brand Kit** — identity lock |
| [`/library`](https://media-pool.vercel.app/library) | **Library** — shelves, favorites, play, remix |
| [`/settings`](https://media-pool.vercel.app/settings) | **API Keys** — BYOK Pixio (browser-only) |
| [`/admin`](https://media-pool.vercel.app/admin) | **Owner only** — not linked in public nav |
| [`/api/health`](https://media-pool.vercel.app/api/health) | Deploy health probe |

---

## Capabilities matrix

| Capability | Zero keys | With Pixio (host or BYOK) |
|------------|:---------:|:-------------------------:|
| Images / multi-variant | Yes | Maker Mode frontier |
| Brand Kit · Remix · Week Pack | Yes | Yes |
| Storyboards / packages | Yes | Yes |
| A/V stitch (browser FFmpeg) | Yes | Yes |
| Permanent library (device) | Yes | Yes |
| Spoken intro (bundled HD MP3) | Yes | Yes |
| Real MP4 15s+ | Storyboard package | Maker video |
| Real MP3 / music / live HD VO | Plan + cover | Pixio audio / speech |

---

## Deploy anywhere

Full guide: **[DEPLOY.md](./DEPLOY.md)**

| Host | Config in repo |
|------|----------------|
| **Vercel** (live) | `vercel.json` · [media-pool.vercel.app](https://media-pool.vercel.app) |
| **Railway** | `railway.toml` + Docker |
| **Render** | `render.yaml` |
| **Cloudflare** | `wrangler.toml` notes |
| **Docker** | `Dockerfile` · `docker-compose.yml` |

**Production env (minimum):**

| Variable | Required | Purpose |
|----------|----------|---------|
| `ADMIN_PASSWORD` | Yes in prod | Owner login at `/admin` |
| `ADMIN_SECRET` | Recommended | Cookie signing |
| `PIXIO_API_KEY` | Optional | Host-side Maker Mode |
| `PIXIO_BASE_URL` | Optional | Default Pixio beta |
| `EPIC_LOCAL_ONLY` | Optional | `1` = force local path |

```bash
npm run build && npm start
# or
docker compose up --build
```

Health: `GET /api/health` → `{ "status": "ok", ... }`

---

## Security posture

- **No secrets in git** — prebuild secret scan (`npm run check:secrets`)
- **BYOK** — user keys never written to a database; browser localStorage + HTTPS headers only
- **Owner admin** — password + rate limit + httpOnly cookie; hidden from public nav
- **Legal** — Privacy / Terms / Acceptable Use (white document pages)
- **Env example** — [`.env.example`](./.env.example) (placeholders only)

---

## Stack

| Layer | Tech |
|-------|------|
| App | Next.js 16 · React 19 · Tailwind 4 · standalone output |
| Stitch | FFmpeg.wasm (client) |
| Intro | WebGL2 Apex engine · Web Audio score · bundled HD MP3 VO |
| Optional AI | Pixio beta API (Maker Mode routing) |
| Data | Browser localStorage (primary product path) |

> **Supabase** lives under `supabase/` for optional self-host experiments only.  
> It is **not** part of the studio UI or default runtime. See [`supabase/SETUP.md`](./supabase/SETUP.md) if you wire it yourself later.

---

## Scripts

| Command | Purpose |
|---------|---------|
| `npm run dev` | Local development |
| `npm run build` | Production build (+ secret scan) |
| `npm start` | Serve production build |
| `npm run lint` | ESLint |
| `npm run check:secrets` | Scan for leaked keys |
| `npm run docker:build` | Container image |

---

## Repo status (honest)

| Check | State |
|-------|--------|
| Production | Live on Vercel · commit-tracked via `/api/health` |
| Build | `npm run build` green |
| Core studio | Local-first Make / Brand / Library / stitch |
| Spoken intro | Female HD MP3 · mobile tap-to-play |
| BYOK + legal + owner admin | Shipped |
| Dependabot | Watch GitHub security alerts for dependency bumps |

Not claiming zero issues forever — claiming a **working, shippable media studio** you can run local or cloud without drama.

---

## License & brand

Epic Tech AI · Media Pool · [@Sm0ken42O](https://x.com/Sm0ken42O)

**Repo:** [github.com/Sm0k367/media-pool](https://github.com/Sm0k367/media-pool)

---

<p align="center"><strong>Studio is white-hot. Your move changes everything.</strong></p>
