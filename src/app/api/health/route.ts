import { NextResponse } from "next/server";
import { getDeploySnapshot } from "@/lib/admin-auth";

/** Public health probe — Railway / Render / Vercel / Cloudflare / Docker */
export async function GET() {
  const snap = getDeploySnapshot();
  return NextResponse.json(
    {
      status: "ok",
      ...snap,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
