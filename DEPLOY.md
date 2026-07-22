# Deploy Media Pool anywhere

Repo: https://github.com/Sm0k367/media-pool  
App: Epic OS Media Studio · Admin: `/admin` · Health: `/api/health`

## Required env (all hosts)

| Variable | Required | Purpose |
|----------|----------|---------|
| `ADMIN_PASSWORD` | **Yes in production** | Login at `/admin` |
| `ADMIN_SECRET` | Recommended | Cookie signing (else derived) |
| `PIXIO_API_KEY` | Optional | Real MP4 / MP3 / HD VO |
| `EPIC_LOCAL_ONLY` | Optional | `1` = force local SOTA |
| `PIXIO_BASE_URL` | Optional | Default Pixio beta |

Local without admin env: password `admin` or `epic` (dev only).

---

## Local (Desktop)

```bash
cd "%USERPROFILE%\Desktop\epic-os"
npm install
npm run dev
```

Open http://localhost:3000 · Admin http://localhost:3000/admin

```bash
# production-like
npm run build && npm start
# or Docker
docker compose up --build
```

---

## Vercel

1. Import `Sm0k367/media-pool`
2. Framework: Next.js (auto)
3. Env: `ADMIN_PASSWORD`, optional `PIXIO_API_KEY`
4. Deploy

`vercel.json` included.

---

## Railway

1. New project → Deploy from GitHub → `media-pool`
2. Env: `ADMIN_PASSWORD`, optional keys
3. `railway.toml` sets build/start + healthcheck `/api/health`

Or Dockerfile: Railway detects `Dockerfile` automatically.

---

## Render

1. New → Blueprint → connect repo  
   **or** Web Service: build `npm ci && npm run build`, start `npm start`
2. Health check: `/api/health`
3. Env from `render.yaml` or dashboard

---

## Cloudflare

**Option A — Containers / any Docker host**  
Use `Dockerfile` (same image as Railway/Render).

**Option B — Workers (OpenNext)**  
```bash
npm i -D @opennextjs/cloudflare wrangler
npx opennextjs-cloudflare build
npx wrangler deploy
```
See `wrangler.toml` notes. Set secrets in CF dashboard.

---

## Docker (any cloud)

```bash
docker build -t media-pool .
docker run -p 3000:3000 \
  -e ADMIN_PASSWORD=your-secret \
  -e PIXIO_API_KEY=optional \
  media-pool
```

---

## Admin panel (every deploy)

URL: `https://YOUR_HOST/admin`

- Cookie session (7 days)
- Deploy platform detection
- Feature flags / env redacted view
- Links to Make · Brand · Library · health

## Secrets policy (no hardcoded keys)

- **Never commit** `.env.local` or real `PIXIO_API_KEY` / `ADMIN_PASSWORD` values.
- App code only reads `process.env.*` on the **server** (API routes). Nothing secrets-related uses `NEXT_PUBLIC_`.
- Admin dashboard shows env as **set / missing** only — never the raw value.
- Before build: `npm run check:secrets` (also runs as `prebuild`).
- Set secrets only in host dashboards (Vercel / Railway / Render / CF) or local `.env.local`.

Never commit real passwords. Set them in the host dashboard only.
