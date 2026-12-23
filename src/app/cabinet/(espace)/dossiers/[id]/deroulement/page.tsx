import { notFound } from "next/navigation";
import DossierFrame from "@/components/v2/DossierFrame";
import Icon from "@/components/v2/Icon";
import { getCabinetSession } from "@/lib/supabase/session";
import { present, statusLabel } from "@/lib/workflow/presentation";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type TaskRow = { code: string; title: string; status: string; position: number; stepPosition: number };

export default async function Deroulement({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ b?: string }> }) {
  const [{ id }, { b }] = await Promise.all([params, searchParams]);
  const { supabase, cabinetId } = await getCabinetSession();
  const { data: d } = await supabase.from("dossiers").select("id").eq("id", id).eq("cabinet_id", cabinetId ?? "").maybeSingle();
  if (!d) notFound();
  const [{ data: stepRows }, { data: taskRows }] = await Promise.all([
    supabase.from("dossier_workflow_steps").select("id, status, workflow_step_definitions!inner(position, title)").eq("dossier_id", id),
    supabase.from("dossier_tasks").select("status, dossier_workflow_step_id, workflow_task_definitions!inner(code, title, position)").eq("dossier_id", id),
  ]);
  const stepsRaw = (stepRows ?? []) as unknown as { id: string; status: string; workflow_step_definitions: { position: number; title: string } }[];
  const steps = stepsRaw
    .map((s) => ({ status: s.status, position: s.workflow_step_definitions.position, title: s.workflow_step_definitions.title }))
    .sort((a, b2) => a.position - b2.position);
  const stepIdByPosition = new Map(stepsRaw.map((s) => [s.id, s.workflow_step_definitions.position]));
  const tasksRaw = (taskRows ?? []) as unknown as { status: string; dossier_workflow_step_id: string; workflow_task_definitions: { code: string; title: string; position: number } }[];
  const tasks: TaskRow[] = tasksRaw
    .map((t) => ({
      code: t.workflow_task_definitions.code,
      title: t.workflow_task_definitions.title,
      status: t.status,
      position: t.workflow_task_definitions.position,
      stepPosition: stepIdByPosition.get(t.dossier_workflow_step_id) ?? 0,
    }))
    .sort((a, b2) => a.stepPosition - b2.stepPosition || a.position - b2.position);

  return (
    <DossierFrame id={id} tab="deroulement" b={b}>
      <div className="proc-list">
        {steps.map((s) => (
          <section className="lg-card" key={s.title}>
            <div className="ov-section-head" style={{ padding: 0 }}>
              <h2>{s.position + 1}. {s.title}</h2>
              <span className={`lg-pill ${s.status === "terminee" ? "ok" : s.status === "bloquee" ? "warn" : ""}`}>
                {s.status === "terminee" ? "Terminée" : s.status === "en_cours" ? "En cours" : s.status === "bloquee" ? "En attente" : "À venir"}
              </span>
            </div>
            <div>
              {tasks.filter((t) => t.stepPosition === s.position).map((t) => {
                const label = statusLabel(t.code, t.status);
                const p = present(t.code);
                return (
                  <div className="dos-task-row" key={t.code}>
                    <span className={`dos-task-check ${t.status === "terminee" || t.status === "non_applicable" ? "completed" : ""}`}>
                      {t.status === "terminee" || t.status === "non_applicable" ? <Icon n="check" /> : <span />}
                    </span>
                    <div>
                      <b>{t.title}</b>
                      <small className="mute">{p.who ?? p.actor} · {p.reality === "simule" ? "simulé" : p.reality === "non_disponible" ? "hors Légalgo" : "réel"}</small>
                    </div>
                    <span className={`lg-pill ${label.tone === "terminee" ? "ok" : label.tone === "echec" ? "bad" : label.tone === "bloquee" ? "warn" : ""}`}>{label.label}</span>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </DossierFrame>
  );
}
