import Link from "next/link";
import { notFound } from "next/navigation";
import Icon from "@/components/v2/Icon";
import { getCabinetSession } from "@/lib/supabase/session";
import { nameOf } from "@/lib/v2/format";

export const dynamic = "force-dynamic";

export default async function Actes({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await getCabinetSession();
  const { data: d } = await supabase.from("dossiers").select("id, ref, societe_nom, is_demo").eq("id", id).maybeSingle();
  if (!d) notFound();
  const { data: acts } = await supabase.from("pieces").select("id, original_filename, created_at").eq("dossier_id", id).eq("kind", "projet_statuts").not("storage_path", "is", null).order("created_at", { ascending: false });
  const list = acts ?? [];
  return (
    <div className="lg-page">
      <Link href={`/cabinet/dossiers/${id}`} className="lg-back"><Icon n="back" /> {nameOf(d.societe_nom)} · {d.ref}</Link>
      {list.length === 0 ? (
        <div className="lg-empty">
          <Icon n="doc" />
          <b>Aucun acte préparé pour le moment</b>
          <span>Les actes apparaissent ici dès que Légalgo les a réellement générés.</span>
          <Link href={`/cabinet/dossiers/${id}`} className="lg-btn primary">Retour au dossier</Link>
        </div>
      ) : (
        <>
          <section className="lg-card" style={{ justifyItems: "center", textAlign: "center" }}>
            <span className="lg-ring done"><span className="orbit" /><svg viewBox="0 0 32 36" style={{ width: 32, height: 36, fill: "none", stroke: "#0f1b3d", strokeWidth: 2.4 }}><path d="M7 19l7 7 12-14" /></svg></span>
            <h1 style={{ fontSize: "1.25rem" }}>Vos actes sont prêts</h1>
            {d.is_demo && <span className="lg-pill demo">Démonstration</span>}
          </section>
          <ul className="lg-list">
            {list.map((a) => (
              <li key={a.id}>
                <div className="lg-row">
                  <span className="ico ok"><Icon n="doc" /></span>
                  <span className="txt"><b>{a.original_filename ?? "Projet de statuts"}</b><small>Document Word généré par Légalgo</small></span>
                  <a className="lg-btn sm primary" href={`/cabinet/dossiers/${id}/pieces/${a.id}`} download>Télécharger</a>
                </div>
              </li>
            ))}
          </ul>
          {d.is_demo && <p className="lg-note">Mode démonstration : aucune société n&apos;a été immatriculée, aucun dépôt ni aucune signature réels n&apos;ont eu lieu.</p>}
        </>
      )}
    </div>
  );
}
