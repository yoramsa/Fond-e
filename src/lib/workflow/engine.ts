import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isReady, decideReadyTask, aggregateStepStatus, type TaskKind, type TaskStatus, type WorkflowMode } from "./decisions";
import { TASK_HANDLERS, NOT_APPLICABLE } from "./handlers";
import { callConnector } from "../connectors/simulate";
import type { ConnectorName } from "../connectors/types";
import { createAdminClient } from "../supabase/admin";

const DEFAULT_WORKFLOW_CODE = "creation_sasu";

type TaskDefRow = {
  id: string;
  code: string;
  kind: TaskKind;
  depends_on: string[];
  connector: ConnectorName | null;
  workflow_step_definition_id: string;
};

/** Crée l'instance de workflow pour un dossier s'il n'en a pas encore (idempotent). */
export async function ensureWorkflowInstantiated(supabase: SupabaseClient, dossierId: string): Promise<void> {
  const { data: dossier } = await supabase.from("dossiers").select("workflow_definition_id").eq("id", dossierId).single();
  if (dossier?.workflow_definition_id) return;

  const { data: def } = await supabase
    .from("workflow_definitions")
    .select("id")
    .eq("code", DEFAULT_WORKFLOW_CODE)
    .eq("active", true)
    .single();
  if (!def) throw new Error(`Aucune définition de workflow active pour "${DEFAULT_WORKFLOW_CODE}".`);

  const { data: steps } = await supabase
    .from("workflow_step_definitions")
    .select("id")
    .eq("workflow_definition_id", def.id)
    .order("position");

  // Création en deux requêtes groupées (au lieu d'une par étape et par tâche).
  const stepIds = (steps ?? []).map((st) => st.id);
  const { data: created } = await supabase
    .from("dossier_workflow_steps")
    .upsert(
      stepIds.map((id) => ({ dossier_id: dossierId, workflow_step_definition_id: id })),
      { onConflict: "dossier_id,workflow_step_definition_id" }
    )
    .select("id, workflow_step_definition_id");
  const stepByDef = new Map((created ?? []).map((r) => [r.workflow_step_definition_id as string, r.id as string]));
  const { data: taskDefs } = await supabase
    .from("workflow_task_definitions")
    .select("id, workflow_step_definition_id")
    .in("workflow_step_definition_id", stepIds);
  await supabase.from("dossier_tasks").upsert(
    (taskDefs ?? []).map((t) => ({
      dossier_id: dossierId,
      dossier_workflow_step_id: stepByDef.get(t.workflow_step_definition_id as string)!,
      workflow_task_definition_id: t.id,
    })),
    { onConflict: "dossier_id,workflow_task_definition_id", ignoreDuplicates: true }
  );
  // Marqué en dernier : un échec en cours de route sera repris au prochain appel.
  await supabase.from("dossiers").update({ workflow_definition_id: def.id }).eq("id", dossierId);
}

async function loadTaskGraph(supabase: SupabaseClient, dossierId: string) {
  const { data: dossier } = await supabase.from("dossiers").select("workflow_mode, cabinet_id").eq("id", dossierId).single();
  const mode = (dossier?.workflow_mode as WorkflowMode) ?? "assiste";
  const cabinetId = dossier!.cabinet_id as string;

  // abortSignal() dédiée (et non partagée) : sans elle, Next.js mémoïse les
  // requêtes fetch GET identiques au sein d'une même passe de rendu serveur
  // (voir node_modules/next/dist/docs/.../fetch.md#memoization), ce qui fait
  // relire à chaque itération de reconcile() l'état d'AVANT ses propres
  // écritures — boucle qui ne voit jamais la tâche passer à "bloquee" et
  // consigne le même événement en double jusqu'à maxIterations.
  const { data: rows } = await supabase
    .from("dossier_tasks")
    .select(
      "id, status, dossier_workflow_step_id, workflow_task_definitions!inner(id, code, kind, depends_on, connector, workflow_step_definition_id)"
    )
    .eq("dossier_id", dossierId)
    .abortSignal(new AbortController().signal);

  type Row = {
    id: string;
    status: TaskStatus;
    dossier_workflow_step_id: string;
    workflow_task_definitions: TaskDefRow;
  };

  const tasks = (rows ?? []) as unknown as Row[];
  const statusByCode: Record<string, TaskStatus> = {};
  for (const t of tasks) statusByCode[t.workflow_task_definitions.code] = t.status;

  return { mode, cabinetId, tasks, statusByCode };
}

async function recomputeStepStatuses(supabase: SupabaseClient, dossierId: string) {
  // Même raison qu'au-dessus : éviter la mémoïsation fetch de Next.js sur des
  // lectures censées refléter les écritures faites plus haut dans ce même
  // appel à reconcile().
  const [{ data: steps }, { data: tasks }] = await Promise.all([
    supabase.from("dossier_workflow_steps").select("id, status").eq("dossier_id", dossierId).abortSignal(new AbortController().signal),
    supabase.from("dossier_tasks").select("status, dossier_workflow_step_id").eq("dossier_id", dossierId).abortSignal(new AbortController().signal),
  ]);
  for (const step of steps ?? []) {
    const newStatus = aggregateStepStatus(
      (tasks ?? []).filter((t) => t.dossier_workflow_step_id === step.id).map((t) => t.status as TaskStatus)
    );
    if (newStatus !== step.status) {
      const patch: Record<string, unknown> = { status: newStatus };
      if (newStatus === "en_cours" || newStatus === "bloquee") patch.started_at = new Date().toISOString();
      if (newStatus === "terminee") patch.completed_at = new Date().toISOString();
      await supabase.from("dossier_workflow_steps").update(patch).eq("id", step.id);
    }
  }
}

/** Vrai si le dernier événement de la tâche dit déjà la même chose : une nouvelle tentative sans effet ne le répète pas. */
async function isSameAsLastEvent(supabase: SupabaseClient, dossierTaskId: string, status: TaskStatus, detail: string): Promise<boolean> {
  const { data } = await supabase
    .from("workflow_events")
    .select("detail, to_status")
    .eq("dossier_task_id", dossierTaskId)
    .order("created_at", { ascending: false })
    .limit(1)
    .abortSignal(new AbortController().signal)
    .maybeSingle();
  return data?.to_status === status && data.detail === detail;
}

/**
 * workflow_events est en ajout seul et réservé au rôle de service
 * (migration 0006 : aucune politique insert pour "authenticated"), à
 * l'image de dossier_log/piece_access_log. Le client passé en paramètre
 * au reste du moteur reste celui de la session (RLS appliquée pour
 * toutes les autres lectures/écritures) ; seul cet append d'audit, qui
 * n'intervient qu'après qu'une opération déjà autorisée a réussi, passe
 * par le client de service.
 */
async function writeEvent(
  _supabase: SupabaseClient,
  dossierId: string,
  dossierTaskId: string | null,
  taskCode: string,
  fromStatus: TaskStatus | null,
  toStatus: TaskStatus,
  actor: "system" | "user" | "client" | "connector",
  actorId: string | null,
  detail: string
) {
  const admin = createAdminClient();
  await admin.from("workflow_events").insert({
    dossier_id: dossierId,
    dossier_task_id: dossierTaskId,
    task_code: taskCode,
    from_status: fromStatus,
    to_status: toStatus,
    actor,
    actor_id: actorId,
    detail,
  });
}

async function executeTask(
  supabase: SupabaseClient,
  dossierId: string,
  cabinetId: string,
  taskRow: { id: string; status: TaskStatus; def: TaskDefRow },
  actor: "system" | "user" | "connector",
  actorId: string | null
): Promise<TaskStatus> {
  const { id, status: fromStatus, def } = taskRow;

  // Idempotence / reprise après interruption : une tâche déjà en cours
  // ne doit pas être relancée en double par un second appel concurrent.
  await supabase.from("dossier_tasks").update({ status: "en_cours", started_at: new Date().toISOString() }).eq("id", id).eq("status", fromStatus);

  try {
    let outcome: { outcome: "terminee" | "en_attente" | "echec" | "non_applicable"; detail: string };

    const handler = TASK_HANDLERS[def.code];
    if (handler) {
      outcome = await handler({ supabase, dossierId, cabinetId, actorId });
    } else if (def.kind === "attente_externe" && def.connector) {
      const result = await callConnector(supabase, {
        cabinetId,
        dossierId,
        connector: def.connector,
        idempotencyKey: `${dossierId}:${def.code}`,
        actorId,
      });
      outcome = { outcome: result.status === "succes" ? "terminee" : "echec", detail: result.responseSummary };
    } else {
      outcome = { outcome: "terminee", detail: "Aucune action spécifique requise pour cette tâche." };
    }

    const toStatus: TaskStatus =
      outcome.outcome === "terminee" ? "terminee" : outcome.outcome === "non_applicable" ? "non_applicable" : outcome.outcome === "echec" ? "echec" : "bloquee";
    const patch: Record<string, unknown> = { status: toStatus };
    if (toStatus === "terminee") patch.completed_at = new Date().toISOString();
    if (toStatus === "echec") patch.last_error = outcome.detail;

    await supabase.from("dossier_tasks").update(patch).eq("id", id);
    const unchanged = fromStatus === toStatus && toStatus !== "terminee" && (await isSameAsLastEvent(supabase, id, toStatus, outcome.detail));
    if (!unchanged) {
      await writeEvent(supabase, dossierId, id, def.code, "en_cours", toStatus, def.connector && outcome.outcome === "terminee" ? "connector" : actor, actorId, outcome.detail);
    }
    return toStatus;
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Erreur inconnue";
    await supabase.from("dossier_tasks").update({ status: "echec", last_error: detail }).eq("id", id);
    // Même erreur qu'au dernier essai : on ne remplit pas l'historique de doublons.
    if (!(fromStatus === "echec" && (await isSameAsLastEvent(supabase, id, "echec", detail)))) {
      await writeEvent(supabase, dossierId, id, def.code, "en_cours", "echec", actor, actorId, detail);
    }
    return "echec";
  }
}

/**
 * Réconciliation : fait avancer toutes les tâches prêtes d'un dossier
 * selon son mode (assisté/autonome). Appelée à chaque chargement du
 * tableau de bord ou de la vue dossier — c'est ce qui permet la reprise
 * après interruption sans worker de fond permanent (voir ARCHITECTURE.md §4).
 */
export async function reconcile(supabase: SupabaseClient, dossierId: string, maxIterations = 40): Promise<void> {
  await ensureWorkflowInstantiated(supabase, dossierId);

  // Une tâche n'est tentée qu'une fois par passe : une tâche qui reste en
  // attente ne doit pas être relancée en boucle pendant le même affichage.
  const attempted = new Set<string>();

  for (let i = 0; i < maxIterations; i++) {
    const { mode, cabinetId, tasks, statusByCode } = await loadTaskGraph(supabase, dossierId);

    let changed = false;

    for (const t of tasks) {
      const def = t.workflow_task_definitions;
      const ready = isReady(def.depends_on ?? [], statusByCode);
      if (!ready) continue;

      const decision = decideReadyTask(def.kind, mode, t.status);
      if (decision.action === "none") continue;

      const notApplicable = NOT_APPLICABLE[def.code] && decision.action === "mark_blocked" ? await NOT_APPLICABLE[def.code]({ supabase, dossierId, cabinetId, actorId: null }) : null;
      if (notApplicable) {
        await supabase.from("dossier_tasks").update({ status: "non_applicable", completed_at: new Date().toISOString() }).eq("id", t.id);
        await writeEvent(supabase, dossierId, t.id, def.code, t.status, "non_applicable", "system", null, notApplicable);
        changed = true;
      } else if (decision.action === "mark_blocked") {
        await supabase.from("dossier_tasks").update({ status: "bloquee" }).eq("id", t.id);
        await writeEvent(supabase, dossierId, t.id, def.code, t.status, "bloquee", "system", null, "Prête, en attente d'un déclenchement.");
        changed = true;
      } else if (decision.action === "execute" && !attempted.has(t.id)) {
        attempted.add(t.id);
        const toStatus = await executeTask(supabase, dossierId, cabinetId, { id: t.id, status: t.status, def }, "system", null);
        if (toStatus !== t.status) changed = true;
      }
    }

    await recomputeStepStatuses(supabase, dossierId);
    if (!changed) break;
  }
}

/** Déclenchement manuel explicite d'une tâche (mode assisté, ou reprise ciblée). */
export async function runTask(supabase: SupabaseClient, dossierId: string, dossierTaskId: string, actorId: string): Promise<TaskStatus> {
  const { tasks, statusByCode, cabinetId } = await loadTaskGraph(supabase, dossierId);
  const t = tasks.find((x) => x.id === dossierTaskId);
  if (!t) throw new Error("Tâche introuvable pour ce dossier.");
  const def = t.workflow_task_definitions;

  if (def.kind === "validation_humaine") {
    throw new Error("Cette tâche nécessite une validation humaine explicite (completeHumanValidation), pas un simple déclenchement.");
  }
  if (!isReady(def.depends_on ?? [], statusByCode)) {
    throw new Error("Les dépendances de cette tâche ne sont pas encore satisfaites.");
  }
  if (t.status === "terminee" || t.status === "non_applicable" || t.status === "en_cours") return t.status; // déjà fait / déjà en cours : idempotent

  const status = await executeTask(supabase, dossierId, cabinetId, { id: t.id, status: t.status, def }, "user", actorId);
  await recomputeStepStatuses(supabase, dossierId);
  return status;
}

/** Validation (ou rejet) explicite d'une tâche de type validation_humaine. */
export async function completeHumanValidation(
  supabase: SupabaseClient,
  dossierId: string,
  dossierTaskId: string,
  actorId: string,
  approved: boolean,
  note?: string
): Promise<void> {
  const { tasks, statusByCode } = await loadTaskGraph(supabase, dossierId);
  const t = tasks.find((x) => x.id === dossierTaskId);
  if (!t) throw new Error("Tâche introuvable pour ce dossier.");
  const def = t.workflow_task_definitions;
  if (def.kind !== "validation_humaine") throw new Error("Cette tâche n'est pas une validation humaine.");
  if (t.status === "terminee") return;
  if (!isReady(def.depends_on ?? [], statusByCode)) throw new Error("Les dépendances de cette tâche ne sont pas encore satisfaites.");

  if (approved) {
    await supabase.from("dossier_tasks").update({ status: "terminee", completed_at: new Date().toISOString() }).eq("id", t.id);
    await writeEvent(supabase, dossierId, t.id, def.code, t.status, "terminee", "user", actorId, note ?? "Validée par le cabinet.");
  } else {
    await writeEvent(supabase, dossierId, t.id, def.code, t.status, "bloquee", "user", actorId, note ?? "Rejetée par le cabinet, à corriger.");
  }
  await recomputeStepStatuses(supabase, dossierId);
}
