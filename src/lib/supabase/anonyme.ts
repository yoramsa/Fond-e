import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabasePublishableKey, supabaseUrl } from "./env";

/** Sans aucune session, même si quelqu'un est connecté dans ce navigateur : le portail du client. */
export function clientAnonyme(): SupabaseClient {
  return createClient(supabaseUrl(), supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "legalgo-portail" },
  });
}
