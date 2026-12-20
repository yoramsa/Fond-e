import Link from "next/link";
import Icon from "@/components/v2/Icon";
import DossierPanel from "@/components/v2/DossierPanel";
import { getCabinetSession } from "@/lib/supabase/session";
import { getDossierPage, needsAttention, type StateFilter } from "@/lib/v2/dossierPage";
import { getDossierDetail } from "@/lib/v2/detail";
import { formalite, nameOf } from "@/lib/v2/format";

export const dynamic = "force-dynamic";

const STATES: { id: StateFilter; label: string }[] = [
  { id: "tous", label: "Tous" },
  { id: "en_cours", label: "En cours" },
  { id: "termines", label: "Terminés" },
];

export default async function DossiersPage({ searchParams }: { searchParams: Promise<{ q?: string; s?: string; p?: string; d?: string }> }) {
  const [{ supabase, cabinetId, isAdmin }, sp] = await Promise.all([getCabinetSession(), searchParams]);
  const q = sp.q ?? "";
  const s: StateFilter = sp.s === "en_cours" || sp.s === "termines" ? sp.s : "tous";
  const p = Math.max(1, Number.parseInt(sp.p ?? "1", 10) || 1);
  if (!cabinetId) return <div className="lg-page">Aucun cabinet associé à ce compte.</div>;
  const { rows, total, pages, capped } = await getDossierPage(supabase, cabinetId, { q, state: s, page: p });
  const sel = sp.d ? await getDossierDetail(supabase, sp.d, { reconcile: false, tasks: isAdmin }) : null;
  const url = (o: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, s: s === "tous" ? "" : s, ...o })) if (v) u.set(k, v);
    const t = u.toString();
    return `/cabinet/dossiers${t ? `?${t}` : ""}`;
  };

  return (
    <div className="lg-page wide">
      <div className="lg-head">
        <h1>Dossiers</h1>
        <Link href="/cabinet/dossiers/importer" className="lg-btn primary lg-mobonly">
          <Icon n="plus" /> Nouveau dossier
        </Link>
      </div>
      <form className="lg-search" method="get" role="search">
        <input name="q" defaultValue={q} placeholder="Société, référence, client" aria-label="Rechercher un dossier" type="search" />
        {s !== "tous" && <input type="hidden" name="s" value={s} />}
        <button className="lg-btn" type="submit">
          <Icon n="search" /> Rechercher
        </button>
      </form>
      <nav className="lg-seg" aria-label="Filtres">
        {STATES.map((x) => (
          <Link key={x.id} href={url({ s: x.id === "tous" ? "" : x.id, p: "" })} aria-current={s === x.id ? "true" : undefined}>
            {x.label}
          </Link>
        ))}
      </nav>

      <div className={`lg-split${sel ? " has-d" : ""}`}>
        <div className="lg-listcol" style={{ display: "grid", gap: 12 }}>
          {rows.length === 0 ? (
            <div className="lg-empty">
              <Icon n="folder" />
              <b>{q || s !== "tous" ? "Aucun dossier ne correspond" : "Aucun dossier pour le moment"}</b>
              {q || s !== "tous" ? (
                <Link href="/cabinet/dossiers" className="lg-link">Réinitialiser la recherche et les filtres</Link>
              ) : (
                <Link href="/cabinet/dossiers/importer" className="lg-btn primary lg-mobonly">Créer le premier dossier</Link>
              )}
            </div>
          ) : (
            <ul className="lg-list">
              {rows.map((r) => {
                const todo = needsAttention(r);
                return (
                  <li key={r.id}>
                    <Link href={url({ d: r.id })} className="lg-row" aria-current={sel?.id === r.id ? "true" : undefined}>
                      <span className={`ico ${r.done ? "ok" : todo ? "warn" : "proc"}`}>
                        <Icon n={r.done ? "circlecheck" : todo ? "warn" : "folder"} />
                      </span>
                      <span className="txt">
                        <b>{nameOf(r.name)}</b>
                        <small>{formalite(r.forme)} · {r.ref}</small>
                      </span>
                      <span className={`lg-pill ${r.done ? "ok" : todo ? "warn" : "proc"}`}>{r.done ? "Terminé" : todo ? "À traiter" : "En cours"}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="lg-pager">
            <span className="mute">{total} dossier{total > 1 ? "s" : ""}{capped ? " (200 premiers affichés, affinez la recherche)" : ""}</span>
            {pages > 1 && (
              <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                {p > 1 && <Link className="lg-btn sm" href={url({ p: String(p - 1) })}>Précédent</Link>}
                <span className="mute">{p} / {pages}</span>
                {p < pages && <Link className="lg-btn sm" href={url({ p: String(p + 1) })}>Suivant</Link>}
              </span>
            )}
          </div>
        </div>
        <div className="lg-panel">
          {sel && (
            <div style={{ display: "grid", gap: 10 }}>
              <Link href={url({})} className="lg-back lg-back-m"><Icon n="back" /> Dossiers</Link>
              <DossierPanel d={sel} showTasks={false} />
            </div>
          )}
          {!sel && <div className="lg-empty">Sélectionnez un dossier pour voir son avancement.</div>}
        </div>
      </div>
    </div>
  );
}
