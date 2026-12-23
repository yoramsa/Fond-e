import Link from "next/link";
import { notFound } from "next/navigation";
import Icon from "./Icon";
import { getCabinetSession } from "@/lib/supabase/session";
import { getDashboardSummary } from "@/lib/workflow/dashboard";
import { formalite, nameOf } from "@/lib/v2/format";
import { getInbox, infosFor } from "@/lib/v2/inbox";
import { safeBack, withBack } from "@/lib/v2/backLink";
import { NATURE_LABEL, type Situation } from "@/lib/v2/situation";

export type Tab = "overview" | "rapport" | "documents" | "deroulement" | "historique";
const PILL: Record<Situation["state"], string> = { action: "warn", analyse: "proc", attente: "", termine: "ok" };

type StepRow = { position: number; title: string; status: string };

export default async function DossierFrame({
  id,
  tab,
  b,
  situation,
  children,
}: {
  id: string;
  tab: Tab | null;
  b?: string;
  situation?: Situation;
  children: React.ReactNode;
}) {
  const { supabase, cabinetId } = await getCabinetSession();
  if (!cabinetId) notFound();
  const [{ data: d }, { count }, { data: stepRows }, inbox] = await Promise.all([
    supabase.from("dossiers").select("id, ref, societe_nom, forme, is_demo, created_at").eq("id", id).eq("cabinet_id", cabinetId).maybeSingle(),
    supabase.from("pieces").select("id", { count: "exact", head: true }).eq("dossier_id", id).not("storage_path", "is", null).not("status", "in", "(quarantaine,doublon,manquante)"),
    supabase.from("dossier_workflow_steps").select("status, workflow_step_definitions!inner(position, title)").eq("dossier_id", id),
    getInbox(supabase, cabinetId),
  ]);
  if (!d) notFound();
  let sit = situation ?? inbox.byId.get(id)?.situation;
  if (!sit) {
    const { rows } = await getDashboardSummary(supabase, cabinetId, { ids: [id] });
    sit = rows[0] ? (await infosFor(supabase, cabinetId, rows))[0].situation : undefined;
  }
  const actionCount = inbox.byId.get(id)?.actions.length ?? 0;
  const steps: StepRow[] = ((stepRows ?? []) as unknown as { status: string; workflow_step_definitions: { position: number; title: string } }[])
    .map((s) => ({ position: s.workflow_step_definitions.position, title: s.workflow_step_definitions.title, status: s.status }))
    .sort((a, b2) => a.position - b2.position);
  const firstOpenIndex = steps.findIndex((s) => s.status !== "terminee");

  const base = `/cabinet/dossiers/${id}`;
  const tabs: { id: Tab; label: string; href: string; n?: number }[] = [
    { id: "overview", label: "Vue d'ensemble", href: base },
    { id: "rapport", label: "Rapport de contrôle", href: `${base}/rapport`, n: actionCount },
    { id: "documents", label: "Documents", href: `${base}/documents`, n: count ?? 0 },
    { id: "deroulement", label: "Déroulement", href: `${base}/deroulement` },
    { id: "historique", label: "Historique", href: `${base}/historique` },
  ];
  const name = nameOf(d.societe_nom);
  const back = safeBack(b);

  return (
    <div>
      <Link href={back} className="lg-back dos-back">
        <Icon n="back" /> {back === "/cabinet/dossiers" ? "Tous les dossiers" : "Mes actions"}
      </Link>
      <header className="dos-head">
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <span className="ov-avatar lg" aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
          <div>
            <div className="dos-head-meta">
              {d.ref} · {formalite(d.forme)}
              {d.is_demo && <span className="lg-pill demo">Démo fictive</span>}
            </div>
            <h1>{name}</h1>
          </div>
        </div>
        <div className="dos-head-actions">
          {sit && <span className={`lg-pill ${PILL[sit.state]}`}>{sit.short}</span>}
        </div>
      </header>

      {steps.length > 0 && (
        <nav className="dos-stepper" aria-label="Avancement du dossier">
          {steps.map((s, i) => (
            <div key={s.title} className={`dos-step ${s.status === "terminee" ? "done" : firstOpenIndex === i ? "active" : ""}`}>
              <span className="dos-step-circle">{s.status === "terminee" ? <Icon n="check" /> : i + 1}</span>
              <span>{s.title}</span>
            </div>
          ))}
        </nav>
      )}

      <nav className="dos-tabs" aria-label="Sections du dossier">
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
    <section className={`next-action ${s.state === "action" ? "needs-action" : ""}`} aria-live="polite">
      <div className="next-action-top">
        <span className="action-kicker">
          {s.state === "action" ? "VOTRE PROCHAINE ACTION" : s.state === "termine" ? "TERMINÉ" : s.actor === "Légalgo" ? "ACTUELLEMENT CHEZ LÉGALGO" : "EN ATTENTE"}
        </span>
        <span className={`ov-icon ${s.state === "action" ? "amber" : "gray"}`}>
          <Icon n={s.state === "action" ? "warn" : s.state === "termine" ? "circlecheck" : "clock"} />
        </span>
      </div>
      <h2>{s.headline}</h2>
      <p>{s.detail}</p>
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
