import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "../supabase/admin";
import { evaluateRules } from "../rules/engine";
import { reconcile } from "./engine";

/**
 * Écrit (ou met à jour) un champ de la source de données unique, saisi
 * directement par le cabinet — pas d'extraction automatique cette
 * phase (voir ROADMAP.md). Une valeur saisie manuellement est
 * considérée validée immédiatement (confiance implicite, pas de pièce
 * source) ; toute valeur déjà présente est d'abord copiée dans
 * dossier_fact_history avant d'être écrasée, comme l'exige le
 * commentaire de la migration 0005 (append-only, à la charge du code
 * applicatif).
 *
 * dossier_fact_history n'a aucune politique insert pour "authenticated"
 * (migration 0005 : seul le rôle de service écrit l'historique), à
 * l'image de workflow_events dans engine.ts::writeEvent. Le client
 * passé en paramètre reste celui de la session pour tout le reste (RLS
 * appliquée) ; seul cet append d'audit passe par le client de service.
 */
async function upsertDossierFact(
  supabase: SupabaseClient,
  dossierId: string,
  fieldKey: string,
  value: string,
  actorId: string
): Promise<void> {
  const trimmed = value.trim();
  if (!trimmed) return; // champ laissé vide : on ne touche pas à l'existant

  const { data: existing } = await supabase
    .from("dossier_facts")
    .select("id, raw_value, normalized_value, validation_status")
    .eq("dossier_id", dossierId)
    .eq("field_key", fieldKey)
    .maybeSingle();

  if (existing) {
    if (existing.raw_value === trimmed && existing.validation_status === "valide") return;
    if (existing.raw_value === trimmed) {
      // Valeur lue dans une pièce, confirmée telle quelle : on garde sa source.
      await supabase
        .from("dossier_facts")
        .update({ validation_status: "valide", validated_by: actorId, validated_at: new Date().toISOString() })
        .eq("id", existing.id);
      return;
    }
    const admin = createAdminClient();
    await admin.from("dossier_fact_history").insert({
      dossier_fact_id: existing.id,
      changed_by: actorId,
      previous_raw_value: existing.raw_value,
      previous_normalized_value: existing.normalized_value,
      previous_validation_status: existing.validation_status,
      reason: "Modification manuelle par le cabinet",
    });
    await supabase
      .from("dossier_facts")
      .update({
        raw_value: trimmed,
        normalized_value: trimmed,
        validation_status: "valide",
        validated_by: actorId,
        validated_at: new Date().toISOString(),
        confidence: null,
        source_piece_id: null,
        source_page: null,
      })
      .eq("id", existing.id);
  } else {
    await supabase.from("dossier_facts").insert({
      dossier_id: dossierId,
      field_key: fieldKey,
      raw_value: trimmed,
      normalized_value: trimmed,
      validation_status: "valide",
      validated_by: actorId,
      validated_at: new Date().toISOString(),
      confidence: null,
    });
  }
}

/** Écrit plusieurs champs puis relance le recalcul des règles et du workflow (analyse d'impact). */
export async function upsertDossierFacts(
  supabase: SupabaseClient,
  dossierId: string,
  fields: Record<string, string>,
  actorId: string,
  recompute = true
): Promise<void> {
  for (const [fieldKey, value] of Object.entries(fields)) {
    await upsertDossierFact(supabase, dossierId, fieldKey, value, actorId);
  }
  if (!recompute) return;
  await evaluateRules(supabase, dossierId);
  await reconcile(supabase, dossierId);
}

export type AssocieUniqueInput = {
  civilite: "M" | "Mme";
  prenom: string;
  nom: string;
  dateNaissance: string;
  lieuNaissance: string;
  nationalite: string;
  adresse: string;
  codePostal: string;
  ville: string;
  apportEur: string;
};

/**
 * Crée ou met à jour l'associé unique (position 0) du dossier — pas de
 * liste dynamique : le périmètre initial est volontairement limité à la
 * SASU à associé unique, qui est aussi le président (voir
 * ARCHITECTURE.md). Étendre à plusieurs associés suppose une UI dédiée,
 * hors périmètre de cette phase.
 *
 * Limite assumée : contrairement à dossier_facts (voir ci-dessus),
 * `associes` n'a pas de table d'historique append-only dans le schéma
 * actuel — une modification ici n'est donc pas tracée champ par champ.
 * À ajouter si ce besoin de traçabilité est confirmé pour les associés.
 */
export async function upsertAssocieUnique(supabase: SupabaseClient, dossierId: string, input: AssocieUniqueInput, recompute = true): Promise<void> {
  const row = {
    dossier_id: dossierId,
    position: 0,
    civilite: input.civilite,
    prenom: input.prenom.trim() || null,
    nom: input.nom.trim() || null,
    date_naissance: input.dateNaissance || null,
    lieu_naissance: input.lieuNaissance.trim() || null,
    nationalite: input.nationalite.trim() || null,
    adresse: input.adresse.trim() || null,
    code_postal: input.codePostal.trim() || null,
    ville: input.ville.trim() || null,
    apport_eur: input.apportEur.trim() ? Number(input.apportEur) : null,
    est_dirigeant: true,
  };

  const { data: existing } = await supabase.from("associes").select("id").eq("dossier_id", dossierId).eq("position", 0).maybeSingle();

  if (existing) {
    await supabase.from("associes").update(row).eq("id", existing.id);
  } else {
    await supabase.from("associes").insert(row);
  }

  if (!recompute) return;
  // La cohérence capital/associé dépend aussi de ce que représente
  // l'associé (ex. coherence_identites) : on relance les mêmes
  // recalculs que pour un changement de la source de données unique.
  await evaluateRules(supabase, dossierId);
  await reconcile(supabase, dossierId);
}
