# Supabase setup — Epic OS Media Pool

Project: `dzdtuisdmkttxhirxfkp`  
REST: `https://dzdtuisdmkttxhirxfkp.supabase.co/rest/v1/`

## 1. Run SQL (required)

1. Open [SQL Editor](https://supabase.com/dashboard/project/dzdtuisdmkttxhirxfkp/sql/new)
2. Paste contents of `migrations/20260723_media_pool.sql`
3. Click **Run**

Creates: `profiles`, `habitats`, `media_items`, `admin_audit` + RLS + GRANTs.

## 2. Auth path (pick one)

### A) Anonymous (recommended for visitors)

1. [Auth → Providers](https://supabase.com/dashboard/project/dzdtuisdmkttxhirxfkp/auth/providers)
2. Enable **Anonymous** → Save

### B) Service role (owner server sync without Anonymous)

Add to Vercel / `.env.local` (never `NEXT_PUBLIC_`):

```
SUPABASE_SERVICE_ROLE_KEY=sb_secret_...   # or legacy eyJ service_role
```

## 3. App env

```
NEXT_PUBLIC_SUPABASE_URL=https://dzdtuisdmkttxhirxfkp.supabase.co
SUPABASE_URL=https://dzdtuisdmkttxhirxfkp.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
SUPABASE_ANON_KEY=sb_publishable_...
ADMIN_PASSWORD=your-private-owner-password
```

## 4. Verify

- Local: `GET http://localhost:3000/api/studio/setup`
- Production: `GET https://media-pool.vercel.app/api/studio/setup`
- Settings page shows **Cloud** status

## 5. Optional: Supabase MCP (agent)

Project has `.mcp.json` pointing at `https://mcp.supabase.com/mcp`.  
Authenticate MCP in your agent UI, then agents can run SQL via tools.
