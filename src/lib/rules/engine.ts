import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CHECKS, runCheck, type DossierSnapshot, type RuleStatus } from "./checks";
import { FACT_KEYS } from "../facts/schema";

type FactsMap = Record<string, string | null>;

async function loadValidatedFacts(supabase: SupabaseClient, dossierId: string): Promise<FactsMap> {
  const { data } = await supabase
    .from("dossier_facts")
    .select("field_key, normalized_value, raw_value, validation_status")
    .eq("dossier_id", dossierId);

  const map: FactsMap = {};
  for (const row of data ?? []) {
    if (row.validation_status !== "valide") continue;
    map[row.field_key] = row.normalized_value ?? row.raw_value ?? null;
  }
  return map;
}

function toNumberOrNull(v: string | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Date de complétion d'une tâche du workflow, par son code, ou null si non terminée. */
async function taskCompletedAt(supabase: SupabaseClient, dossierId: string, taskCode: string): Promise<Date | null> {
  const { data } = await supabase
    .from("dossier_tasks")
    .select("completed_at, workflow_task_definitions!inner(code)")
    .eq("dossier_id", dossierId)
    .eq("workflow_task_definitions.code", taskCode)
    .eq("status", "terminee")
    .maybeSingle();
  const completedAt = (data as { completed_at?: string | null } | null)?.completed_at;
  return completedAt ? new Date(completedAt) : null;
}

export async function buildDossierSnapshot(supabase: SupabaseClient, dossierId: string): Promise<DossierSnapshot> {
  const [{ data: dossier }, { data: associesRows }, { data: piecesRows }, facts] = await Promise.all([
    supabase.from("dossiers").select("forme").eq("id", dossierId).single(),
    supabase.from("associes").select("prenom, nom, apport_eur, est_dirigeant").eq("dossier_id", dossierId),
    supabase.from("pieces").select("kind, status").eq("dossier_id", dossierId),
    loadValidatedFacts(supabase, dossierId),
  ]);

  const [statutsSignesLe, annonceLegalePublieeLe, attestationParutionObtenueLe, depotEffectueLe] = await Promise.all([
    taskCompletedAt(supabase, dossierId, "t4_controle_signatures"),
    taskCompletedAt(supabase, dossierId, "t5_publication_annonce"),
    taskCompletedAt(supabase, dossierId, "t5_recuperation_attestation_parution"),
    taskCompletedAt(supabase, dossierId, "t5_transmission_dossier"),
  ]);

  return {
    forme: (dossier?.forme as DossierSnapshot["forme"]) ?? null,
    associes: (associesRows ?? []).map((a) => ({
      prenom: a.prenom ?? "",
      nom: a.nom ?? "",
      apportEur: Number(a.apport_eur) || 0,
      estDirigeant: !!a.est_dirigeant,
    })),
    capitalTotalEur: toNumberOrNull(facts[FACT_KEYS.CAPITAL_MONTANT]),
    capitalLibereEur: toNumberOrNull(facts[FACT_KEYS.CAPITAL_LIBERE]),
    nombreActions: toNumberOrNull(facts[FACT_KEYS.CAPITAL_NOMBRE_ACTIONS]),
    valeurNominaleEur: toNumberOrNull(facts[FACT_KEYS.CAPITAL_VALEUR_NOMINALE]),
    presidentNomDeclare: facts[FACT_KEYS.PRESIDENT_NOM] ?? null,
    pieces: (piecesRows ?? []).map((p) => ({ kind: p.kind as string, status: p.status as DossierSnapshot["pieces"][number]["status"] })),
    statutsSignesLe,
    annonceLegalePublieeLe,
    attestationParutionObtenueLe,
    depotEffectueLe,
    beneficiaireEffectifInfosDisponibles: facts[FACT_KEYS.BENEFICIAIRE_EFFECTIF_INFOS] === "oui",
  };
}

export type RuleEvaluationSummary = {
  blockingCount: number;
  warningCount: number;
  results: { ruleCode: string; severity: string; status: RuleStatus; message: string }[];
};

/**
 * Réévalue toutes les règles applicables à un dossier et enregistre le
 * résultat (dossier_rule_results). Appelée après toute modification d'un
 * dossier_fact validé, et par la tâche "Contrôles de conformité" (étape 2).
 */
export async function evaluateRules(supabase: SupabaseClient, dossierId: string): Promise<RuleEvaluationSummary> {
  const snapshot = await buildDossierSnapshot(supabase, dossierId);

  const { data: rules } = await supabase
    .from("legal_rules")
    .select("id, code, severity, check_key, applies_to")
    .eq("active", true);

  const applicable = (rules ?? []).filter(
    (r) => !snapshot.forme || (r.applies_to as string[]).includes(snapshot.forme)
  );

  const summary: RuleEvaluationSummary = { blockingCount: 0, warningCount: 0, results: [] };

  for (const rule of applicable) {
    const outcome = runCheck(rule.check_key as string, snapshot);
    await supabase.from("dossier_rule_results").upsert(
      {
        dossier_id: dossierId,
        legal_rule_id: rule.id,
        status: outcome.status,
        message: outcome.message,
        evaluated_at: new Date().toISOString(),
      },
      { onConflict: "dossier_id,legal_rule_id" }
    );

    summary.results.push({ ruleCode: rule.code as string, severity: rule.severity as string, ...outcome });
    if (outcome.status === "non_conforme" && rule.severity === "bloquant") summary.blockingCount++;
    if (outcome.status === "non_conforme" && rule.severity === "avertissement") summary.warningCount++;
  }

  return summary;
}

export { CHECKS };
