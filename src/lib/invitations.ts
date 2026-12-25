import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { InvitationEnAttente } from "@/components/equipe/inviter";

export async function invitationsEnAttente(
  supabase: SupabaseClient,
  type: "cabinet" | "equipe"
): Promise<InvitationEnAttente[]> {
  const { data, error } = await supabase
    .from("invitations")
    .select("id, email, cabinet_nom, expire_le")
    .eq("type", type)
    .is("acceptee_le", null)
    .is("revoquee_le", null)
    .gt("expire_le", new Date().toISOString())
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Lecture des invitations impossible : ${error.message}`);
  return data;
}
