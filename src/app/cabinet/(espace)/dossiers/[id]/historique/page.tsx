import DossierFrame from "@/components/v2/DossierFrame";
import { getCabinetSession } from "@/lib/supabase/session";
import { present } from "@/lib/workflow/presentation";

export const dynamic = "force-dynamic";

const ACTOR: Record<string, string> = { system: "Légalgo (traitement automatique)", user: "Cabinet", client: "Client", connector: "Service externe" };
const TO: Record<string, string> = { terminee: "terminée", echec: "en échec", bloquee: "en attente", en_cours: "démarrée", a_faire: "à faire", non_applicable: "sans objet" };
const fmt = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

export default async function Historique({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ b?: string }> }) {
  const [{ id }, { b }] = await Promise.all([params, searchParams]);
  const { supabase, isAdmin } = await getCabinetSession();
  const { data } = await supabase.from("workflow_events").select("task_code, to_status, actor, detail, created_at").eq("dossier_id", id).order("created_at", { ascending: false }).limit(200);
  const events = data ?? [];
  const main = events.filter((e) => e.to_status === "terminee" || e.to_status === "echec" || e.actor === "user");
  const tech = events.filter((e) => !main.includes(e));
  return (
    <DossierFrame id={id} tab="historique" b={b}>
      <section className="lg-card">
        <h2>Événements enregistrés</h2>
        {main.length === 0 ? (
          <p className="mute">Aucun événement enregistré pour le moment.</p>
        ) : (
          <ul className="lg-hist">
            {main.map((e, i) => {
              const p = present(e.task_code);
              return (
                <li key={i}>
                  <b>{p.done}{e.to_status === "echec" ? " — échec" : ""}</b>
                  <small>
                    {fmt(e.created_at)} · {ACTOR[e.actor] ?? e.actor} · {p.reality === "simule" ? "Étape simulée" : p.reality === "non_disponible" ? "Hors Légalgo" : "Traitement réel"}
                  </small>
                  {e.actor === "user" && e.detail && <small>{e.detail}</small>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {isAdmin && tech.length > 0 && (
        <details className="fold">
          <summary>Détails techniques ({tech.length})</summary>
          <ul className="lg-hist">
            {tech.map((e, i) => (
              <li key={i}>
                <b>{present(e.task_code).todo} — {TO[e.to_status] ?? e.to_status}</b>
                <small>{fmt(e.created_at)} · {ACTOR[e.actor] ?? e.actor}</small>
                {e.detail && <small>{e.detail}</small>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </DossierFrame>
  );
}
