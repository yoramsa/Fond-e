import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { present } from "@/lib/workflow/presentation";
import { getDossierActions, type DossierActions } from "./dossierActions";

export type StepItem = { position: number; title: string; status: string };
export type PieceItem = { id: string; name: string; kind: string; status: string; generated: boolean; contentType: string | null };
export type HistoryItem = { at: string; text: string; simulated: boolean };
export type TaskItem = { code: string; title: string; status: string; kind: string; position: number; step: number };
export type DossierDetail = {
  id: string;
  ref: string;
  name: string | null;
  forme: string | null;
  client: string | null;
  demo: boolean;
  mode: "assiste" | "autonome";
  steps: StepItem[];
  pieces: PieceItem[];
  history: HistoryItem[];
  tasks: TaskItem[];
  info: DossierActions;
};

export async function getDossierDetail(supabase: SupabaseClient, id: string, opts: { reconcile?: boolean; tasks?: boolean } = {}): Promise<DossierDetail | null> {
  const { data: d } = await supabase.from("dossiers").select("id, ref, societe_nom, forme, client_email, is_demo, workflow_mode").eq("id", id).maybeSingle();
  if (!d) return null;
  const info = await getDossierActions(supabase, id, { reconcile: opts.reconcile });
  if (!info) return null;
  const [{ data: steps }, { data: pieces }, { data: events }, { data: tasks }] = await Promise.all([
    supabase.from("dossier_workflow_steps").select("id, status, workflow_step_definitions!inner(position, title)").eq("dossier_id", id),
    supabase.from("pieces").select("id, kind, status, original_filename, storage_path, content_type").eq("dossier_id", id).not("storage_path", "is", null).not("status", "in", "(quarantaine,doublon,manquante)").order("created_at"),
    supabase.from("workflow_events").select("task_code, to_status, detail, created_at").eq("dossier_id", id).eq("to_status", "terminee").order("created_at", { ascending: false }).limit(15),
    opts.tasks
      ? supabase.from("dossier_tasks").select("status, dossier_workflow_step_id, workflow_task_definitions!inner(code, title, kind, position)").eq("dossier_id", id)
      : Promise.resolve({ data: [] as unknown[] }),
  ]);
  type S = { id: string; status: string; workflow_step_definitions: { position: number; title: string } };
  const stepRows = (steps ?? []) as unknown as S[];
  const stepPos = new Map(stepRows.map((s) => [s.id, s.workflow_step_definitions.position]));
  type T = { status: string; dossier_workflow_step_id: string; workflow_task_definitions: { code: string; title: string; kind: string; position: number } };
  return {
    id,
    ref: d.ref,
    name: d.societe_nom,
    forme: d.forme,
    client: d.client_email,
    demo: Boolean(d.is_demo),
    mode: d.workflow_mode,
    steps: stepRows.map((s) => ({ position: s.workflow_step_definitions.position, title: s.workflow_step_definitions.title, status: s.status })).sort((a, b) => a.position - b.position),
    pieces: (pieces ?? []).map((p) => ({ id: p.id, name: p.original_filename ?? p.kind, kind: p.kind, status: p.status, generated: p.kind === "projet_statuts", contentType: p.content_type })),
    history: (events ?? []).map((e) => ({ at: e.created_at as string, text: present(e.task_code).done, simulated: present(e.task_code).reality === "simule" })),
    tasks: ((tasks ?? []) as unknown as T[]).map((t) => ({ code: t.workflow_task_definitions.code, title: t.workflow_task_definitions.title, status: t.status, kind: t.workflow_task_definitions.kind, position: t.workflow_task_definitions.position, step: stepPos.get(t.dossier_workflow_step_id) ?? 0 })).sort((a, b) => a.step - b.step || a.position - b.position),
    info,
  };
}
