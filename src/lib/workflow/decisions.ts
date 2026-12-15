/**
 * Logique de décision du moteur de workflow, séparée de tout accès base
 * pour rester testable sans dépendance (tests/unit/workflow-decisions.test.ts).
 * lib/workflow/engine.ts applique ces décisions aux données réelles.
 */

export type TaskKind = "auto" | "validation_humaine" | "attente_externe";
export type TaskStatus = "a_faire" | "en_cours" | "bloquee" | "terminee" | "echec";
export type WorkflowMode = "assiste" | "autonome";

/** Une tâche est prête quand toutes ses dépendances sont "terminee". */
export function isReady(dependsOn: string[], statusByCode: Record<string, TaskStatus | undefined>): boolean {
  return dependsOn.every((code) => statusByCode[code] === "terminee");
}

export type NextAction =
  | { action: "none" } // pas prête, ou déjà dans un état terminal
  | { action: "mark_blocked" } // prête, en attente d'un déclenchement (validation humaine, ou auto/externe en mode assisté)
  | { action: "execute" }; // prête, à exécuter maintenant (mode autonome, ou déclenchement manuel explicite)

/**
 * Décide quoi faire d'une tâche "prête" (dépendances satisfaites), selon
 * son type et le mode du dossier. N'est jamais appelée pour une tâche
 * dont les dépendances ne sont pas satisfaites (le moteur filtre avant).
 */
export function decideReadyTask(kind: TaskKind, mode: WorkflowMode, currentStatus: TaskStatus): NextAction {
  if (currentStatus === "terminee" || currentStatus === "en_cours") return { action: "none" };

  if (kind === "validation_humaine") {
    // Jamais exécutée automatiquement, quel que soit le mode : seule une
    // validation humaine explicite (completeHumanValidation) la termine.
    return currentStatus === "bloquee" ? { action: "none" } : { action: "mark_blocked" };
  }

  // auto / attente_externe
  if (mode === "autonome") return { action: "execute" };
  // assisté : prête, mais attend un déclenchement manuel (runTask)
  return currentStatus === "bloquee" ? { action: "none" } : { action: "mark_blocked" };
}

/** Statut agrégé d'une étape à partir du statut de ses tâches. */
export function aggregateStepStatus(taskStatuses: TaskStatus[]): "a_faire" | "en_cours" | "bloquee" | "terminee" {
  if (taskStatuses.length === 0) return "a_faire";
  if (taskStatuses.every((s) => s === "terminee")) return "terminee";
  if (taskStatuses.some((s) => s === "bloquee" || s === "echec")) return "bloquee";
  if (taskStatuses.some((s) => s === "terminee" || s === "en_cours")) return "en_cours";
  return "a_faire";
}
