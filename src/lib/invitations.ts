import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { InvitationEnAttente } from "@/components/equipe/inviter";

export async function invitationsEnAttente(
  supabase: SupabaseClient,
  type: InvitationEnAttente["type"]
): Promise<InvitationEnAttente[]> {
  const { data, error } = await supabase
    .from("invitations")
    .select("id, type, email, cabinet_nom, role, expire_le")
    .eq("type", type)
    .is("acceptee_le", null)
    .is("revoquee_le", null)
    .gt("expire_le", new Date().toISOString())
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Lecture des invitations impossible : ${error.message}`);
  return data;
}
