import Link from "next/link";
import { NEED_LABEL, type DashboardSummary, type DossierRow } from "@/lib/workflow/view";
import Progress from "./Progress";

const time = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

const RANK = { echec: 0, valider: 1, debloquer: 2, lancer: 3 };

export function needingAttention(rows: DossierRow[]) {
  return rows.filter((r) => !r.done && r.next).sort((a, b) => RANK[a.next!.need] - RANK[b.next!.need]);
}

export default function DashboardView({ firstName, summary }: { firstName: string; summary: DashboardSummary }) {
  const { rows, recent } = summary;
  const todo = needingAttention(rows);
  const [first, ...others] = todo;
  const running = rows.filter((r) => r.running);
  const active = rows.filter((r) => !r.done).length;

  return (
    <div className="page">
      <header className="page-head">
        <h1>Bonjour {firstName}</h1>
        <p>
          {active} dossier{active > 1 ? "s" : ""} en cours · {todo.length} à traiter
        </p>
      </header>

      {first ? (
        <section className="hero-next" aria-labelledby="next-title">
          <p className="kicker">Prochaine action · {first.name}</p>
          <h2 id="next-title">{first.next!.title}</h2>
          <p>{first.next!.detail && first.next!.need !== "valider" ? first.next!.detail : NEED_LABEL[first.next!.need]}</p>
          <Link className="btn yellow" href={`/cabinet/dossiers/${first.id}`}>
            Traiter ce dossier
          </Link>
        </section>
      ) : (
        <section className="hero-next">
          <h2>{rows.length === 0 ? "Aucun dossier pour l'instant" : "Rien n'attend votre intervention"}</h2>
          <p>{rows.length === 0 ? "Importez les pièces d'un client pour démarrer." : "Vos dossiers sont à jour."}</p>
          <Link className="btn yellow" href="/cabinet/dossiers/importer">
            Importer un dossier
          </Link>
        </section>
      )}

      <div className="columns">
        <section aria-labelledby="todo-title">
          <h2 id="todo-title">Ensuite, besoin de vous</h2>
          {others.length === 0 ? (
            <p className="muted">Aucun autre dossier à traiter.</p>
          ) : (
            <ul className="rows">
              {others.slice(0, 6).map((r) => (
                <li key={r.id}>
                  <Link href={`/cabinet/dossiers/${r.id}`} className="row">
                    <span className="row-main">
                      <strong>{r.name}</strong>
                      <span>{r.next!.title}</span>
                    </span>
                    <span className={`tag ${r.next!.need}`}>{NEED_LABEL[r.next!.need]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {others.length > 6 && <Link href="/cabinet/dossiers" className="more">Voir les {todo.length} dossiers à traiter</Link>}
        </section>

        <div className="stack">
          <section aria-labelledby="now-title">
            <h2 id="now-title">En ce moment</h2>
            {running.length === 0 ? (
              <p className="muted">Aucun traitement en cours. Légalgo avance les dossiers autonomes à l&apos;ouverture de l&apos;espace.</p>
            ) : (
              <ul className="rows">
                {running.map((r) => (
                  <li key={r.id} className="row">
                    <span className="row-main">
                      <strong>{r.name}</strong>
                      <span>{r.running}</span>
                    </span>
                    <Progress current={r.stepPosition} count={r.stepCount} done={r.done} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="done-title">
            <h2 id="done-title">Déjà réalisé</h2>
            {recent.length === 0 ? (
              <p className="muted">Aucune tâche terminée pour l&apos;instant.</p>
            ) : (
              <ul className="done-list">
                {recent.map((w, i) => (
                  <li key={i}>
                    <Link href={`/cabinet/dossiers/${w.dossierId}`}>{w.title}</Link>
                    <span>
                      {w.dossierName} · {w.byLegalgo ? "Légalgo" : "vous"} · {time(w.at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
