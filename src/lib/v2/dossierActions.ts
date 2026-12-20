import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { reconcile } from "@/lib/workflow/engine";
import { documentStates } from "@/lib/import/analyze";
import { resolveDossierFields } from "@/lib/extract/dossierFields";
import { findIssues } from "@/lib/extract/issues";
import { missingDocuments, nextStepOf, type TaskView, type StepView } from "@/lib/workflow/view";
import { present } from "@/lib/workflow/presentation";
import type { TaskKind, TaskStatus, WorkflowMode } from "@/lib/workflow/decisions";
import { buildActions, type ActionItem } from "./buildActions";

export type DossierActions = {
  dossier: { id: string; ref: string; name: string };
  actions: ActionItem[];
  analysing: boolean;
  readCount: number;
  docCount: number;
  foundCount: number;
};

export async function getDossierActions(supabase: SupabaseClient, id: string, opts: { reconcile?: boolean } = {}): Promise<DossierActions | null> {
  if (opts.reconcile !== false) await reconcile(supabase, id);
  const states = await documentStates(supabase, id);
  const analysing = states.some((d) => d.state === "en_attente");

  const [resolved, { data: pieces }, { data: ruleRows }, { data: steps }, { data: tasks }, { data: events }, { data: dossier }] = await Promise.all([
    resolveDossierFields(supabase, id),
    supabase.from("pieces").select("id, kind, status, original_filename, quarantine_reason").eq("dossier_id", id).order("created_at"),
    supabase.from("dossier_rule_results").select("status, message, legal_rules!inner(code, description)").eq("dossier_id", id),
    supabase.from("dossier_workflow_steps").select("id, status, workflow_step_definitions!inner(position, title)").eq("dossier_id", id),
    supabase.from("dossier_tasks").select("id, status, dossier_workflow_step_id, workflow_task_definitions!inner(code, title, kind, position)").eq("dossier_id", id),
    supabase.from("workflow_events").select("task_code, detail").eq("dossier_id", id).order("created_at", { ascending: false }).limit(60),
    supabase.from("dossiers").select("workflow_mode, ref, societe_nom").eq("id", id).maybeSingle(),
  ]);
  if (!resolved || !dossier) return null;

  const rules = (ruleRows ?? []).map((r) => {
    const rule = r.legal_rules as unknown as { code: string; description: string };
    return { code: rule.code, description: rule.description, status: r.status as string, message: r.message as string | null };
  });
  type StepRow = { id: string; status: string; workflow_step_definitions: { position: number; title: string } };
  type TaskRow = { id: string; status: TaskStatus; dossier_workflow_step_id: string; workflow_task_definitions: { code: string; title: string; kind: TaskKind; position: number } };
  const stepViews: StepView[] = ((steps ?? []) as unknown as StepRow[]).map((s) => ({ id: s.id, status: s.status, position: s.workflow_step_definitions.position, title: s.workflow_step_definitions.title }));
  const taskRows = (tasks ?? []) as unknown as TaskRow[];
  const taskViews: TaskView[] = taskRows.map((t) => ({
    id: t.id,
    stepId: t.dossier_workflow_step_id,
    status: t.status,
    code: t.workflow_task_definitions.code,
    title: t.workflow_task_definitions.title,
    kind: t.workflow_task_definitions.kind,
    position: t.workflow_task_definitions.position,
    detail: (events ?? []).find((e) => e.task_code === t.workflow_task_definitions.code)?.detail ?? null,
  }));
  const next = nextStepOf(stepViews, taskViews, dossier.workflow_mode as WorkflowMode);
  const mission = taskViews.find((t) => t.code === "t1_verif_lettre_mission" && t.status === "bloquee");

  const all = pieces ?? [];
  const issues = findIssues(resolved.fields, rules);
  const actions = buildActions({
    fields: resolved.fields,
    issues,
    unreadable: all.filter((p) => p.status === "illisible").map((p) => ({ id: p.id, filename: p.original_filename ?? p.kind, reason: p.quarantine_reason })),
    missingDocs: missingDocuments(all),
    missionPendingTaskId: mission?.id ?? null,
    next: next ? { taskId: next.taskId, title: next.title, need: next.need, detail: next.detail, todo: present(next.code).todo } : null,
    analysing,
  });

  return {
    dossier: { id, ref: dossier.ref, name: dossier.societe_nom || "Société en cours d'identification" },
    actions,
    analysing,
    readCount: states.filter((s) => s.state === "lu").length,
    docCount: states.length,
    foundCount: resolved.fields.filter((f) => f.origin !== "vide" && !f.conflict).length,
  };
}
