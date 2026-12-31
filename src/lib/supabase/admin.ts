import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { requireServiceRoleEnv } from "./env";

/**
 * Supabase client using the service role key (bypasses RLS).
 * Call from customer catalogue handlers only for public fields, or after a manager check.
 * Never send the service role key to the browser.
 */
export function createServiceClient() {
  const { url, serviceRoleKey } = requireServiceRoleEnv();
  return createSupabaseClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
