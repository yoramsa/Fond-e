"use server";

import type { DocumentActionResult } from "@/components/dossier/actions";
import { requireCabinetMember } from "@/lib/auth/guards";

export async function autoriserContactAction(dossierId: string, autorise: boolean): Promise<DocumentActionResult> {
  const { supabase } = await requireCabinetMember();
  const { error } = await supabase.rpc("autoriser_contact", { p_dossier_id: dossierId, p_autorise: autorise === true });
  if (!error) return { success: true };
  console.error("[contact client] choix non enregistré", error);
  return { success: false, error: "Choix non enregistré. Réessayez." };
}
