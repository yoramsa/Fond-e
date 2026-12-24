"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  // Cet appareil seulement : la portée par défaut couperait aussi les autres sessions.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/connexion");
}
