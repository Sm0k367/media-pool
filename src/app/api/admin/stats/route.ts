import { NextResponse } from "next/server";
import {
  getDeploySnapshot,
  isAdminAuthenticated,
} from "@/lib/admin-auth";
import { pixioConfigured } from "@/lib/pixio";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized — owner only" },
      { status: 401 },
    );
  }

  const deploy = getDeploySnapshot();
  return NextResponse.json({
    ok: true,
    role: "owner",
    deploy,
    features: {
      brandKit: true,
      weekPack: true,
      remix: true,
      stitch: true,
      library: true,
      apexIntro: true,
      localSota: true,
      pixioMaker: pixioConfigured() && !deploy.localOnly,
    },
    envHints: {
      PIXIO_API_KEY: process.env.PIXIO_API_KEY ? "set" : "missing",
      ADMIN_PASSWORD:
        process.env.ADMIN_PASSWORD || process.env.ADMIN_TOKEN
          ? "set"
          : "missing",
      ADMIN_SECRET: process.env.ADMIN_SECRET ? "set" : "derived",
      EPIC_LOCAL_ONLY: process.env.EPIC_LOCAL_ONLY || "off",
      PIXIO_BASE_URL: process.env.PIXIO_BASE_URL || "default",
    },
    routes: {
      health: "/api/health",
      make: "/media",
      brand: "/brand",
      library: "/library",
      admin: "/admin (owner only)",
      settings: "/settings",
    },
  });
}
