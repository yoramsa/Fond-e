import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { reconcile } from "./engine";

export type DossierBoardCategory =
  | "avance_automatiquement"
  | "attente_client"
  | "a_valider"
  | "en_instruction"
  | "a_regulariser"
  | "termine"
  | "actif_sans_action";

export type DossierBoardRow = {
  id: string;
  ref: string;
  societeNom: string | null;
  forme: string | null;
  workflowMode: "assiste" | "autonome";
  category: DossierBoardCategory;
  currentStepTitle: string | null;
  nextActionLabel: string | null;
};

export type DashboardSummary = {
  rows: DossierBoardRow[];
  counts: Record<DossierBoardCategory, number> & { actifs: number };
};

const EMPTY_COUNTS: DashboardSummary["counts"] = {
  avance_automatiquement: 0,
  attente_client: 0,
  a_valider: 0,
  en_instruction: 0,
  a_regulariser: 0,
  termine: 0,
  actif_sans_action: 0,
  actifs: 0,
};

/**
 * Construit le tableau de bord du cabinet (section 11 du cahier des
 * charges) à partir de vrais événements du moteur de workflow — jamais
 * de pourcentage ou d'activité simulés. Fait d'abord avancer chaque
 * dossier actif (reconcile) pour que l'affichage reflète l'état réel,
 * y compris après une interruption (navigateur fermé, etc.).
 */
export async function getDashboardSummary(supabase: SupabaseClient, cabinetId: string): Promise<DashboardSummary> {
  const { data: dossiers } = await supabase
    .from("dossiers")
    .select("id, ref, societe_nom, forme, workflow_mode, submitted_at")
    .eq("cabinet_id", cabinetId)
    .not("submitted_at", "is", null)
    .order("created_at", { ascending: false });

  const activeDossiers = dossiers ?? [];
  if (activeDossiers.length === 0) return { rows: [], counts: EMPTY_COUNTS };

  await Promise.all(activeDossiers.map((d) => reconcile(supabase, d.id)));

  const ids = activeDossiers.map((d) => d.id);

  const { data: stepsRaw } = await supabase
    .from("dossier_workflow_steps")
    .select("dossier_id, status, workflow_step_definitions!inner(position, title)")
    .in("dossier_id", ids);

  const { data: tasksRaw } = await supabase
    .from("dossier_tasks")
    .select("dossier_id, status, workflow_task_definitions!inner(kind, title, code)")
    .in("dossier_id", ids);

  const { data: missingPiecesRaw } = await supabase
    .from("pieces")
    .select("dossier_id")
    .in("dossier_id", ids)
    .eq("status", "manquante");

  type StepRow = { dossier_id: string; status: string; workflow_step_definitions: { position: number; title: string } };
  type TaskRow = { dossier_id: string; status: string; workflow_task_definitions: { kind: string; title: string; code: string } };

  const stepsByDossier = new Map<string, StepRow[]>();
  for (const s of (stepsRaw ?? []) as unknown as StepRow[]) {
    const list = stepsByDossier.get(s.dossier_id) ?? [];
    list.push(s);
    stepsByDossier.set(s.dossier_id, list);
  }

  const tasksByDossier = new Map<string, TaskRow[]>();
  for (const t of (tasksRaw ?? []) as unknown as TaskRow[]) {
    const list = tasksByDossier.get(t.dossier_id) ?? [];
    list.push(t);
    tasksByDossier.set(t.dossier_id, list);
  }

  const missingCountByDossier = new Map<string, number>();
  for (const p of missingPiecesRaw ?? []) {
    missingCountByDossier.set(p.dossier_id, (missingCountByDossier.get(p.dossier_id) ?? 0) + 1);
  }

  const counts: DashboardSummary["counts"] = { ...EMPTY_COUNTS };
  const rows: DossierBoardRow[] = activeDossiers.map((d) => {
    const steps = (stepsByDossier.get(d.id) ?? []).sort((a, b) => a.workflow_step_definitions.position - b.workflow_step_definitions.position);
    const tasks = tasksByDossier.get(d.id) ?? [];

    const allTerminee = steps.length > 0 && steps.every((s) => s.status === "terminee");
    const pendingValidation = tasks.find((t) => t.workflow_task_definitions.kind === "validation_humaine" && t.status === "bloquee");
    const regularisation = tasks.find((t) => t.workflow_task_definitions.code === "t6_preparation_corrections" && t.status === "bloquee");
    const instructionStep = steps.find((s) => s.workflow_step_definitions.title === "Instruction et régularisation");
    const missingPieces = missingCountByDossier.get(d.id) ?? 0;

    const currentStep = steps.find((s) => s.status === "en_cours" || s.status === "bloquee") ?? steps.find((s) => s.status !== "terminee");
    const nextTask = tasks.find((t) => t.status === "bloquee");

    let category: DossierBoardCategory;
    if (allTerminee) category = "termine";
    else if (regularisation) category = "a_regulariser";
    else if (pendingValidation) category = "a_valider";
    else if (instructionStep && (instructionStep.status === "en_cours" || instructionStep.status === "bloquee")) category = "en_instruction";
    else if (missingPieces > 0) category = "attente_client";
    else if (d.workflow_mode === "autonome") category = "avance_automatiquement";
    else category = "actif_sans_action";

    counts[category]++;
    if (category !== "termine") counts.actifs++;

    return {
      id: d.id,
      ref: d.ref,
      societeNom: d.societe_nom,
      forme: d.forme,
      workflowMode: d.workflow_mode,
      category,
      currentStepTitle: currentStep?.workflow_step_definitions.title ?? null,
      nextActionLabel: nextTask?.workflow_task_definitions.title ?? null,
    };
  });

  return { rows, counts };
}
