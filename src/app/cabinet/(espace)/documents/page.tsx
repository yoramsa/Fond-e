import Link from "next/link";
import Icon from "@/components/v2/Icon";
import Viewer from "@/components/v2/Viewer";
import { getCabinetSession } from "@/lib/supabase/session";
import { kindLabel, nameOf } from "@/lib/v2/format";

export const dynamic = "force-dynamic";
const SIZE = 40;
const TABS = [
  { id: "", label: "Tous" },
  { id: "recus", label: "Reçus" },
  { id: "generes", label: "Générés" },
];
const clean = (q: string) => q.replace(/[%,()*\\]/g, " ").trim().slice(0, 80);

type Row = { id: string; dossier_id: string; kind: string; status: string; original_filename: string | null; content_type: string | null; created_at: string; dossiers: { societe_nom: string | null; ref: string } };

export default async function Documents({ searchParams }: { searchParams: Promise<{ q?: string; t?: string; p?: string; d?: string }> }) {
  const [{ supabase, cabinetId }, sp] = await Promise.all([getCabinetSession(), searchParams]);
  if (!cabinetId) return <div className="lg-page">Aucun cabinet associé à ce compte.</div>;
  const q = sp.q ?? "";
  const t = sp.t === "recus" || sp.t === "generes" ? sp.t : "";
  const p = Math.max(1, Number.parseInt(sp.p ?? "1", 10) || 1);
  const term = clean(q);

  let query = supabase
    .from("pieces")
    .select("id, dossier_id, kind, status, original_filename, content_type, created_at, dossiers!inner(societe_nom, ref, cabinet_id)", { count: "exact" })
    .eq("dossiers.cabinet_id", cabinetId)
    .not("storage_path", "is", null)
    .not("status", "in", "(quarantaine,doublon,manquante)")
    .order("created_at", { ascending: false })
    .range((p - 1) * SIZE, p * SIZE - 1);
  if (t === "generes") query = query.eq("kind", "projet_statuts");
  if (t === "recus") query = query.neq("kind", "projet_statuts");
  if (term) {
    const { data: ds } = await supabase.from("dossiers").select("id").eq("cabinet_id", cabinetId).or(`societe_nom.ilike.%${term}%,ref.ilike.%${term}%,client_email.ilike.%${term}%`).limit(100);
    const ids = (ds ?? []).map((x) => x.id as string);
    query = query.or(`original_filename.ilike.%${term}%${ids.length ? `,dossier_id.in.(${ids.join(",")})` : ""}`);
  }
  const { data, count } = await query;
  const rows = (data ?? []) as unknown as Row[];
  const groups = new Map<string, { name: string; ref: string; items: Row[] }>();
  for (const r of rows) {
    const g = groups.get(r.dossier_id) ?? { name: nameOf(r.dossiers.societe_nom), ref: r.dossiers.ref, items: [] };
    g.items.push(r);
    groups.set(r.dossier_id, g);
  }

  let sel: { id: string; dossier_id: string; name: string; kind: "pdf" | "image" | "other"; dossierName: string } | null = null;
  if (sp.d) {
    const { data: s } = await supabase.from("pieces").select("id, dossier_id, original_filename, content_type, kind, dossiers!inner(societe_nom, ref, cabinet_id)").eq("id", sp.d).eq("dossiers.cabinet_id", cabinetId).maybeSingle();
    if (s) {
      const name = s.original_filename ?? kindLabel(s.kind);
      const ct = s.content_type ?? "";
      const dos = s.dossiers as unknown as { societe_nom: string | null; ref: string };
      sel = { id: s.id, dossier_id: s.dossier_id, name, kind: /pdf/.test(ct) || /\.pdf$/i.test(name) ? "pdf" : /image|\.(jpe?g|png)$/i.test(ct + name) ? "image" : "other", dossierName: `${nameOf(dos.societe_nom)} · ${dos.ref}` };
    }
  }
  const url = (o: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, t, ...o })) if (v) u.set(k, v);
    const s = u.toString();
    return `/cabinet/documents${s ? `?${s}` : ""}`;
  };
  const pages = Math.max(1, Math.ceil((count ?? 0) / SIZE));

  return (
    <div className="lg-page wide">
      <div className="lg-head">
        <h1>Documents</h1>
        <Link href="/cabinet/dossiers/importer" className="lg-btn primary lg-mobonly"><Icon n="plus" /> Nouveau dossier</Link>
      </div>
      <form className="lg-search" method="get" role="search">
        <input name="q" defaultValue={q} placeholder="Société, référence, nom de fichier" aria-label="Rechercher un document" type="search" />
        {t && <input type="hidden" name="t" value={t} />}
        <button className="lg-btn" type="submit"><Icon n="search" /> Rechercher</button>
      </form>
      <nav className="lg-seg" aria-label="Type de document">
        {TABS.map((x) => (
          <Link key={x.id} href={url({ t: x.id, p: "" })} aria-current={t === x.id ? "true" : undefined}>{x.label}</Link>
        ))}
      </nav>
      <div className={`lg-split${sel ? " has-d" : ""}`}>
        <div className="lg-listcol" style={{ display: "grid", gap: 12 }}>
          {rows.length === 0 ? (
            <div className="lg-empty">
              <Icon n="doc" />
              <b>{term || t ? "Aucun document ne correspond" : "Aucun document pour le moment"}</b>
              {term || t ? <Link href="/cabinet/documents" className="lg-link">Réinitialiser la recherche et les filtres</Link> : <Link href="/cabinet/dossiers/importer" className="lg-btn primary lg-mobonly">Importer des documents</Link>}
            </div>
          ) : (
            [...groups.entries()].map(([id, g]) => (
              <details key={id} className="fold" open>
                <summary>
                  <span style={{ flex: 1, minWidth: 0 }}>{g.name} <span className="mute" style={{ fontWeight: 500 }}>· {g.ref}</span></span>
                  <span className="lg-badge">{g.items.length}</span>
                </summary>
                <ul className="lg-docs">
                  {g.items.map((r) => (
                    <li key={r.id}>
                      <Icon n="doc" />
                      <Link href={url({ d: r.id })} className="n" aria-current={sel?.id === r.id ? "true" : undefined} style={{ textDecoration: "none" }} title={r.original_filename ?? ""}>
                        {r.original_filename ?? kindLabel(r.kind)}
                      </Link>
                      <span className={`lg-pill ${r.kind === "projet_statuts" ? "ok" : ""}`}>{r.kind === "projet_statuts" ? "Généré" : kindLabel(r.kind)}</span>
                    </li>
                  ))}
                </ul>
              </details>
            ))
          )}
          <div className="lg-pager">
            <span className="mute">{count ?? 0} document{(count ?? 0) > 1 ? "s" : ""}</span>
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
          {sel ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Link href={url({})} className="lg-back lg-back-m"><Icon n="back" /> Documents</Link>
              <p className="mute">{sel.dossierName}</p>
              <Viewer src={`/cabinet/dossiers/${sel.dossier_id}/pieces/${sel.id}`} name={sel.name} kind={sel.kind} />
            </div>
          ) : (
            <div className="lg-empty">Sélectionnez un document pour l&apos;afficher.</div>
          )}
        </div>
      </div>
    </div>
  );
}
