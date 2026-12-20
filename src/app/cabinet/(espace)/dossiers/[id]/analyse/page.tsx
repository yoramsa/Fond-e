import Link from "next/link";
import { notFound } from "next/navigation";
import Ring from "@/components/v2/Ring";
import Icon from "@/components/v2/Icon";
import AnalysisLive from "@/components/v2/AnalysisLive";
import { documentStates, isReading } from "@/lib/import/analyze";
import { getCabinetSession } from "@/lib/supabase/session";
import { getDossierActions } from "@/lib/v2/dossierActions";
import { actionsLabel } from "@/lib/v2/buildActions";
import { nameOf } from "@/lib/v2/format";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function Analyse({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, cabinetId } = await getCabinetSession();
  const states = await documentStates(supabase, id);
  if (states.some(isReading)) {
    const { data: d } = await supabase.from("dossiers").select("id").eq("id", id).maybeSingle();
    if (!d) notFound();
    return (
      <div className="lg-page">
        <Link href={`/cabinet/dossiers/${id}`} className="lg-back"><Icon n="back" /> Dossier</Link>
        <AnalysisLive dossierId={id} initial={states} />
      </div>
    );
  }
  const info = await getDossierActions(supabase, id, { cabinetId: cabinetId ?? undefined });
  if (!info) notFound();
  const n = info.actions.length;
  const unreadable = states.filter((s) => s.state === "illisible").length;
  return (
    <div className="lg-page">
      <Link href={`/cabinet/dossiers/${id}`} className="lg-back"><Icon n="back" /> {nameOf(info.dossier.name)} · {info.dossier.ref}</Link>
      <section className="lg-card" style={{ justifyItems: "center", textAlign: "center" }}>
        <Ring state="done" />
        <h1 style={{ fontSize: "1.25rem" }}>Analyse terminée</h1>
        <p className="mute">
          {info.readCount} document{info.readCount > 1 ? "s" : ""} analysé{info.readCount > 1 ? "s" : ""}
          {unreadable > 0 ? `, ${unreadable} illisible${unreadable > 1 ? "s" : ""}` : ""} · {info.foundCount} information{info.foundCount > 1 ? "s" : ""} trouvée{info.foundCount > 1 ? "s" : ""}.
        </p>
      </section>
      {n > 0 ? (
        <section className="lg-card">
          <h2>{n} action{n > 1 ? "s" : ""} pour avancer</h2>
          <ul className="lg-docs">
            {info.actions.map((a) => (
              <li key={a.id}>
                <span className="lg-dot warn" />
                <span className="n" style={{ whiteSpace: "normal" }}>{a.title}</span>
              </li>
            ))}
          </ul>
          <Link href={`/cabinet/dossiers/${id}/actions`} className="lg-btn primary block">{actionsLabel(n)}</Link>
        </section>
      ) : (
        <section className="lg-card">
          <p>Aucune action n&apos;est nécessaire : Légalgo poursuit le dossier automatiquement.</p>
          <Link href={`/cabinet/dossiers/${id}`} className="lg-btn primary block">Ouvrir le dossier</Link>
        </section>
      )}
    </div>
  );
}
