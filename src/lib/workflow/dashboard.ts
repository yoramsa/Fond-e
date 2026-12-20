import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { reconcile } from "./engine";
import { needsReconcile, type TaskKind, type TaskStatus, type WorkflowMode } from "./decisions";
import { present } from "./presentation";
import { summarizeDossier, reallyMissing, missingDocuments, type DashboardSummary, type TaskView } from "./view";

type StepRow = { id: string; dossier_id: string; status: string; workflow_step_definitions: { position: number; title: string } };
type TaskRow = {
  id: string;
  dossier_id: string;
  status: TaskStatus;
  dossier_workflow_step_id: string;
  workflow_task_definitions: { code: string; title: string; kind: TaskKind; position: number; depends_on: string[] | null };
};

function loadGraph(supabase: SupabaseClient, ids: string[]) {
  return Promise.all([
    supabase
      .from("dossier_workflow_steps")
      .select("id, dossier_id, status, workflow_step_definitions!inner(position, title)")
      .in("dossier_id", ids)
      // Signal dédié : empêche Next.js de resservir cette lecture après reconcile().
      .abortSignal(new AbortController().signal),
    supabase
      .from("dossier_tasks")
      .select("id, dossier_id, status, dossier_workflow_step_id, workflow_task_definitions!inner(code, title, kind, position, depends_on)")
      .in("dossier_id", ids)
      .abortSignal(new AbortController().signal),
  ]).then(([steps, tasks]) => ({
    steps: (steps.data ?? []) as unknown as StepRow[],
    tasks: (tasks.data ?? []) as unknown as TaskRow[],
  }));
}

function groupBy<T extends { dossier_id: string }>(rows: T[]) {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const list = map.get(row.dossier_id);
    if (list) list.push(row);
    else map.set(row.dossier_id, [row]);
  }
  return map;
}

/**
 * Vue d'ensemble du cabinet, à partir des vraies données du moteur de
 * workflow. Seuls les dossiers qui ont réellement quelque chose à faire
 * avancer sont réconciliés ; les autres ne coûtent aucune requête de plus.
 */
export async function getDashboardSummary(supabase: SupabaseClient, cabinetId: string, opts: { ids?: string[] } = {}): Promise<DashboardSummary> {
  let query = supabase
    .from("dossiers")
    .select("id, ref, societe_nom, forme, client_email, workflow_mode, submitted_at, is_demo")
    .eq("cabinet_id", cabinetId)
    .not("submitted_at", "is", null)
    .order("created_at", { ascending: false });
  if (opts.ids) query = query.in("id", opts.ids);
  const { data: dossiers } = await query;

  const list = dossiers ?? [];
  if (list.length === 0) return { rows: [], recent: [] };
  const ids = list.map((d) => d.id);

  let graph = await loadGraph(supabase, ids);
  const steps = groupBy(graph.steps);
  const tasks = groupBy(graph.tasks);
  const stale = list.filter((d) =>
    needsReconcile({
      mode: d.workflow_mode as WorkflowMode,
      steps: steps.get(d.id) ?? [],
      tasks: (tasks.get(d.id) ?? []).map((t) => ({
        stepId: t.dossier_workflow_step_id,
        status: t.status,
        code: t.workflow_task_definitions.code,
        kind: t.workflow_task_definitions.kind,
        dependsOn: t.workflow_task_definitions.depends_on ?? [],
      })),
    })
  );
  if (stale.length > 0) {
    await Promise.all(stale.map((d) => reconcile(supabase, d.id)));
    graph = await loadGraph(supabase, ids);
  }

  const [{ data: pieces }, { data: rules }, { data: events }] = await Promise.all([
    supabase.from("pieces").select("dossier_id, kind, status").in("dossier_id", ids),
    supabase.from("dossier_rule_results").select("dossier_id, legal_rules!inner(severity)").in("dossier_id", ids).eq("status", "non_conforme"),
    supabase
      .from("workflow_events")
      .select("dossier_id, task_code, to_status, actor, detail, created_at")
      .in("dossier_id", ids)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const freshSteps = groupBy(graph.steps);
  const freshTasks = groupBy(graph.tasks);
  const titleByCode = new Map(graph.tasks.map((t) => [t.workflow_task_definitions.code, t.workflow_task_definitions.title]));
  const allEvents = events ?? [];

  const rows = list.map((d) =>
    summarizeDossier({
      dossier: {
        id: d.id,
        ref: d.ref,
        name: d.societe_nom || "Nouveau dossier",
        forme: d.forme,
        client: d.client_email,
        mode: d.workflow_mode as WorkflowMode,
        demo: d.is_demo,
      },
      steps: (freshSteps.get(d.id) ?? []).map((s) => ({
        id: s.id,
        status: s.status,
        position: s.workflow_step_definitions.position,
        title: s.workflow_step_definitions.title,
      })),
      tasks: (freshTasks.get(d.id) ?? []).map(
        (t): TaskView => ({
          id: t.id,
          stepId: t.dossier_workflow_step_id,
          status: t.status,
          code: t.workflow_task_definitions.code,
          title: t.workflow_task_definitions.title,
          kind: t.workflow_task_definitions.kind,
          position: t.workflow_task_definitions.position,
          detail: allEvents.find((e) => e.dossier_id === d.id && e.task_code === t.workflow_task_definitions.code)?.detail ?? null,
        })
      ),
      missingPieces: reallyMissing((pieces ?? []).filter((p) => p.dossier_id === d.id)).length,
      missing: missingDocuments((pieces ?? []).filter((p) => p.dossier_id === d.id)).map((m) => ({ title: m.title, kind: m.title.startsWith("Attestation") ? "attestation_depot_capital" : "autre" })),
      blockingRules: (rules ?? []).filter(
        (r) => r.dossier_id === d.id && (r.legal_rules as unknown as { severity: string }).severity === "bloquant"
      ).length,
    })
  );

  const nameById = new Map(rows.map((r) => [r.id, r.name]));
  const seen = new Set<string>();
  const recent = allEvents
    .filter((e) => e.to_status === "terminee" && present(e.task_code).reality !== "non_disponible")
    .filter((e) => !seen.has(e.dossier_id + e.task_code) && seen.add(e.dossier_id + e.task_code))
    .slice(0, 5)
    .map((e) => ({
      dossierId: e.dossier_id,
      dossierName: nameById.get(e.dossier_id) ?? "",
      code: e.task_code,
      title: titleByCode.get(e.task_code) ?? e.task_code,
      byLegalgo: e.actor !== "user",
      at: e.created_at,
    }));

  return { rows, recent };
}
