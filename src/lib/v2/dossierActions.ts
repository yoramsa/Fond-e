import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { reconcile } from "@/lib/workflow/engine";
import { documentStates, isReading } from "@/lib/import/analyze";
import { resolveDossierFields } from "@/lib/extract/dossierFields";
import { findIssues } from "@/lib/extract/issues";
import { missingDocuments, nextStepOf, type TaskView, type StepView } from "@/lib/workflow/view";
import { present } from "@/lib/workflow/presentation";
import type { TaskKind, TaskStatus, WorkflowMode } from "@/lib/workflow/decisions";
import { buildActions, type ActionItem } from "./buildActions";
import { deriveSituation, type Situation } from "./situation";

export type DossierActions = {
  dossier: { id: string; ref: string; name: string };
  actions: ActionItem[];
  situation: Situation;
  confirmReception: { taskId: string } | null;
  docStates: Awaited<ReturnType<typeof documentStates>>;
  analysing: boolean;
  readCount: number;
  docCount: number;
  foundCount: number;
};

export async function getDossierActions(supabase: SupabaseClient, id: string, opts: { reconcile?: boolean; cabinetId?: string } = {}): Promise<DossierActions | null> {
  if (opts.cabinetId) {
    const { data: own } = await supabase.from("dossiers").select("id").eq("id", id).eq("cabinet_id", opts.cabinetId).maybeSingle();
    if (!own) return null;
  }
  const states0 = await documentStates(supabase, id);
  const reading0 = states0.some(isReading);
  if (opts.reconcile !== false && !reading0) await reconcile(supabase, id);
  const states = reading0 ? states0 : await documentStates(supabase, id);
  const analysing = states.some(isReading);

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
  const missing = analysing ? [] : missingDocuments(all);
  const attestationMissing = missing.some((m) => m.title.startsWith("Attestation"));
  const awaitingThirdParty = next?.code === "t4_controle_signatures" || (next?.code === "t3_controle_attestation_depot" && attestationMissing);
  const unreadable = states.filter((s) => s.state === "illisible").map((s) => ({ id: s.id, filename: s.name, reason: s.reason ?? all.find((p) => p.id === s.id)?.quarantine_reason ?? null }));
  const actions = buildActions({
    fields: resolved.fields,
    issues,
    unreadable,
    missionPendingTaskId: mission?.id ?? null,
    next: next ? { taskId: next.taskId, code: next.code, title: next.title, need: next.need, detail: next.detail, todo: present(next.code).todo } : null,
    analysing,
    awaitingThirdParty,
  });
  const openTasks = taskViews.filter((t) => t.status !== "terminee" && t.status !== "non_applicable").sort((a, b) => (stepViews.find((s) => s.id === a.stepId)?.position ?? 0) - (stepViews.find((s) => s.id === b.stepId)?.position ?? 0) || a.position - b.position);
  const doneFlag = stepViews.length > 0 && stepViews.every((s) => s.status === "terminee");
  const running = taskViews.find((t) => t.status === "en_cours")?.title ?? null;
  const situation = deriveSituation({
    done: doneFlag,
    reading: analysing ? { read: states.filter((s) => !isReading(s)).length, total: states.length } : null,
    actions,
    missingDocs: missing.map((m) => ({ title: m.title, kind: m.title.startsWith("Attestation") ? "attestation_depot_capital" : "autre" })),
    openTasks: openTasks.map((t) => ({ code: t.code, status: t.status, kind: t.kind })),
    running,
    presentation: (code) => present(code),
  });
  const signature = taskViews.find((t) => t.code === "t4_controle_signatures" && t.status === "bloquee");

  return {
    dossier: { id, ref: dossier.ref, name: dossier.societe_nom || "Société en cours d'identification" },
    actions,
    situation,
    confirmReception: signature ? { taskId: signature.id } : null,
    docStates: states,
    analysing,
    readCount: states.filter((s) => s.state === "lu").length,
    docCount: states.length,
    foundCount: resolved.fields.filter((f) => f.origin !== "vide" && !f.conflict).length,
  };
}
