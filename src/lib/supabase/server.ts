import "server-only";

import type { Database } from "@/types/database";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireManager } from "@/lib/auth/manager";
import { createServiceClient } from "./admin";

/**
 * Server Components / actions.
 * Requires a logged-in manager, then uses the service role.
 */
export async function createClient(): Promise<SupabaseClient<Database>> {
  await requireManager();
  return createServiceClient();
}
