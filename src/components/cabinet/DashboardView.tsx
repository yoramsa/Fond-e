import Link from "next/link";
import type { DashboardSummary, DossierRow } from "@/lib/workflow/view";
import { present, actorLabel } from "@/lib/workflow/presentation";
import { resetDemoAction } from "@/app/cabinet/(espace)/dossiers/importer/actions";
import DemoChoice from "./DemoChoice";
import SubmitButton from "./SubmitButton";
import Progress from "./Progress";

const time = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

const RANK = { echec: 0, valider: 1, debloquer: 2, lancer: 3 };

export function needingAttention(rows: DossierRow[]) {
  return rows
    .filter((r) => !r.done && r.next && (r.next.need === "echec" || present(r.next.code).actor === "cabinet"))
    .sort((a, b) => RANK[a.next!.need] - RANK[b.next!.need]);
}

export function DemoBanner() {
  return (
    <p className="demo-banner" role="note">
      <strong>Espace de démonstration</strong> Données fictives uniquement, séparées des dossiers réels. Rien n&apos;est envoyé au greffe ni à l&apos;INPI.
    </p>
  );
}

function Welcome({ isDemo }: { isDemo: boolean }) {
  if (isDemo)
    return (
      <div className="page">
        <DemoBanner />
        <header className="page-head">
          <h1>Bienvenue dans la démonstration Légalgo</h1>
          <p>Lancez un dossier fictif en un clic : Légalgo lit les documents (PDF, scans, photos, Word, Excel), signale ce qui manque et prépare les statuts.</p>
        </header>
        <DemoChoice compact />
        <p className="muted">
          Vous avez un dossier anonymisé ?{" "}
          <Link href="/cabinet/dossiers/importer">Importez-le ici</Link>.
        </p>
      </div>
    );
  return (
    <div className="page">
      <header className="page-head">
        <h1>Bienvenue sur Légalgo</h1>
        <p>Légalgo prépare les formalités de création de société de vos clients, du dépôt des documents jusqu&apos;aux statuts.</p>
      </header>
      <ol className="how">
        <li>
          <b>1</b>
          <strong>Vous déposez les documents du client</strong>
          <span>Pièce d&apos;identité, justificatif du siège, informations sur le capital… même incomplets.</span>
        </li>
        <li>
          <b>2</b>
          <strong>Légalgo les lit et vérifie le dossier</strong>
          <span>Il trouve les informations, signale ce qui manque et ce qui ne concorde pas.</span>
        </li>
        <li>
          <b>3</b>
          <strong>Vous validez, Légalgo prépare les actes</strong>
          <span>Il vous sollicite seulement quand une décision vous revient.</span>
        </li>
      </ol>
      <section className="hero-next">
        <h2>Par où commencer ?</h2>
        <p>Créez un dossier avec les documents d&apos;un client, ou découvrez Légalgo avec un dossier fictif.</p>
        <div className="hero-buttons">
          <Link className="btn yellow" href="/cabinet/dossiers/importer">
            Créer un premier dossier
          </Link>
        </div>
      </section>
    </div>
  );
}

export default function DashboardView({
  firstName,
  summary,
  isDemo = false,
  isAdmin = false,
}: {
  firstName: string;
  summary: DashboardSummary;
  isDemo?: boolean;
  isAdmin?: boolean;
}) {
  const { rows, recent } = summary;
  if (rows.length === 0) return <Welcome isDemo={isDemo} />;

  const todo = needingAttention(rows);
  const [first, ...others] = todo;
  const waiting = rows.filter((r) => !r.done && r.next && !todo.includes(r));
  const active = rows.filter((r) => !r.done).length;
  const demos = rows.filter((r) => r.demo).length;

  return (
    <div className="page">
      {isDemo && <DemoBanner />}
      <header className="page-head">
        <h1>Bonjour {firstName}</h1>
        <p>
          {active} dossier{active > 1 ? "s" : ""} en cours · {todo.length} attend{todo.length > 1 ? "ent" : ""} votre intervention
        </p>
      </header>

      {first ? (
        <section className="hero-next" aria-labelledby="next-title">
          <p className="kicker">À vous · {first.name}</p>
          <h2 id="next-title">{present(first.next!.code).todo}</h2>
          <Link className="btn yellow" href={`/cabinet/dossiers/${first.id}`}>
            Ouvrir le dossier
          </Link>
        </section>
      ) : (
        <section className="hero-next">
          <h2>Rien n&apos;attend votre intervention</h2>
          <p>Légalgo continue seul sur vos dossiers, même quand vous n&apos;êtes pas connecté.</p>
          <Link className="btn yellow" href="/cabinet/dossiers/importer">
            Nouveau dossier
          </Link>
        </section>
      )}

      <div className="columns">
        <section aria-labelledby="todo-title">
          <h2 id="todo-title">Ensuite, à vous</h2>
          {others.length === 0 ? (
            <p className="muted">Aucun autre dossier ne vous attend.</p>
          ) : (
            <ul className="rows">
              {others.slice(0, 6).map((r) => (
                <li key={r.id}>
                  <Link href={`/cabinet/dossiers/${r.id}`} className="row">
                    <span className="row-main">
                      <strong>{r.name}</strong>
                      <span>{present(r.next!.code).todo}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <h2>Attend quelqu&apos;un d&apos;autre</h2>
          {waiting.length === 0 ? (
            <p className="muted">Aucun dossier en attente du client ou d&apos;un organisme.</p>
          ) : (
            <ul className="rows">
              {waiting.slice(0, 6).map((r) => (
                <li key={r.id}>
                  <Link href={`/cabinet/dossiers/${r.id}`} className="row">
                    <span className="row-main">
                      <strong>{r.name}</strong>
                      <span>{present(r.next!.code).todo}</span>
                    </span>
                    <span className="tag a_faire">{actorLabel(r.next!.code)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="stack">
          <section aria-labelledby="done-title">
            <h2 id="done-title">Ce que Légalgo a fait récemment</h2>
            {recent.length === 0 ? (
              <p className="muted">Rien pour l&apos;instant.</p>
            ) : (
              <ul className="done-list">
                {recent.map((w, i) => (
                  <li key={i}>
                    <Link href={`/cabinet/dossiers/${w.dossierId}`}>{present(w.code).done}</Link>
                    <span>
                      {w.dossierName} · {w.byLegalgo ? "Légalgo" : "vous"} · {time(w.at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="muted small">Les dossiers en mode autonome avancent seuls, même quand personne n&apos;est connecté (vérification chaque minute).</p>
          </section>

          <section aria-labelledby="progress-title">
            <h2 id="progress-title">Vos dossiers</h2>
            <ul className="rows">
              {rows.slice(0, 6).map((r) => (
                <li key={r.id}>
                  <Link href={`/cabinet/dossiers/${r.id}`} className="row">
                    <span className="row-main">
                      <strong>
                        {r.name} {r.demo && <span className="badge-demo">Démo</span>}
                      </strong>
                      <span>{r.done ? "Préparation terminée" : `Étape ${r.stepPosition} sur ${r.stepCount} · ${r.stepTitle}`}</span>
                    </span>
                    <Progress current={r.stepPosition} count={r.stepCount} done={r.done} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {!isDemo && isAdmin && (
            <p className="muted small">
              <Link href="/cabinet/demonstration">Inviter quelqu&apos;un dans l&apos;espace de démonstration</Link>
            </p>
          )}
          {isDemo && <DemoChoice compact />}
          {demos > 0 && (
            <section className="demo-reset">
              <h2>Démonstration</h2>
              <p className="muted">
                {demos} dossier{demos > 1 ? "s" : ""} fictif{demos > 1 ? "s" : ""}. Recommencer efface ces dossiers fictifs (et uniquement eux).
              </p>
              <form action={resetDemoAction}>
                <SubmitButton className="btn sm alt" pendingText="Effacement des dossiers fictifs…">Recommencer la démonstration</SubmitButton>
              </form>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
