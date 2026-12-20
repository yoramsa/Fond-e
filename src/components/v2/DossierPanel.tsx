import Link from "next/link";
import Icon from "./Icon";
import { actionsLabel } from "@/lib/v2/buildActions";
import { formalite, nameOf } from "@/lib/v2/format";
import type { DossierDetail } from "@/lib/v2/detail";

const STEP_LABEL: Record<string, { t: string; c: string }> = { terminee: { t: "Terminé", c: "ok" }, en_cours: { t: "En cours", c: "warn" }, bloquee: { t: "En cours", c: "warn" }, a_faire: { t: "À venir", c: "" } };
const fmt = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default function DossierPanel({ d, full = false, showTasks = false }: { d: DossierDetail; full?: boolean; showTasks?: boolean }) {
  const n = d.info.actions.length;
  const current = d.steps.find((s) => s.status !== "terminee");
  return (
    <section className="lg-card" aria-label={`Dossier ${nameOf(d.name)}`}>
      <div style={{ display: "grid", gap: 4 }}>
        <h2 style={{ fontSize: "1.25rem" }}>{nameOf(d.name)}</h2>
        <p className="mute">
          {formalite(d.forme)} · {d.ref}
        </p>
        <p style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {d.demo && <span className="lg-pill demo">Démonstration</span>}
          {d.info.analysing ? <span className="lg-pill proc">Analyse en cours</span> : n > 0 ? <span className="lg-pill warn">{n} action{n > 1 ? "s" : ""} à traiter</span> : current ? <span className="lg-pill proc">Avance automatiquement</span> : <span className="lg-pill ok">Terminé</span>}
        </p>
      </div>

      {n > 0 && !d.info.analysing && (
        <Link href={`/cabinet/dossiers/${d.id}/traiter`} className="lg-btn primary block">
          {actionsLabel(n)}
        </Link>
      )}
      {d.info.analysing && (
        <Link href={`/cabinet/dossiers/${d.id}/analyse`} className="lg-btn block">
          Voir l&apos;analyse en cours
        </Link>
      )}

      <h3 style={{ margin: 0, fontSize: 15 }}>Avancement</h3>
      <ol className="lg-steps">
        {d.steps.map((s) => {
          const st = STEP_LABEL[s.status] ?? STEP_LABEL.a_faire;
          const cls = s.status === "terminee" ? "done" : s === current ? "cur" : "";
          return (
            <li key={s.position} className={cls}>
              <span className="n">{s.status === "terminee" ? "✓" : s.position}</span>
              <span style={{ fontWeight: 600 }}>{s.title}</span>
              <span className={`lg-pill ${s === current ? "warn" : st.c}`}>{s === current && s.status === "a_faire" ? "En cours" : st.t}</span>
            </li>
          );
        })}
      </ol>

      <h3 style={{ margin: 0, fontSize: 15 }}>Documents</h3>
      {d.pieces.length === 0 ? (
        <p className="mute">Aucun document pour le moment.</p>
      ) : (
        <ul className="lg-docs">
          {d.pieces.slice(0, full ? 50 : 4).map((p) => (
            <li key={p.id}>
              <Icon n="doc" />
              <span className="n" title={p.name}>{p.name}</span>
              <Link href={`/cabinet/documents?d=${p.id}`} className="lg-link">Voir</Link>
            </li>
          ))}
        </ul>
      )}
      {d.pieces.some((p) => p.generated) && <Link href={`/cabinet/dossiers/${d.id}/actes`} className="lg-link">Actes préparés</Link>}
      {!full && d.pieces.length > 4 && <Link href={`/cabinet/dossiers/${d.id}`} className="lg-link">Tous les documents ({d.pieces.length})</Link>}

      {full && (
        <>
          <h3 style={{ margin: 0, fontSize: 15 }}>Historique</h3>
          {d.history.length === 0 ? (
            <p className="mute">Aucun événement pour le moment.</p>
          ) : (
            <ul className="lg-docs">
              {d.history.map((h, i) => (
                <li key={i} style={{ alignItems: "flex-start" }}>
                  <span className="n" style={{ whiteSpace: "normal", fontWeight: 500 }}>
                    {h.text}
                    {h.simulated && <span className="lg-pill" style={{ marginLeft: 8 }}>simulé</span>}
                  </span>
                  <small className="mute">{fmt(h.at)}</small>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {!full && (
        <Link href={`/cabinet/dossiers/${d.id}`} className="lg-btn block">
          Ouvrir le dossier
        </Link>
      )}
      {showTasks && d.tasks.length > 0 && (
        <details className="fold">
          <summary>Détail technique ({d.tasks.length} tâches)</summary>
          <ul className="lg-docs">
            {d.tasks.map((t) => (
              <li key={t.code}>
                <span className="n" style={{ fontWeight: 500 }}>{t.step}. {t.title}</span>
                <span className="lg-pill">{t.status === "terminee" ? "Terminée" : t.status === "non_applicable" ? "Sans objet" : t.status === "echec" ? "Échec" : t.status === "bloquee" ? "En attente" : t.status === "en_cours" ? "En cours" : "À faire"}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
