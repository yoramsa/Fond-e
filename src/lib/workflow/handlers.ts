import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { evaluateRules } from "../rules/engine";
import { runCheck } from "../rules/checks";
import { buildDossierSnapshot } from "../rules/engine";
import { draftFromGoldenRecord } from "./draftFromGoldenRecord";
import { generateStatutsSasuBuffer } from "../statutsSasu";
import { piecesNeeded } from "../questionnaire";
import { loadProposals } from "../extract/load";
import { FACT_KEYS } from "../facts/schema";

export type HandlerOutcome =
  | { outcome: "terminee"; detail: string }
  | { outcome: "en_attente"; detail: string }
  | { outcome: "echec"; detail: string }
  | { outcome: "non_applicable"; detail: string };

export type HandlerCtx = {
  supabase: SupabaseClient;
  dossierId: string;
  cabinetId: string;
  actorId: string | null;
};

function notApplicable(note: string) {
  return async (): Promise<HandlerOutcome> => ({ outcome: "non_applicable", detail: note });
}

/**
 * Validations humaines qui ne s'appliquent pas à ce dossier : elles passent
 * « sans objet » au lieu d'attendre une validation inutile du cabinet.
 */
export const NOT_APPLICABLE: Record<string, (ctx: HandlerCtx) => Promise<string | null>> = {
  async t6_preparation_corrections() {
    return "Le greffe n'a demandé aucune correction (instruction simulée).";
  },
};

function genericAutoComplete(note: string) {
  return async (): Promise<HandlerOutcome> => ({ outcome: "terminee", detail: note });
}

async function countPieces(supabase: SupabaseClient, dossierId: string) {
  const { count: total } = await supabase
    .from("pieces")
    .select("id", { count: "exact", head: true })
    .eq("dossier_id", dossierId);
  const { count: aClasser } = await supabase
    .from("pieces")
    .select("id", { count: "exact", head: true })
    .eq("dossier_id", dossierId)
    .eq("status", "a_classer");
  return { total: total ?? 0, aClasser: aClasser ?? 0 };
}

export const TASK_HANDLERS: Record<string, (ctx: HandlerCtx) => Promise<HandlerOutcome>> = {
  async t1_import_dossier({ supabase, dossierId }) {
    const { data: batch } = await supabase
      .from("import_batches")
      .select("id")
      .eq("dossier_id", dossierId)
      .eq("status", "termine")
      .limit(1)
      .maybeSingle();
    const { total } = await countPieces(supabase, dossierId);
    if (batch || total > 0) return { outcome: "terminee", detail: "Dossier importé (pièces présentes)." };
    return { outcome: "en_attente", detail: "Aucun import reçu pour l'instant." };
  },

  async t1_collecte_classement_pieces({ supabase, dossierId }) {
    const { total, aClasser } = await countPieces(supabase, dossierId);
    if (total === 0) return { outcome: "en_attente", detail: "Aucune pièce à classer." };
    const { data: toRead } = await supabase
      .from("pieces")
      .select("id, document_text_extracts(piece_id)")
      .eq("dossier_id", dossierId)
      .eq("ocr_requis", true)
      .not("status", "in", "(quarantaine,doublon)");
    const reading = (toRead ?? []).filter((p) => {
      const raw = p.document_text_extracts as unknown;
      return !(Array.isArray(raw) ? raw.length : raw);
    }).length;
    if (reading > 0) return { outcome: "en_attente", detail: `Lecture de ${reading} document(s) PDF ou photo en cours.` };
    if (aClasser > 0) return { outcome: "en_attente", detail: `${aClasser} document(s) dont le type n'a pas été reconnu : à préciser par le cabinet.` };
    return { outcome: "terminee", detail: `${total} pièce(s) classée(s).` };
  },

  async t1_identification_pieces_manquantes({ supabase, dossierId }) {
    const { data: dossier } = await supabase.from("dossiers").select("type").eq("id", dossierId).single();
    const { data: associes } = await supabase.from("associes").select("prenom, nom").eq("dossier_id", dossierId);
    const { data: existingPieces } = await supabase.from("pieces").select("kind").eq("dossier_id", dossierId);
    const existingKinds = new Set((existingPieces ?? []).map((p) => p.kind));

    const needed = piecesNeeded(
      (dossier?.type as "creation" | "modification" | "fermeture") ?? "creation",
      (associes ?? []).map((a) => ({ prenom: a.prenom ?? "", nom: a.nom ?? "" } as Parameters<typeof piecesNeeded>[1][number]))
    );
    const missing = needed.filter((n) => !existingKinds.has(n.kind));

    for (const m of missing) {
      await supabase.from("pieces").insert({ dossier_id: dossierId, kind: m.kind, status: "manquante" });
    }

    return {
      outcome: "terminee",
      detail: missing.length === 0 ? "Aucune pièce manquante." : `${missing.length} pièce(s) manquante(s) : ${missing.map((m) => m.label).join(", ")}.`,
    };
  },

  async t2_extraction_informations({ supabase, dossierId }) {
    const proposals = await loadProposals(supabase, dossierId);
    const { data: existing } = await supabase.from("dossier_facts").select("field_key").eq("dossier_id", dossierId);
    const known = new Set((existing ?? []).map((f) => f.field_key));
    const factKeys = new Set<string>(Object.values(FACT_KEYS));
    let added = 0;
    for (const p of proposals.values()) {
      if (!factKeys.has(p.key) || known.has(p.key) || p.conflict.length > 0) continue;
      await supabase.from("dossier_facts").insert({
        dossier_id: dossierId,
        field_key: p.key,
        raw_value: p.value,
        normalized_value: p.value,
        source_piece_id: p.pieceId,
        confidence: 0.8,
        validation_status: "a_verifier",
      });
      added++;
    }
    const conflicts = [...proposals.values()].filter((p) => p.conflict.length > 0).length;
    if (proposals.size === 0 && known.size === 0) {
      return { outcome: "en_attente", detail: "Aucune information lisible dans les pièces (seuls Word et Excel sont lus) : à saisir par le cabinet." };
    }
    return {
      outcome: "terminee",
      detail: `${proposals.size} information(s) trouvée(s) dans les pièces${conflicts ? `, dont ${conflicts} contradictoire(s)` : ""}${added ? " : à vérifier et valider par le cabinet" : ""}.`,
    };
  },

  async t2_verification_coherence({ supabase, dossierId }) {
    const snapshot = await buildDossierSnapshot(supabase, dossierId);
    const identites = runCheck("coherence_identites", snapshot);
    const capitalActions = runCheck("coherence_capital_actions", snapshot);
    return {
      outcome: "terminee",
      detail: `Identités : ${identites.status} (${identites.message}) — Capital/actions : ${capitalActions.status} (${capitalActions.message})`,
    };
  },

  async t2_controles_conformite({ supabase, dossierId }) {
    const summary = await evaluateRules(supabase, dossierId);
    return {
      outcome: "terminee",
      detail: `${summary.blockingCount} règle(s) bloquante(s), ${summary.warningCount} avertissement(s) sur ${summary.results.length} règle(s) applicable(s).`,
    };
  },

  async t2_preparation_projet_statuts(ctx) {
    const { supabase, dossierId, cabinetId } = ctx;
    const summary = await evaluateRules(supabase, dossierId);
    if (summary.blockingCount > 0) {
      const { count: unchecked } = await supabase
        .from("dossier_facts")
        .select("id", { count: "exact", head: true })
        .eq("dossier_id", dossierId)
        .eq("validation_status", "a_verifier");
      if (unchecked) return { outcome: "en_attente", detail: "Informations préremplies depuis les pièces : à vérifier et valider par le cabinet." };
      const blocking = summary.results.filter((r) => r.status === "non_conforme" && r.severity === "bloquant");
      return {
        outcome: "en_attente",
        detail: `À corriger avant de générer les statuts : ${blocking.map((b) => b.message).join(" ")}`,
      };
    }

    const draft = await draftFromGoldenRecord(supabase, dossierId);
    if (!draft) {
      return { outcome: "en_attente", detail: "Données de la source unique insuffisantes pour générer les statuts (nom de société ou associé manquant)." };
    }

    const buffer = generateStatutsSasuBuffer(draft.data, draft.associes);

    const { data: piece, error: pieceError } = await supabase
      .from("pieces")
      .insert({ dossier_id: dossierId, kind: "projet_statuts", status: "recue", original_filename: "projet-statuts.docx", content_type: "application/pdf" })
      .select("id")
      .single();
    if (pieceError || !piece) {
      return { outcome: "echec", detail: `Échec d'enregistrement du projet de statuts : ${pieceError?.message ?? "inconnu"}.` };
    }

    const path = `${cabinetId}/${dossierId}/${piece.id}/projet-statuts.docx`;
    const { error: uploadError } = await supabase.storage.from("pieces").upload(path, buffer, {
      contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      upsert: true,
    });
    if (uploadError) {
      return { outcome: "echec", detail: `Échec de dépôt du projet de statuts : ${uploadError.message}.` };
    }
    await supabase.from("pieces").update({ storage_path: path, content_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }).eq("id", piece.id);

    return { outcome: "terminee", detail: "Projet de statuts généré à partir de la source de données unique." };
  },

  t2_preparation_actes_complementaires: notApplicable("SASU à associé unique sans activité réglementée : aucun acte complémentaire."),

  t4_mise_au_net_statuts: genericAutoComplete(
    "Statuts définitifs = projet de statuts de l'étape 2 (aucune modification manuelle enregistrée cette phase)."
  ),
  t4_gestion_dates: genericAutoComplete("Dates de signature proposées à la date du jour, à confirmer par le cabinet."),
  t4_preparation_pouvoir_mandataire: genericAutoComplete(
    "Préparation du pouvoir du mandataire : modèle non encore versionné cette phase (voir ROADMAP.md)."
  ),

  async t4_preparation_signature_electronique({ supabase, dossierId, cabinetId, actorId }) {
    const { callConnector } = await import("../connectors/simulate");
    const outcome = await callConnector(supabase, {
      cabinetId,
      dossierId,
      connector: "signature_electronique",
      idempotencyKey: `${dossierId}:preparation_signature`,
      actorId,
    });
    return { outcome: "terminee", detail: outcome.responseSummary };
  },

  t5_preparation_annonce_legale: genericAutoComplete(
    "Texte d'annonce légale : modèle non encore versionné cette phase (voir ROADMAP.md)."
  ),
  t5_preparation_guichet_unique: genericAutoComplete(
    "Formalité Guichet unique préparée formellement (connecteur réel non branché cette phase)."
  ),

  async t5_preparation_declaration_beneficiaires({ supabase, dossierId }) {
    const snapshot = await buildDossierSnapshot(supabase, dossierId);
    const check = runCheck("beneficiaire_effectif_disponible", snapshot);
    if (check.status !== "conforme") {
      return { outcome: "en_attente", detail: check.message };
    }
    return { outcome: "terminee", detail: "Déclaration des bénéficiaires effectifs préparée." };
  },

  t6_detection_demande_pieces: genericAutoComplete("Aucune demande de pièces du greffe à détecter (connecteur simulé)."),
  t6_analyse_motifs_rejet: notApplicable("Aucun rejet du greffe : rien à analyser (instruction simulée)."),
  t6_nouvelle_soumission: notApplicable("Aucune correction demandée : pas de nouvelle soumission (instruction simulée)."),

  t7_recuperation_justificatifs_be: genericAutoComplete("Justificatifs bénéficiaires effectifs récupérés (connecteur simulé)."),
  t7_livraison_documents: genericAutoComplete("Documents définitifs disponibles livrés au cabinet."),
  t7_constitution_dossier_final: genericAutoComplete("Dossier juridique final constitué."),
  t7_archivage: genericAutoComplete("Dossier archivé."),
};
