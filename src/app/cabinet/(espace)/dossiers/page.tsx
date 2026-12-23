import Link from "next/link";
import Icon from "@/components/v2/Icon";
import { getCabinetSession } from "@/lib/supabase/session";
import { getDossierPage, STATE_LABELS, type StateFilter } from "@/lib/v2/dossierPage";
import { formalite, nameOf } from "@/lib/v2/format";
import { withBack } from "@/lib/v2/backLink";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ORDER: StateFilter[] = ["tous", "a_traiter", "analyse", "attente", "finalises"];
const TONE: Record<string, string> = { action: "amber", analyse: "", attente: "blue", termine: "" };

function percent(row: { done: boolean; stepPosition: number | null; stepCount: number }) {
  if (row.done) return 100;
  if (!row.stepCount || row.stepPosition === null) return 0;
  return Math.max(0, Math.min(100, Math.round((row.stepPosition / row.stepCount) * 100)));
}

export default async function DossiersPage({ searchParams }: { searchParams: Promise<{ q?: string; s?: string; p?: string }> }) {
  const [{ supabase, cabinetId }, sp] = await Promise.all([getCabinetSession(), searchParams]);
  const q = sp.q ?? "";
  const s: StateFilter = (ORDER as string[]).includes(sp.s ?? "") ? (sp.s as StateFilter) : "tous";
  const p = Math.max(1, Number.parseInt(sp.p ?? "1", 10) || 1);
  if (!cabinetId) return <div className="lg-page">Aucun cabinet associé à ce compte.</div>;
  const { infos, total, pages, capped, counts } = await getDossierPage(supabase, cabinetId, { q, state: s, page: p });
  const url = (o: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, s: s === "tous" ? "" : s, p: p > 1 ? String(p) : "", ...o })) if (v) u.set(k, v);
    const t = u.toString();
    return `/cabinet/dossiers${t ? `?${t}` : ""}`;
  };
  const here = url({});

  return (
    <>
      <div className="ov-heading">
        <div>
          <div className="eyebrow">GESTION DES FORMALITÉS</div>
          <h1>Tous les dossiers</h1>
          <p className="mute">Retrouvez et filtrez vos dossiers, même quand leur nombre augmente.</p>
        </div>
        <Link href="/cabinet/dossiers/importer" className="lg-btn primary">
          <Icon n="plus" /> Nouveau dossier
        </Link>
      </div>

      <section className="ov-section">
        <div className="ov-toolbar">
          <form className="lg-search" method="get" role="search">
            <input name="q" defaultValue={q} placeholder="Société, client, référence" aria-label="Rechercher un dossier" type="search" />
            {s !== "tous" && <input type="hidden" name="s" value={s} />}
            <button className="lg-btn sm" type="submit"><Icon n="search" /> Rechercher</button>
          </form>
          <nav className="lg-seg" aria-label="Filtres">
            {ORDER.map((x) => (
              <Link key={x} href={url({ s: x === "tous" ? "" : x, p: "" })} aria-current={s === x ? "true" : undefined}>
                {STATE_LABELS[x]} <span className="mute">{counts[x]}</span>
              </Link>
            ))}
          </nav>
          <span className="mute">{total} dossier{total > 1 ? "s" : ""}{capped ? " (200 plus récents, affinez la recherche)" : ""}</span>
        </div>

        {infos.length === 0 ? (
          <div className="lg-empty" style={{ border: 0, borderRadius: 0, borderTop: "1px solid var(--l-line)" }}>
            <Icon n="folder" />
            <b>{q || s !== "tous" ? "Aucun dossier ne correspond" : "Aucun dossier pour le moment"}</b>
            {q || s !== "tous" ? (
              <Link href="/cabinet/dossiers" className="lg-link">Réinitialiser la recherche et les filtres</Link>
            ) : (
              <Link href="/cabinet/dossiers/importer" className="lg-btn primary">Créer le premier dossier</Link>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="ov-table">
              <thead>
                <tr>
                  <th>Dossier</th>
                  <th>Étape actuelle</th>
                  <th>Responsable / statut</th>
                  <th>Progression</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {infos.map(({ row: r, situation: sit }) => (
                  <tr key={r.id} className="clickable">
                    <td>
                      <Link href={withBack(`/cabinet/dossiers/${r.id}`, here)} className="ov-company" style={{ display: "flex" }}>
                        <span className="ov-avatar">{nameOf(r.name).trim().charAt(0).toUpperCase()}</span>
                        <div>
                          <strong>{nameOf(r.name)}</strong>
                          <small>{r.ref} · {formalite(r.forme)}{r.demo ? " · Démo" : ""}</small>
                        </div>
                      </Link>
                    </td>
                    <td>
                      {r.stepTitle ?? "Clôturé"}
                      <small>{sit.state === "attente" ? `${sit.actor} : ${sit.expected}` : sit.headline}</small>
                    </td>
                    <td><span className={`lg-pill ${TONE[sit.state]}`}>{sit.short}</span></td>
                    <td>
                      <div className="ov-progress">
                        <div className="ov-track"><div style={{ width: `${percent(r)}%` }} /></div>
                        <span>{percent(r)}%</span>
                      </div>
                    </td>
                    <td>
                      <Link href={withBack(`/cabinet/dossiers/${r.id}`, here)} className="icon-btn" aria-label={`Ouvrir ${nameOf(r.name)}`}>
                        <Icon n="chev" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="lg-pager" style={{ padding: "14px 16px" }}>
            <span className="mute">Page {p} / {pages}</span>
            <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
              {p > 1 && <Link className="lg-btn sm" href={url({ p: p - 1 > 1 ? String(p - 1) : "" })}>Précédent</Link>}
              {p < pages && <Link className="lg-btn sm" href={url({ p: String(p + 1) })}>Suivant</Link>}
            </span>
          </div>
        )}
      </section>
    </>
  );
}
