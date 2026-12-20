import Link from "next/link";
import Icon from "@/components/v2/Icon";
import { getCabinetSession } from "@/lib/supabase/session";
import { getSummaryOnce } from "@/lib/v2/summary";
import { needsAttention } from "@/lib/v2/dossierPage";
import { getDossierActions } from "@/lib/v2/dossierActions";
import { formalite, nameOf } from "@/lib/v2/format";

export const dynamic = "force-dynamic";

const FILTERS = [
  { id: "", label: "Tous les dossiers à traiter" },
  { id: "valider", label: "À valider" },
  { id: "pieces", label: "Documents manquants" },
  { id: "echec", label: "En échec" },
];
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export default async function AFaire({ searchParams }: { searchParams: Promise<{ q?: string; f?: string }> }) {
  const [{ supabase, cabinetId, fullName }, { q = "", f = "" }] = await Promise.all([getCabinetSession(), searchParams]);
  if (!cabinetId) return <div className="lg-page">Aucun cabinet associé à ce compte.</div>;
  const { rows } = await getSummaryOnce(supabase, cabinetId);
  const term = norm(q.trim());
  const match = (r: (typeof rows)[number]) => !term || norm(`${r.name} ${r.ref} ${r.client ?? ""}`).includes(term);
  const byFilter = (r: (typeof rows)[number]) => (f === "valider" ? r.next?.need === "valider" : f === "pieces" ? r.missingPieces > 0 : f === "echec" ? r.next?.need === "echec" : true);
  const todo = rows.filter(needsAttention);
  const shown = todo.filter(match).filter(byFilter);
  const auto = rows.filter((r) => !r.done && !needsAttention(r)).length;

  const detail = new Map(
    (await Promise.all(shown.slice(0, 20).map(async (r) => [r.id, await getDossierActions(supabase, r.id, { reconcile: false })] as const))).filter(([, d]) => d)
  );
  const first = (fullName.split(" ")[0] ?? "").trim();

  return (
    <div className="lg-page">
      <div className="lg-head">
        <div style={{ display: "grid", gap: 4 }}>
          <h1>{first ? `Bonjour ${first}` : "Bonjour"}</h1>
          <p className="lg-hello">
            <i className="lg-dot" />
            {auto > 0 ? `${auto} dossier${auto > 1 ? "s" : ""} avance${auto > 1 ? "nt" : ""} automatiquement` : "Aucun dossier ne progresse seul pour le moment"}
          </p>
        </div>
        <Link href="/cabinet/dossiers/importer" className="lg-btn primary lg-mobonly">
          <Icon n="plus" /> Nouveau dossier
        </Link>
      </div>

      <div className="lg-head">
        <h2>
          À traiter <span className="lg-badge">{todo.length}</span>
        </h2>
        <form className="lg-search" method="get" role="search">
          <input name="q" defaultValue={q} placeholder="Société, référence, client" aria-label="Rechercher un dossier" type="search" />
          {f && <input type="hidden" name="f" value={f} />}
          <details className="lg-filter">
            <summary aria-label="Filtres">
              <Icon n="filter" /> Filtres
            </summary>
            <div className="pop">
              {FILTERS.map((x) => (
                <Link key={x.id} href={`/cabinet?${new URLSearchParams({ ...(q ? { q } : {}), ...(x.id ? { f: x.id } : {}) })}`} aria-current={f === x.id ? "true" : undefined}>
                  {x.label}
                </Link>
              ))}
            </div>
          </details>
        </form>
      </div>

      {shown.length === 0 ? (
        <div className="lg-empty">
          <Icon n="circlecheck" />
          <b>{todo.length === 0 ? "Rien à traiter pour le moment" : "Aucun résultat"}</b>
          <span>{todo.length === 0 ? "Les dossiers avancent seuls, vous serez prévenu dès qu'une action vous attend." : "Aucun dossier à traiter ne correspond à cette recherche."}</span>
          {todo.length > 0 && (
            <Link href="/cabinet" className="lg-link">
              Réinitialiser la recherche et les filtres
            </Link>
          )}
        </div>
      ) : (
        <ul className="lg-list">
          {shown.map((r) => {
            const d = detail.get(r.id);
            const n = d?.actions.length ?? 0;
            const analysing = d?.analysing ?? false;
            const href = analysing ? `/cabinet/dossiers/${r.id}/analyse` : `/cabinet/dossiers/${r.id}/traiter`;
            const sub = analysing ? "Analyse des documents en cours" : n > 0 ? `${d!.actions[0].title}${n > 1 ? ` · +${n - 1} autre${n > 2 ? "s" : ""}` : ""}` : r.next ? r.next.title : "À examiner";
            return (
              <li key={r.id}>
                <Link href={href} className="lg-row">
                  <span className={`ico ${analysing ? "proc" : r.next?.need === "echec" ? "bad" : "warn"}`}>
                    <Icon n={analysing ? "doc" : "warn"} />
                  </span>
                  <span className="txt">
                    <b>{nameOf(r.name)}</b>
                    <small>
                      {formalite(r.forme)} · {r.ref}
                    </small>
                    <small>{sub}</small>
                  </span>
                  <span className="chev"><Icon n="chev" /></span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {shown.length > 20 && <p className="mute">Le détail des actions est affiché pour les 20 premiers dossiers ; ouvrez un dossier pour voir les autres.</p>}
    </div>
  );
}
