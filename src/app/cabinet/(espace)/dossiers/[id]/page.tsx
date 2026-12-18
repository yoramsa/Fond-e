import { notFound } from "next/navigation";
import DossierView, { type DossierViewData } from "@/components/cabinet/DossierView";
import { createClient } from "@/lib/supabase/server";
import { reconcile } from "@/lib/workflow/engine";
import { pieceLabel } from "@/lib/questionnaire";
import { resolveDossierFields } from "@/lib/extract/dossierFields";
import { findIssues } from "@/lib/extract/issues";
import type { TaskKind, TaskStatus } from "@/lib/workflow/decisions";
import { triggerTaskAction, validateTaskAction, setWorkflowModeAction, depotPrefixAction, addDepotAction } from "./actions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Params = { id: string };

export default async function DossierDetailPage({ params }: { params: Promise<Params> }) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: dossier } = await supabase
    .from("dossiers")
    .select("id, ref, societe_nom, forme, type, workflow_mode, client_email, is_demo")
    .eq("id", id)
    .maybeSingle();

  if (!dossier) notFound();

  await reconcile(supabase, id);

  const [{ data: steps }, { data: tasks }, { data: pieces }, { data: ruleResults }, { data: events }, resolved] = await Promise.all([
    supabase.from("dossier_workflow_steps").select("id, status, workflow_step_definitions!inner(position, title)").eq("dossier_id", id),
    supabase.from("dossier_tasks").select("id, status, dossier_workflow_step_id, workflow_task_definitions!inner(code, title, kind, position)").eq("dossier_id", id),
    supabase.from("pieces").select("id, kind, status, original_filename, quarantine_reason, storage_path").eq("dossier_id", id),
    supabase.from("dossier_rule_results").select("status, message, legal_rules!inner(code, description)").eq("dossier_id", id),
    supabase.from("workflow_events").select("task_code, detail, created_at").eq("dossier_id", id).order("created_at", { ascending: false }).limit(80),
    resolveDossierFields(supabase, id),
  ]);

  type StepRow = { id: string; status: string; workflow_step_definitions: { position: number; title: string } };
  type TaskRow = {
    id: string;
    status: TaskStatus;
    dossier_workflow_step_id: string;
    workflow_task_definitions: { code: string; title: string; kind: TaskKind; position: number };
  };

  const taskRows = (tasks ?? []) as unknown as TaskRow[];
  const titles = new Map(taskRows.map((t) => [t.workflow_task_definitions.code, t.workflow_task_definitions.title]));

  const rules = (ruleResults ?? []).map((r) => {
    const rule = r.legal_rules as unknown as { code: string; description: string };
    return { code: rule.code, description: rule.description, status: r.status, message: r.message };
  });

  const data: DossierViewData = {
    dossier: {
      id,
      ref: dossier.ref,
      name: dossier.societe_nom || "Nouveau dossier",
      forme: dossier.forme,
      client: dossier.client_email,
      mode: dossier.workflow_mode,
      demo: dossier.is_demo,
    },
    steps: ((steps ?? []) as unknown as StepRow[]).map((s) => ({
      id: s.id,
      status: s.status,
      position: s.workflow_step_definitions.position,
      title: s.workflow_step_definitions.title,
    })),
    tasks: taskRows.map((t) => ({
      id: t.id,
      stepId: t.dossier_workflow_step_id,
      status: t.status,
      code: t.workflow_task_definitions.code,
      title: t.workflow_task_definitions.title,
      kind: t.workflow_task_definitions.kind,
      position: t.workflow_task_definitions.position,
      detail: (events ?? []).find((e) => e.task_code === t.workflow_task_definitions.code)?.detail ?? null,
    })),
    pieces: (pieces ?? []).map((p) => ({
      id: p.id,
      kind: p.kind,
      name: p.original_filename || pieceLabel(p.kind),
      status: p.status,
      reason: p.quarantine_reason,
      generated: p.kind === "projet_statuts" && !!p.storage_path,
    })),
    issues: resolved ? findIssues(resolved.fields, rules).length : 0,
  };

  async function setMode(formData: FormData) {
    "use server";
    await setWorkflowModeAction(id, formData.get("mode") as "assiste" | "autonome");
  }

  return (
    <DossierView
      data={data}
      actions={{ trigger: triggerTaskAction.bind(null, id), validate: validateTaskAction.bind(null, id), prefix: depotPrefixAction.bind(null, id), add: addDepotAction.bind(null, id), setMode }}
    />
  );
}
