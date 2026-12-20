import Link from "next/link";
import Icon from "@/components/v2/Icon";
import { getCabinetSession } from "@/lib/supabase/session";
import { getDossierPage, STATE_LABELS, type StateFilter } from "@/lib/v2/dossierPage";
import { formalite, nameOf } from "@/lib/v2/format";
import { withBack } from "@/lib/v2/backLink";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ORDER: StateFilter[] = ["tous", "a_traiter", "analyse", "attente", "finalises"];
const ICON: Record<string, string> = { action: "warn", analyse: "doc", attente: "folder", termine: "circlecheck" };
const COLOR: Record<string, string> = { action: "warn", analyse: "proc", attente: "", termine: "ok" };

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
    <div className="lg-page wide">
      <div className="lg-head">
        <h1>Dossiers</h1>
        <Link href="/cabinet/dossiers/importer" className="lg-btn primary lg-mobonly">
          <Icon n="plus" /> Nouveau dossier
        </Link>
      </div>
      <form className="lg-search" method="get" role="search">
        <input name="q" defaultValue={q} placeholder="Société, client, référence" aria-label="Rechercher un dossier" type="search" />
        {s !== "tous" && <input type="hidden" name="s" value={s} />}
        <button className="lg-btn" type="submit">
          <Icon n="search" /> Rechercher
        </button>
      </form>
      <nav className="lg-seg" aria-label="Filtres">
        {ORDER.map((x) => (
          <Link key={x} href={url({ s: x === "tous" ? "" : x, p: "" })} aria-current={s === x ? "true" : undefined}>
            {STATE_LABELS[x]} <span className="mute">{counts[x]}</span>
          </Link>
        ))}
      </nav>

      {infos.length === 0 ? (
        <div className="lg-empty">
          <Icon n="folder" />
          <b>{q || s !== "tous" ? "Aucun dossier ne correspond" : "Aucun dossier pour le moment"}</b>
          {q || s !== "tous" ? (
            <Link href="/cabinet/dossiers" className="lg-link">Réinitialiser la recherche et les filtres</Link>
          ) : (
            <Link href="/cabinet/dossiers/importer" className="lg-btn primary">Créer le premier dossier</Link>
          )}
        </div>
      ) : (
        <ul className="lg-list">
          {infos.map(({ row: r, situation: sit }) => (
            <li key={r.id}>
              <Link href={withBack(`/cabinet/dossiers/${r.id}`, here)} className="lg-act">
                <span className={`ico ${COLOR[sit.state]}`}>
                  <Icon n={ICON[sit.state]} />
                </span>
                <span className="txt">
                  <b>{nameOf(r.name)}</b>
                  <small>{formalite(r.forme)} · {r.ref}</small>
                  <small>{sit.state === "attente" ? `${sit.actor} : ${sit.expected}` : sit.headline}</small>
                </span>
                <span className={`lg-pill ${COLOR[sit.state]}`}>{sit.short}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="lg-pager">
        <span className="mute">{total} dossier{total > 1 ? "s" : ""}{capped ? " (200 plus récents, affinez la recherche)" : ""}</span>
        {pages > 1 && (
          <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {p > 1 && <Link className="lg-btn sm" href={url({ p: p - 1 > 1 ? String(p - 1) : "" })}>Précédent</Link>}
            <span className="mute">{p} / {pages}</span>
            {p < pages && <Link className="lg-btn sm" href={url({ p: String(p + 1) })}>Suivant</Link>}
          </span>
        )}
      </div>
    </div>
  );
}
