import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv, isConfiguredValue, isSupabaseConfigured } from "./env";

export function isSupabaseAdminConfigured(): boolean {
  return (
    isSupabaseConfigured() &&
    isConfiguredValue(process.env.SUPABASE_SERVICE_ROLE_KEY)
  );
}

/**
 * Server-only Supabase client using the service role key.
 * NEVER import this in Client Components. Always scope queries explicitly by user_id
 * after authenticating the caller (e.g., via MCP token lookup or cron secret).
 */
export function createAdminClient() {
  const { url } = getSupabaseEnv();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!isConfiguredValue(serviceRoleKey)) {
    throw new Error(
      "Missing or placeholder SUPABASE_SERVICE_ROLE_KEY environment variable."
    );
  }

  return createClient(url, serviceRoleKey!, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
