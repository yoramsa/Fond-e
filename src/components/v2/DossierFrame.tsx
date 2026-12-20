import Link from "next/link";
import { notFound } from "next/navigation";
import Icon from "./Icon";
import { getCabinetSession } from "@/lib/supabase/session";
import { getDashboardSummary } from "@/lib/workflow/dashboard";
import { formalite, nameOf } from "@/lib/v2/format";
import { getInbox, infosFor } from "@/lib/v2/inbox";
import { safeBack, withBack } from "@/lib/v2/backLink";
import { NATURE_LABEL, type Situation } from "@/lib/v2/situation";

export type Tab = "resume" | "actions" | "documents" | "historique";
const PILL: Record<Situation["state"], string> = { action: "warn", analyse: "proc", attente: "", termine: "ok" };

export default async function DossierFrame({ id, tab, b, situation, children }: { id: string; tab: Tab; b?: string; situation?: Situation; children: React.ReactNode }) {
  const { supabase, cabinetId } = await getCabinetSession();
  if (!cabinetId) notFound();
  const [{ data: d }, { count }, inbox] = await Promise.all([
    supabase.from("dossiers").select("id, ref, societe_nom, forme, is_demo").eq("id", id).eq("cabinet_id", cabinetId).maybeSingle(),
    supabase.from("pieces").select("id", { count: "exact", head: true }).eq("dossier_id", id).not("storage_path", "is", null).not("status", "in", "(quarantaine,doublon,manquante)"),
    getInbox(supabase, cabinetId),
  ]);
  if (!d) notFound();
  let sit = situation ?? inbox.byId.get(id)?.situation;
  if (!sit) {
    const { rows } = await getDashboardSummary(supabase, cabinetId, { ids: [id] });
    sit = rows[0] ? (await infosFor(supabase, cabinetId, rows))[0].situation : undefined;
  }
  const actions = inbox.byId.get(id)?.actions.length ?? 0;
  const base = `/cabinet/dossiers/${id}`;
  const tabs: { id: Tab; label: string; href: string; n?: number }[] = [
    { id: "resume", label: "Résumé", href: base },
    { id: "actions", label: "Actions", href: `${base}/actions`, n: actions },
    { id: "documents", label: "Documents", href: `${base}/documents`, n: count ?? 0 },
    { id: "historique", label: "Historique", href: `${base}/historique` },
  ];
  const name = nameOf(d.societe_nom);
  return (
    <div className="lg-page lg-dos">
      <Link href={safeBack(b)} className="lg-back">
        <Icon n="back" /> {b?.startsWith("/cabinet/dossiers") || !b ? "Dossiers" : "À traiter"}
      </Link>
      <header className="lg-dhead">
        <span className="lg-mono" aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
        <div className="grow">
          <h1 title={name}>{name}</h1>
          <p className="mute">{formalite(d.forme)} · {d.ref}</p>
        </div>
        {sit && <span className={`lg-pill ${PILL[sit.state]}`}>{sit.short}</span>}
        {d.is_demo && <span className="lg-pill demo">Démonstration</span>}
      </header>
      <nav className="lg-tabs" aria-label="Sections du dossier">
        {tabs.map((t) => (
          <Link key={t.id} href={withBack(t.href, b)} aria-current={t.id === tab ? "page" : undefined}>
            {t.label}
            {t.n ? <span className="lg-badge">{t.n}</span> : null}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}

export function SituationCard({ s, children }: { s: Situation; children?: React.ReactNode }) {
  return (
    <section className="lg-card lg-sit" aria-live="polite">
      <div style={{ display: "grid", gap: 6 }}>
        <span className={`lg-pill ${PILL[s.state]}`} style={{ justifySelf: "start" }}>{s.short}</span>
        <h2>{s.headline}</h2>
        <p className="mute">{s.detail}</p>
      </div>
      <dl className="lg-next">
        <div><dt>Qui doit agir ?</dt><dd>{s.actor}</dd></div>
        <div><dt>Ce qu&apos;on attend</dt><dd>{s.expected}</dd></div>
        <div><dt>Prochaine étape</dt><dd>{s.next}</dd></div>
      </dl>
      <p className={`lg-note${s.nature === "reel" ? "" : " warn"}`}>
        <b>{NATURE_LABEL[s.nature]}.</b> {s.natureNote ?? (s.nature === "reel" ? "Cette étape est réellement effectuée par Légalgo." : "")}
      </p>
      {children}
    </section>
  );
}
