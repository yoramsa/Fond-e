import { notFound } from "next/navigation";
import DossierView, { type DossierViewData } from "@/components/cabinet/DossierView";
import { createClient } from "@/lib/supabase/server";
import { reconcile } from "@/lib/workflow/engine";
import { pieceLabel } from "@/lib/questionnaire";
import { reallyMissing } from "@/lib/workflow/view";
import type { TaskKind, TaskStatus } from "@/lib/workflow/decisions";
import { triggerTaskAction, validateTaskAction, setWorkflowModeAction, addPiecesAction } from "./actions";

export const dynamic = "force-dynamic";

type Params = { id: string };

export default async function DossierDetailPage({ params }: { params: Promise<Params> }) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: dossier } = await supabase
    .from("dossiers")
    .select("id, ref, societe_nom, forme, type, siren, workflow_mode, created_at, submitted_at, client_email")
    .eq("id", id)
    .maybeSingle();

  if (!dossier) notFound();

  await reconcile(supabase, id);

  const [{ data: associes }, { data: steps }, { data: tasks }, { data: pieces }, { data: ruleResults }, { data: events }, { data: connectorCalls }, { data: messages }] =
    await Promise.all([
      supabase.from("associes").select("prenom, nom, apport_eur, est_dirigeant").eq("dossier_id", id).order("position"),
      supabase
        .from("dossier_workflow_steps")
        .select("id, status, workflow_step_definitions!inner(position, title)")
        .eq("dossier_id", id),
      supabase
        .from("dossier_tasks")
        .select("id, status, dossier_workflow_step_id, workflow_task_definitions!inner(code, title, kind, position)")
        .eq("dossier_id", id),
      supabase.from("pieces").select("id, kind, status, original_filename, detected_content_type, quarantine_reason, storage_path").eq("dossier_id", id),
      supabase
        .from("dossier_rule_results")
        .select("status, message, legal_rules!inner(code, description, severity)")
        .eq("dossier_id", id),
      supabase.from("workflow_events").select("task_code, from_status, to_status, actor, detail, created_at").eq("dossier_id", id).order("created_at", { ascending: false }).limit(80),
      supabase.from("connector_calls").select("connector, status, simulated, response_summary, created_at, completed_at").eq("dossier_id", id).order("created_at", { ascending: false }),
      supabase.from("messages").select("sender_role, body, created_at").eq("dossier_id", id).order("created_at"),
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

  const data: DossierViewData = {
    dossier: {
      id,
      ref: dossier.ref,
      name: dossier.societe_nom || dossier.ref,
      forme: dossier.forme,
      siren: dossier.siren,
      client: dossier.client_email,
      mode: dossier.workflow_mode,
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
    rules: (ruleResults ?? []).map((r) => {
      const rule = r.legal_rules as unknown as { description: string; severity: string };
      return { description: rule.description, severity: rule.severity, status: r.status, message: r.message };
    }),
    pieces: (pieces ?? [])
      .filter((p) => p.status !== "manquante" || reallyMissing(pieces ?? []).includes(p))
      .map((p) => ({ id: p.id, name: p.original_filename || pieceLabel(p.kind), status: p.status, reason: p.quarantine_reason, generated: p.kind === "projet_statuts" && !!p.storage_path })),
    associes: (associes ?? []).map((a) => ({ name: `${a.prenom ?? ""} ${a.nom ?? ""}`.trim(), apport: a.apport_eur, dirigeant: a.est_dirigeant })),
    events: (events ?? []).map((e) => ({
      at: e.created_at,
      title: titles.get(e.task_code) ?? e.task_code,
      status: e.to_status,
      actor: e.actor,
      detail: e.detail,
    })),
    connectors: (connectorCalls ?? []).map((c) => ({ name: c.connector, status: c.status, simulated: c.simulated })),
    messages: (messages ?? []).map((m) => ({ from: m.sender_role === "client" ? "Client" : "Cabinet", body: m.body })),
  };

  async function setMode(formData: FormData) {
    "use server";
    await setWorkflowModeAction(id, formData.get("mode") as "assiste" | "autonome");
  }

  return (
    <DossierView
      data={data}
      actions={{ trigger: triggerTaskAction.bind(null, id), validate: validateTaskAction.bind(null, id), addPieces: addPiecesAction.bind(null, id), setMode }}
    />
  );
}
