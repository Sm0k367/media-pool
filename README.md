# Epic OS · Media Studio (`media-pool`)

**Fully local SOTA media studio** — Brand Kit, Week Pack, Remix, permanent library, A/V stitch, cinematic intro.

> Pool for creative media. Runs on your machine. Optional cloud for real MP4/MP3.

## Features

| Capability | Local (no keys) | With Pixio key |
|------------|-----------------|----------------|
| Images (any subject) | Yes · multi-variant ensemble | Yes · Maker Mode frontier |
| Brand Kit identity lock | Yes | Yes |
| Remix winners | Yes | Yes |
| Week Pack (Mon–Sun) | Yes · local packages | Yes · real film/audio slots |
| Storyboards / packages | Yes | Yes |
| A/V stitch (keep original sound) | Yes · FFmpeg.wasm in browser | Yes |
| Library (forever shelves) | Yes · localStorage | Yes |
| Real MP4 15s+ | Storyboard package | Maker Mode video |
| Real MP3 / HD voice | Audio plan + cover | Pixio speech / music |
| Cinematic intro + score | Yes · WebGL2 + Web Audio | + optional HD VO |

## Run fully local

```bash
cd media-pool   # or Desktop\epic-os
npm install
npm run dev
```

Open **http://localhost:3000**

No API keys required. Data stays in **browser localStorage**.

### Optional: frontier cloud (Maker Mode)

```bash
cp .env.example .env.local
# set PIXIO_API_KEY=pxio_live_...
npm run dev
```

Force pure local even with a key:

```env
EPIC_LOCAL_ONLY=1
```

## Product map

1. **Make** (`/media`) — type idea → MAKE IT · Week Pack · stitch  
2. **Brand Kit** (`/brand`) — identity lock for every generation  
3. **Library** (`/library`) — shelves, favorites, remix, glue  
4. **Remix** — winner DNA → fresh variants  

## Admin panel (every host)

- **URL:** `/admin`
- **Env:** `ADMIN_PASSWORD` (required in production)
- Local dev: `admin` or `epic` if password unset
- Health probe: `/api/health` (Railway / Render / k8s)

## Deploy anywhere

See **[DEPLOY.md](./DEPLOY.md)** for:

| Host | Config |
|------|--------|
| **Local Desktop** | `npm run dev` |
| **Vercel** | `vercel.json` |
| **Railway** | `railway.toml` + Docker |
| **Render** | `render.yaml` |
| **Cloudflare** | `wrangler.toml` + Docker/OpenNext |
| **Any Docker** | `Dockerfile` · `docker-compose.yml` |

## Scripts

| Command | Purpose |
|---------|---------|
| `npm run dev` | Local dev (http://localhost:3000) |
| `npm run build` | Production build |
| `npm start` | Serve production build |
| `npm run lint` | ESLint |
| `npm run docker:build` | Build container image |

## Stack

- Next.js 16 · React 19 · Tailwind 4 · `output: "standalone"`  
- FFmpeg.wasm (client stitch)  
- Custom WebGL2 Apex engine (no Three.js)  
- Optional Pixio beta API (Maker Mode routing)

## Repo

https://github.com/Sm0k367/media-pool

---

Epic Tech AI · @Sm0ken42O · creative chaos, production fire.
