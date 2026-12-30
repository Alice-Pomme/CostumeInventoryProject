import { NextResponse } from "next/server";
import { createSessionClient, hasAuthEnv } from "@/lib/supabase/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (hasAuthEnv()) {
    const supabase = await createSessionClient();
    await supabase.auth.signOut();
  }
  return NextResponse.redirect(new URL("/commande", request.url), 303);
}
