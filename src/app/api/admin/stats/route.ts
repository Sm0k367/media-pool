import { NextResponse } from "next/server";
import {
  getDeploySnapshot,
  isAdminAuthenticated,
} from "@/lib/admin-auth";
import { pixioConfigured } from "@/lib/pixio";
import { adminDbStats } from "@/lib/supabase/db";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized — owner only" },
      { status: 401 },
    );
  }

  const deploy = getDeploySnapshot();
  const db = await adminDbStats();
  return NextResponse.json({
    ok: true,
    role: "owner",
    deploy,
    database: db,
    features: {
      brandKit: true,
      weekPack: true,
      remix: true,
      stitch: true,
      library: true,
      apexIntro: true,
      localSota: true,
      supabaseCloud: !!deploy.supabaseConfigured,
      pixioMaker: pixioConfigured() && !deploy.localOnly,
    },
    envHints: {
      PIXIO_API_KEY: process.env.PIXIO_API_KEY ? "set" : "missing",
      ADMIN_PASSWORD:
        process.env.ADMIN_PASSWORD || process.env.ADMIN_TOKEN
          ? "set"
          : "missing",
      ADMIN_SECRET: process.env.ADMIN_SECRET ? "set" : "derived",
      SUPABASE_URL:
        process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
          ? "set"
          : "missing",
      SUPABASE_ANON:
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
        process.env.SUPABASE_ANON_KEY
          ? "set"
          : "missing",
      SUPABASE_SERVICE_ROLE: process.env.SUPABASE_SERVICE_ROLE_KEY
        ? "set"
        : "optional",
      EPIC_LOCAL_ONLY: process.env.EPIC_LOCAL_ONLY || "off",
      PIXIO_BASE_URL: process.env.PIXIO_BASE_URL || "default",
    },
    routes: {
      health: "/api/health",
      make: "/media",
      brand: "/brand",
      library: "/library",
      admin: "/admin (owner only)",
      studioSession: "/api/studio/session",
      studioSync: "/api/studio/sync",
    },
  });
}
