import Link from "next/link";
import { notFound } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { createClient } from "@/lib/supabase/server";
import { reconcile } from "@/lib/workflow/engine";
import { triggerTaskAction, validateTaskAction, setWorkflowModeAction } from "./actions";
import "../../cabinet.css";

export const dynamic = "force-dynamic";

type Params = { id: string };

function fmt(dt: string | null | undefined) {
  if (!dt) return null;
  return new Date(dt).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
}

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
        .select("id, status, started_at, completed_at, workflow_step_definitions!inner(position, title, entry_condition, exit_condition)")
        .eq("dossier_id", id)
        .order("workflow_step_definitions(position)"),
      supabase
        .from("dossier_tasks")
        .select("id, status, started_at, completed_at, last_error, dossier_workflow_step_id, workflow_task_definitions!inner(code, title, kind, position)")
        .eq("dossier_id", id),
      supabase.from("pieces").select("id, kind, status, original_filename, detected_content_type, quarantine_reason").eq("dossier_id", id),
      supabase
        .from("dossier_rule_results")
        .select("status, message, legal_rules!inner(code, description, severity)")
        .eq("dossier_id", id),
      supabase.from("workflow_events").select("task_code, from_status, to_status, actor, detail, created_at").eq("dossier_id", id).order("created_at", { ascending: false }).limit(80),
      supabase.from("connector_calls").select("connector, status, simulated, response_summary, created_at, completed_at").eq("dossier_id", id).order("created_at", { ascending: false }),
      supabase.from("messages").select("sender_role, body, created_at").eq("dossier_id", id).order("created_at"),
    ]);

  type StepRow = {
    id: string;
    status: string;
    started_at: string | null;
    completed_at: string | null;
    workflow_step_definitions: { position: number; title: string; entry_condition: string | null; exit_condition: string | null };
  };
  type TaskRow = {
    id: string;
    status: string;
    started_at: string | null;
    completed_at: string | null;
    last_error: string | null;
    dossier_workflow_step_id: string;
    workflow_task_definitions: { code: string; title: string; kind: string; position: number };
  };

  const stepRows = ((steps ?? []) as unknown as StepRow[]).sort((a, b) => a.workflow_step_definitions.position - b.workflow_step_definitions.position);
  const taskRows = ((tasks ?? []) as unknown as TaskRow[]).sort((a, b) => a.workflow_task_definitions.position - b.workflow_task_definitions.position);

  const currentStep = stepRows.find((s) => s.status !== "terminee");
  const nextTask = taskRows.find((t) => t.status === "bloquee");
  const blockingRules = (ruleResults ?? []).filter((r) => r.status === "non_conforme" && (r.legal_rules as unknown as { severity: string }).severity === "bloquant");

  return (
    <>
      <Header />
      <main>
        <div className="wrap">
          <div className="cab-top">
            <div>
              <p style={{ color: "var(--ink2)", fontSize: 13 }}>
                <Link href="/cabinet">← Tableau de bord</Link>
              </p>
              <h1>{dossier.societe_nom || dossier.ref}</h1>
              <p className="sub">
                {dossier.ref} · {dossier.forme} · {dossier.type}
                {dossier.siren ? ` · SIREN ${dossier.siren}` : ""}
              </p>
            </div>
            <form
              action={async (formData: FormData) => {
                "use server";
                await setWorkflowModeAction(id, formData.get("mode") as "assiste" | "autonome");
              }}
            >
              <div className="cab-mode">
                <button type="submit" name="mode" value="assiste" className={dossier.workflow_mode === "assiste" ? "active" : ""}>
                  Assisté
                </button>
                <button type="submit" name="mode" value="autonome" className={dossier.workflow_mode === "autonome" ? "active" : ""}>
                  Autonome
                </button>
              </div>
            </form>
          </div>

          <div className="cab-grid2" style={{ marginTop: 28 }}>
            <section>
              <div className="cab-card">
                <h2 style={{ marginBottom: 4 }}>Situation actuelle</h2>
                <p className="sub" style={{ marginTop: 6 }}>
                  {currentStep ? `Étape en cours : ${currentStep.workflow_step_definitions.title}` : "Toutes les étapes sont terminées."}
                </p>
                {nextTask && (
                  <p style={{ marginTop: 10, fontWeight: 600 }}>
                    Prochaine action : {nextTask.workflow_task_definitions.title}
                    {nextTask.workflow_task_definitions.kind === "auto" && (
                      <form
                        style={{ display: "inline", marginLeft: 10 }}
                        action={async () => {
                          "use server";
                          await triggerTaskAction(id, nextTask.id);
                        }}
                      >
                        <button className="btn sm">Lancer</button>
                      </form>
                    )}
                  </p>
                )}
                {blockingRules.length > 0 && (
                  <p style={{ marginTop: 10, color: "var(--red)", fontWeight: 600 }}>
                    {blockingRules.length} anomalie(s) bloquante(s) à corriger (voir ci-dessous).
                  </p>
                )}
              </div>

              <div className="cab-card" style={{ marginTop: 20 }}>
                <h2>Les 7 étapes</h2>
                <div className="cab-flow" style={{ marginTop: 14 }}>
                  {stepRows.map((s) => {
                    const stepTasks = taskRows.filter((t) => t.dossier_workflow_step_id === s.id);
                    return (
                      <div className={`cab-step ${s.status}`} key={s.id}>
                        <div className="dot" />
                        <div style={{ flex: 1 }}>
                          <h3>{s.workflow_step_definitions.title}</h3>
                          <div className="meta">
                            {s.status === "terminee"
                              ? `Terminée${s.completed_at ? " le " + fmt(s.completed_at) : ""}`
                              : s.status === "bloquee"
                                ? "Bloquée, en attente d'une action"
                                : s.status === "en_cours"
                                  ? "En cours"
                                  : "À venir"}
                          </div>
                          <div style={{ marginTop: 8 }}>
                            {stepTasks.map((t) => (
                              <div className="cab-task" key={t.id}>
                                <span>{t.workflow_task_definitions.title}</span>
                                <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                                  <span className={`status ${t.status}`}>{t.status.replace("_", " ")}</span>
                                  {t.status === "bloquee" && t.workflow_task_definitions.kind === "auto" && (
                                    <form
                                      action={async () => {
                                        "use server";
                                        await triggerTaskAction(id, t.id);
                                      }}
                                    >
                                      <button className="btn sm alt">Lancer</button>
                                    </form>
                                  )}
                                  {t.status === "bloquee" && t.workflow_task_definitions.kind === "attente_externe" && (
                                    <form
                                      action={async () => {
                                        "use server";
                                        await triggerTaskAction(id, t.id);
                                      }}
                                    >
                                      <button className="btn sm alt">Déclencher</button>
                                    </form>
                                  )}
                                  {t.status === "bloquee" && t.workflow_task_definitions.kind === "validation_humaine" && (
                                    <>
                                      <form
                                        action={async () => {
                                          "use server";
                                          await validateTaskAction(id, t.id, true);
                                        }}
                                      >
                                        <button className="btn sm">Valider</button>
                                      </form>
                                      <form
                                        action={async () => {
                                          "use server";
                                          await validateTaskAction(id, t.id, false, "À corriger");
                                        }}
                                      >
                                        <button className="btn sm alt">Rejeter</button>
                                      </form>
                                    </>
                                  )}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="cab-card" style={{ marginTop: 20 }}>
                <h2>Anomalies et contrôles de conformité</h2>
                <div style={{ marginTop: 10 }}>
                  {(ruleResults ?? []).length === 0 && <p className="sub">Pas encore évalué (étape « Contrôles de conformité »).</p>}
                  {(ruleResults ?? []).map((r, i) => {
                    const rule = r.legal_rules as unknown as { code: string; description: string; severity: string };
                    return (
                      <div className={`cab-rule ${r.status} ${rule.severity}`} key={i}>
                        <span>
                          <strong>{rule.description}</strong>
                          <br />
                          <span className="sub">{r.message}</span>
                        </span>
                        <span className="sev">{r.status === "conforme" ? "Conforme" : rule.severity}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="cab-card" style={{ marginTop: 20 }}>
                <h2>Historique horodaté</h2>
                <div className="cab-events" style={{ marginTop: 10 }}>
                  {(events ?? []).map((e, i) => (
                    <div className="cab-event" key={i}>
                      <time>{fmt(e.created_at)}</time>
                      <span>
                        <strong>{e.task_code}</strong> → {e.to_status} ({e.actor}) — {e.detail}
                      </span>
                    </div>
                  ))}
                  {(events ?? []).length === 0 && <p className="sub">Aucun événement pour l&apos;instant.</p>}
                </div>
              </div>
            </section>

            <aside>
              <div className="cab-card">
                <h2 style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  Informations société
                  <Link href={`/cabinet/dossiers/${id}/informations`} className="btn sm alt" style={{ fontWeight: 600 }}>
                    Modifier
                  </Link>
                </h2>
                <dl style={{ marginTop: 10, fontSize: 14 }}>
                  <p>
                    <strong>Nom :</strong> {dossier.societe_nom || "—"}
                  </p>
                  <p>
                    <strong>Forme :</strong> {dossier.forme}
                  </p>
                  <p>
                    <strong>Client :</strong> {dossier.client_email}
                  </p>
                </dl>
                <h3 style={{ marginTop: 14, fontSize: 14 }}>Associés</h3>
                {(associes ?? []).map((a, i) => (
                  <p key={i} className="sub" style={{ marginTop: 4 }}>
                    {a.prenom} {a.nom} — apport {a.apport_eur} € {a.est_dirigeant ? "(dirigeant)" : ""}
                  </p>
                ))}
              </div>

              <div className="cab-card" style={{ marginTop: 20 }}>
                <h2>Pièces et actes</h2>
                {(pieces ?? []).map((p) => (
                  <div className="cab-task" key={p.id}>
                    <span>{p.original_filename || p.kind}</span>
                    <span className={`status ${p.status}`}>{p.status}</span>
                  </div>
                ))}
                {(pieces ?? []).length === 0 && <p className="sub">Aucune pièce pour l&apos;instant.</p>}
              </div>

              <div className="cab-card" style={{ marginTop: 20 }}>
                <h2>Formalités externes</h2>
                {(connectorCalls ?? []).map((c, i) => (
                  <div className="cab-task" key={i}>
                    <span>
                      {c.connector}
                      {c.simulated ? " (simulé)" : ""}
                    </span>
                    <span className={`status ${c.status === "succes" ? "terminee" : c.status}`}>{c.status}</span>
                  </div>
                ))}
                {(connectorCalls ?? []).length === 0 && <p className="sub">Aucun appel externe pour l&apos;instant.</p>}
              </div>

              <div className="cab-card" style={{ marginTop: 20 }}>
                <h2>Échanges client</h2>
                {(messages ?? []).map((m, i) => (
                  <p key={i} className="sub" style={{ marginTop: 6 }}>
                    <strong>{m.sender_role === "client" ? "Client" : "Cabinet"} :</strong> {m.body}
                  </p>
                ))}
                {(messages ?? []).length === 0 && <p className="sub">Aucun échange pour l&apos;instant.</p>}
              </div>
            </aside>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
