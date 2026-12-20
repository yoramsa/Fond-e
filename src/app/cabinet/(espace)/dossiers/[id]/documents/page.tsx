import Link from "next/link";
import AddPieces from "@/components/cabinet/AddPieces";
import DossierFrame from "@/components/v2/DossierFrame";
import Icon from "@/components/v2/Icon";
import Viewer from "@/components/v2/Viewer";
import { documentStates } from "@/lib/import/analyze";
import { getCabinetSession } from "@/lib/supabase/session";
import { withBack } from "@/lib/v2/backLink";
import { docxToText } from "@/lib/v2/docxText";
import { kindLabel } from "@/lib/v2/format";
import { depotPrefixAction, addDepotAction } from "../actions";

export const dynamic = "force-dynamic";

const TABS = [
  { id: "", label: "Tous" },
  { id: "recus", label: "Reçus" },
  { id: "generes", label: "Générés" },
];
const STATE: Record<string, { t: string; c: string }> = { lu: { t: "Lu", c: "ok" }, illisible: { t: "Illisible", c: "bad" }, en_cours: { t: "Lecture en cours", c: "proc" }, en_attente: { t: "En attente de lecture", c: "" } };
const fmt = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });

export default async function Documents({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string; d?: string; b?: string; from?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { supabase } = await getCabinetSession();
  const t = sp.t === "recus" || sp.t === "generes" ? sp.t : "";
  const { data } = await supabase
    .from("pieces")
    .select("id, kind, status, original_filename, content_type, created_at")
    .eq("dossier_id", id)
    .not("storage_path", "is", null)
    .not("status", "in", "(quarantaine,doublon,manquante)")
    .order("created_at", { ascending: false });
  const all = data ?? [];
  const states = new Map((await documentStates(supabase, id)).map((s) => [s.id, s]));
  const list = all.filter((p) => (t === "generes" ? p.kind === "projet_statuts" : t === "recus" ? p.kind !== "projet_statuts" : true));
  const url = (o: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ t, ...o })) if (v) u.set(k, v);
    const s = u.toString();
    return withBack(`/cabinet/dossiers/${id}/documents${s ? `?${s}` : ""}`, sp.b);
  };
  const sel = sp.d ? all.find((p) => p.id === sp.d) : undefined;
  let viewer: React.ReactNode = null;
  if (sel) {
    const name = sel.original_filename ?? kindLabel(sel.kind);
    const ct = sel.content_type ?? "";
    const kind = /pdf/.test(ct) || /\.pdf$/i.test(name) ? "pdf" : /image|\.(jpe?g|png)$/i.test(ct + name) ? "image" : "other";
    const src = `/cabinet/dossiers/${id}/pieces/${sel.id}`;
    let text: string | null = null;
    if (kind === "other") {
      const { data: ex } = await supabase.from("document_text_extracts").select("extracted_text, unreadable").eq("piece_id", sel.id).maybeSingle();
      text = ex && !ex.unreadable && ex.extracted_text ? String(ex.extracted_text).slice(0, 20000) : null;
      if (!text && /\.docx$/i.test(name)) {
        const { data: full } = await supabase.from("pieces").select("storage_path").eq("id", sel.id).eq("dossier_id", id).maybeSingle();
        if (full?.storage_path) {
          const { data: blob } = await supabase.storage.from("pieces").download(full.storage_path);
          if (blob && blob.size < 8_000_000) text = docxToText(new Uint8Array(await blob.arrayBuffer()))?.slice(0, 40000) ?? null;
        }
      }
    }
    const back = sp.from === "actions" ? withBack(`/cabinet/dossiers/${id}/actions`, sp.b) : url({ d: undefined });
    viewer = (
      <section style={{ display: "grid", gap: 10 }} aria-label={`Aperçu de ${name}`}>
        <Link href={back} className="lg-back"><Icon n="back" /> {sp.from === "actions" ? "Retour aux actions" : "Liste des documents"}</Link>
        <Viewer src={src} name={name} kind={kind} />
        {kind === "other" && (
          <div className="lg-card">
            {text ? (
              <>
                <h2>Contenu du document</h2>
                <p className="lg-note">Texte du fichier, affiché sans mise en page (titres, tableaux et mise en forme non reproduits). L&apos;original reste disponible en téléchargement.</p>
                <div className="lg-text">{text}</div>
              </>
            ) : (
              <p className="lg-note">Ce format ne s&apos;affiche pas dans le navigateur et aucun texte n&apos;a été extrait. Téléchargez l&apos;original pour le consulter.</p>
            )}
          </div>
        )}
      </section>
    );
  }

  return (
    <DossierFrame id={id} tab="documents" b={sp.b}>
      {viewer ?? (
        <>
          <nav className="lg-seg" aria-label="Type de document">
            {TABS.map((x) => (
              <Link key={x.id} href={url({ t: x.id || undefined })} aria-current={t === x.id ? "true" : undefined}>{x.label}</Link>
            ))}
          </nav>
          {list.length === 0 ? (
            <div className="lg-empty">
              <Icon n="doc" />
              <b>{all.length === 0 ? "Aucun document dans ce dossier" : "Aucun document de ce type"}</b>
              <span>{all.length === 0 ? "Ajoutez les pièces reçues du client : Légalgo les lira et ne refera que les contrôles concernés." : "Changez de filtre pour voir les autres documents."}</span>
            </div>
          ) : (
            <ul className="lg-list">
              {list.map((p) => {
                const st = p.kind === "projet_statuts" ? { t: "Généré par Légalgo", c: "ok" } : STATE[states.get(p.id)?.state ?? "lu"] ?? STATE.lu;
                return (
                  <li key={p.id}>
                    <div className="lg-act">
                      <span className="ico"><Icon n="doc" /></span>
                      <span className="txt">
                        <b>{p.original_filename ?? kindLabel(p.kind)}</b>
                        <small>{kindLabel(p.kind)} · {fmt(p.created_at)}</small>
                        <span><span className={`lg-pill ${st.c}`}>{st.t}</span></span>
                      </span>
                      <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <Link className="lg-btn sm" href={url({ d: p.id })}>Voir</Link>
                        <a className="lg-btn sm" href={`/cabinet/dossiers/${id}/pieces/${p.id}`} download aria-label="Télécharger"><Icon n="download" /></a>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <section className="lg-card" id="ajouter">
            <h2>Ajouter des documents à ce dossier</h2>
            <p className="mute">PDF, photos, Word ou Excel. Un seul document ajouté ne relance que les vérifications qui en dépendent.</p>
            <AddPieces actions={{ prefix: depotPrefixAction.bind(null, id), add: addDepotAction.bind(null, id) }} />
          </section>
        </>
      )}
    </DossierFrame>
  );
}
