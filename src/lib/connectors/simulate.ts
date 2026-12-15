import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ConnectorCallInput, ConnectorCallOutcome } from "./types";

/**
 * Exécute un connecteur externe (section 17 du cahier des charges).
 * Cette phase : AUCUN appel réseau réel. Chaque appel est enregistré
 * dans connector_calls, avec simulated=true et une contrainte
 * d'idempotence en base (cabinet_id, connector, idempotency_key) qui
 * empêche tout double dépôt/paiement même en cas de double clic ou de
 * réessai réseau — voir SECURITY.md §6.
 *
 * Idempotent : un appel déjà enregistré avec la même clé renvoie son
 * résultat existant au lieu d'en créer un second.
 */
export async function callConnector(
  supabase: SupabaseClient,
  input: ConnectorCallInput
): Promise<ConnectorCallOutcome & { alreadyCalled: boolean }> {
  const { data: existing } = await supabase
    .from("connector_calls")
    .select("status, response_summary")
    .eq("cabinet_id", input.cabinetId)
    .eq("connector", input.connector)
    .eq("idempotency_key", input.idempotencyKey)
    .maybeSingle();

  if (existing) {
    return {
      status: existing.status === "succes" ? "succes" : "echec",
      responseSummary: existing.response_summary ?? "",
      simulated: true,
      alreadyCalled: true,
    };
  }

  // Connecteur simulé : réussite déterministe immédiate, aucune donnée
  // sensible dans le résumé (voir SECURITY.md §4).
  const responseSummary = `Connecteur ${input.connector} simulé — action non réelle, aucun appel externe effectué.`;

  await supabase.from("connector_calls").insert({
    cabinet_id: input.cabinetId,
    dossier_id: input.dossierId,
    connector: input.connector,
    idempotency_key: input.idempotencyKey,
    simulated: true,
    status: "succes",
    request_summary: input.requestSummary ?? null,
    response_summary: responseSummary,
    created_by: input.actorId ?? null,
    completed_at: new Date().toISOString(),
  });

  return { status: "succes", responseSummary, simulated: true, alreadyCalled: false };
}
