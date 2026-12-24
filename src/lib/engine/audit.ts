import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type LogEventInput = {
  cabinetId: string;
  dossierId?: string;
  category: "metier" | "systeme";
  actorUserId: string;
  eventType: string;
  messageHuman: string;
  detail?: Record<string, unknown>;
};

/**
 * Écrit un événement dans le journal d'audit (métier ou système). Le journal
 * est immuable côté base (triggers forbid_mutation) : chaque action réelle
 * doit passer par ici pour rester traçable, avec un message lisible par un
 * humain et, si utile, un détail technique dépliable.
 */
export async function logEvent(supabase: SupabaseClient, input: LogEventInput): Promise<void> {
  const { error } = await supabase.from("dossier_events").insert({
    cabinet_id: input.cabinetId,
    dossier_id: input.dossierId ?? null,
    category: input.category,
    actor_type: "utilisateur",
    actor_user_id: input.actorUserId,
    event_type: input.eventType,
    message_human: input.messageHuman,
    detail: input.detail ?? null,
  });

  if (error) {
    // Le journal ne doit jamais faire échouer l'action métier qu'il décrit ;
    // on garde une trace serveur pour investigation.
    console.error("[audit] écriture du journal échouée", input.eventType, error);
  }
}
