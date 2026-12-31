import { NextResponse } from "next/server";
import { getManager } from "@/lib/auth/manager";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET() {
  const manager = await getManager();
  return NextResponse.json(
    {
      ok: true,
      manager: Boolean(manager),
      admin: manager?.role === "admin",
    },
    { headers: NO_STORE },
  );
}
