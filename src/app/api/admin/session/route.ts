import { NextResponse } from "next/server";
import {
  adminPasswordConfigured,
  getDeploySnapshot,
  isAdminAuthenticated,
} from "@/lib/admin-auth";

export async function GET() {
  const authed = await isAdminAuthenticated();
  return NextResponse.json({
    ok: true,
    authenticated: authed,
    adminConfigured: adminPasswordConfigured(),
    ...(authed ? { deploy: getDeploySnapshot() } : {}),
  });
}
