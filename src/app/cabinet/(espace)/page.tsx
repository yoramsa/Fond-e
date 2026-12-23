import Link from "next/link";
import Icon from "@/components/v2/Icon";
import { getCabinetSession } from "@/lib/supabase/session";
import { getInbox } from "@/lib/v2/inbox";
import { getDossierPage } from "@/lib/v2/dossierPage";
import { formalite, nameOf } from "@/lib/v2/format";
import { withBack } from "@/lib/v2/backLink";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const STAGE_TONE: Record<string, string> = { action: "amber", analyse: "", attente: "blue", termine: "" };

export default async function VueEnsemble() {
  const { supabase, cabinetId, fullName } = await getCabinetSession();
  if (!cabinetId) return <div className="lg-page">Aucun cabinet associé à ce compte.</div>;

  const [inbox, page] = await Promise.all([
    getInbox(supabase, cabinetId),
    getDossierPage(supabase, cabinetId, { q: "", state: "tous", page: 1 }),
  ]);
  const { counts, infos } = page;
  const first = (fullName.split(" ")[0] ?? "").trim();
  const priority = inbox.items.slice(0, 3);
  const recent = infos.slice(0, 8);

  const stats = [
    { label: "À traiter par vous", n: counts.a_traiter, ico: "warn" as const, tone: "amber", sub: "Actions cabinet", href: "/cabinet/dossiers?s=a_traiter" },
    { label: "En cours chez Légalgo", n: counts.analyse, ico: "spark" as const, tone: "", sub: "Audit, préparation, formalités", href: "/cabinet/dossiers?s=analyse" },
    { label: "En attente", n: counts.attente, ico: "clock" as const, tone: "blue", sub: "Client, banque ou organisme", href: "/cabinet/dossiers?s=attente" },
    { label: "Dossiers finalisés", n: counts.finalises, ico: "circlecheck" as const, tone: "gray", sub: "Livrés et clôturés", href: "/cabinet/dossiers?s=finalises" },
  ];

  return (
    <>
      <div className="ov-heading">
        <div>
          <div className="eyebrow">PILOTAGE DU CABINET</div>
          <h1>{first ? `Bonjour ${first}, vos formalités en toute clarté.` : "Vos formalités, en toute clarté."}</h1>
          <p className="mute">Retrouvez ce qui demande votre attention et suivez le reste sans effort.</p>
        </div>
        <Link href="/cabinet/dossiers" className="lg-btn secondary">
          Tous les dossiers <Icon n="chev" />
        </Link>
      </div>

      {counts.tous === 0 && (
        <div className="demo-banner">
          <div className="demo-icon"><Icon n="spark" /></div>
          <div>
            <b>Aucun dossier pour le moment.</b>
            <p>Créez votre premier dossier, ou déposez un dossier fictif pour découvrir le parcours complet.</p>
          </div>
          <Link href="/cabinet/dossiers/importer" className="lg-btn secondary">Nouveau dossier</Link>
        </div>
      )}

      <div className="ov-stats">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="ov-statcard">
            <div className="top">
              <span>{s.label}</span>
              <span className={`ov-icon ${s.tone}`}><Icon n={s.ico} /></span>
            </div>
            <strong>{s.n}</strong>
            <small>{s.sub}</small>
          </Link>
        ))}
      </div>

      <section className="priority-section">
        <div className="ov-section-head" style={{ padding: 0 }}>
          <div>
            <h2>À faire maintenant</h2>
            <p>Uniquement les actions qui dépendent de votre cabinet.</p>
          </div>
          <Link href="/cabinet/actions" className="text-btn">
            Mes actions <Icon n="chev" />
          </Link>
        </div>
        {priority.length ? (
          <div className="priority-list">
            {priority.map((i) => (
              <div className="priority-row" key={`${i.dossierId}:${i.action.id}`}>
                <div className="priority-mark"><Icon n="warn" /></div>
                <div className="priority-content">
                  <div>
                    <strong>{nameOf(i.name)}</strong>
                    <span className="lg-pill warn">Action requise</span>
                  </div>
                  <p>{i.action.title}</p>
                  <small>{i.ref} · {formalite(i.forme)}</small>
                </div>
                <Link href={withBack(`/cabinet/dossiers/${i.dossierId}/actions`, "/cabinet")} className="lg-btn secondary">
                  Traiter <Icon n="chev" />
                </Link>
              </div>
            ))}
          </div>
        ) : (
          <div className="quiet">
            <Icon n="circlecheck" /> Rien à faire pour le moment, Légalgo traite votre dossier.
          </div>
        )}
      </section>

      <section className="ov-section">
        <div className="ov-section-head">
          <div>
            <h2>Vos dossiers</h2>
            <p>Suivi en temps réel des états enregistrés.</p>
          </div>
          <Link href="/cabinet/dossiers" className="text-btn">
            Voir tout <Icon n="chev" />
          </Link>
        </div>
        <div className="table-wrap">
          <table className="ov-table">
            <thead>
              <tr>
                <th>Dossier</th>
                <th>Situation</th>
                <th>Responsable / statut</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {recent.length ? (
                recent.map(({ row: r, situation: sit }) => (
                  <tr key={r.id} className="clickable">
                    <td>
                      <Link href={withBack(`/cabinet/dossiers/${r.id}`, "/cabinet")} className="ov-company" style={{ display: "flex" }}>
                        <span className="ov-avatar">{nameOf(r.name).trim().charAt(0).toUpperCase()}</span>
                        <div>
                          <strong>{nameOf(r.name)}</strong>
                          <small>{r.ref} · {formalite(r.forme)}{r.demo ? " · Démo" : ""}</small>
                        </div>
                      </Link>
                    </td>
                    <td>
                      {r.stepTitle ?? "Clôturé"}
                      <small>{sit.headline}</small>
                    </td>
                    <td><span className={`lg-pill ${STAGE_TONE[sit.state]}`}>{sit.short}</span></td>
                    <td>
                      <Link href={withBack(`/cabinet/dossiers/${r.id}`, "/cabinet")} className="icon-btn" aria-label={`Ouvrir ${nameOf(r.name)}`}>
                        <Icon n="chev" />
                      </Link>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="lg-empty" style={{ border: 0 }}>Aucun dossier pour le moment.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
