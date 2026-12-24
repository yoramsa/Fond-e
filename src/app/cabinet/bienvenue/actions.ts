"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type BienvenueState = { error: string | null };

/**
 * Crée le cabinet et son premier membre à la première connexion. La fonction
 * SQL fait tout dans une seule transaction et peut être rejouée sans risque.
 */
export async function ensureCabinetBootstrapAction(): Promise<BienvenueState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/connexion");
  }

  const { error } = await supabase.rpc("bootstrap_cabinet", {
    p_name: String(user.user_metadata?.cabinet_name ?? ""),
  });

  if (error) {
    console.error("[bienvenue] amorçage du cabinet échoué", error);
    return { error: "La création de votre espace n'a pas abouti." };
  }

  redirect("/cabinet");
}
