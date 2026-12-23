import Link from "next/link";
import Icon from "@/components/v2/Icon";
import { getCabinetSession } from "@/lib/supabase/session";
import { getInbox } from "@/lib/v2/inbox";
import { getDossierPage } from "@/lib/v2/dossierPage";
import { formalite, nameOf } from "@/lib/v2/format";
import { withBack } from "@/lib/v2/backLink";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export default async function MesActions({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const [{ supabase, cabinetId }, { q = "" }] = await Promise.all([getCabinetSession(), searchParams]);
  if (!cabinetId) return <div className="lg-page">Aucun cabinet associé à ce compte.</div>;
  const { items } = await getInbox(supabase, cabinetId);
  const term = norm(q.trim());
  const shown = term ? items.filter((i) => norm(`${i.name} ${i.ref} ${i.action.title}`).includes(term)) : items;
  const summary = items.length === 0 ? (await getDossierPage(supabase, cabinetId, { q: "", state: "tous", page: 1 })).counts : null;

  return (
    <>
      <div className="ov-heading">
        <div>
          <div className="eyebrow">GESTION DES FORMALITÉS</div>
          <h1>Mes actions</h1>
          <p className="mute">Les seules actions dont le cabinet est responsable ; le reste avance sans vous.</p>
        </div>
      </div>

      <section className="ov-section pad">
        <div className="ov-section-head">
          <h2>
            À traiter <span className="lg-badge">{items.length}</span>
          </h2>
          {items.length > 4 && (
            <form className="lg-search" method="get" role="search" style={{ maxWidth: 320 }}>
              <input name="q" defaultValue={q} placeholder="Société, référence, action" aria-label="Rechercher une action" type="search" />
            </form>
          )}
        </div>

        {shown.length === 0 ? (
          <div className="lg-empty">
            <Icon n="circlecheck" />
            <b>{items.length === 0 ? "Rien à traiter pour le moment" : "Aucun résultat"}</b>
            {items.length === 0 && summary ? (
              <span>
                {summary.tous === 0
                  ? "Aucun dossier pour le moment."
                  : `${summary.analyse} dossier${summary.analyse > 1 ? "s" : ""} en analyse, ${summary.attente} en attente d'un tiers ou d'une étape automatique, ${summary.finalises} finalisé${summary.finalises > 1 ? "s" : ""}. Ouvrez un dossier pour voir qui doit agir, ce qui est attendu et la prochaine étape.`}
              </span>
            ) : (
              <span>Aucune action ne correspond à cette recherche.</span>
            )}
            <Link href={items.length === 0 ? "/cabinet/dossiers" : "/cabinet/actions"} className="lg-link">
              {items.length === 0 ? "Voir tous les dossiers" : "Réinitialiser la recherche"}
            </Link>
          </div>
        ) : (
          <ul className="lg-list">
            {shown.map((i) => (
              <li key={`${i.dossierId}:${i.action.id}`}>
                <Link href={withBack(`/cabinet/dossiers/${i.dossierId}/actions`, "/cabinet/actions")} className="lg-act">
                  <span className={`ico ${i.action.kind === "echec" || i.action.kind === "illisible" ? "bad" : "warn"}`}>
                    <Icon n="warn" />
                  </span>
                  <span className="txt">
                    <b>{i.action.title}</b>
                    <small>{nameOf(i.name)} · {formalite(i.forme)} · {i.ref}</small>
                  </span>
                  <span className="chev"><Icon n="chev" /></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
