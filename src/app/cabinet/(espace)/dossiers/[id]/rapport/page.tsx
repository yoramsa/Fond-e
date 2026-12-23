import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import DossierFrame from "@/components/v2/DossierFrame";
import Icon from "@/components/v2/Icon";
import { getCabinetSession } from "@/lib/supabase/session";
import { getDossierActions } from "@/lib/v2/dossierActions";
import { withBack } from "@/lib/v2/backLink";
import type { ActionItem } from "@/lib/v2/buildActions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TONE: Record<ActionItem["kind"], { icon: string; tone: string; detail: string }> = {
  illisible: { icon: "bad", tone: "bad", detail: "Document illisible : remplacez-le par un meilleur scan." },
  echec: { icon: "warn", tone: "bad", detail: "Une étape a échoué et doit être réessayée." },
  signature: { icon: "warn", tone: "warn", detail: "Signature à confirmer par le cabinet, Légalgo ne peut pas le vérifier seul." },
  conflit: { icon: "warn", tone: "warn", detail: "Des documents se contredisent sur cette information." },
  incoherence: { icon: "warn", tone: "warn", detail: "Une incohérence a été détectée entre des informations du dossier." },
  saisie: { icon: "warn", tone: "warn", detail: "Information introuvable dans les documents lus : saisie manuelle nécessaire." },
  confirmer: { icon: "warn", tone: "", detail: "Information lue automatiquement, à confirmer par le cabinet." },
  valider: { icon: "warn", tone: "", detail: "Validation du cabinet nécessaire pour continuer." },
  lancer: { icon: "warn", tone: "", detail: "Étape automatique prête, à déclencher par le cabinet (mode assisté)." },
};

export default async function Rapport({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ b?: string }> }) {
  const [{ id }, { b }] = await Promise.all([params, searchParams]);
  const { supabase, cabinetId } = await getCabinetSession();
  const info = await getDossierActions(supabase, id, { cabinetId: cabinetId ?? undefined });
  if (!info) notFound();
  if (info.analysing) redirect(withBack(`/cabinet/dossiers/${id}/analyse`, b));
  const { data: rules } = await supabase
    .from("dossier_rule_results")
    .select("status, legal_rules!inner(description, severity)")
    .eq("dossier_id", id)
    .eq("status", "non_conforme");
  const legalFindings = (rules ?? []) as unknown as { legal_rules: { description: string; severity: string } }[];

  return (
    <DossierFrame id={id} tab="rapport" b={b} situation={info.situation}>
      <section className="lg-card">
        <div className="ov-section-head" style={{ padding: 0 }}>
          <div>
            <h2>Rapport de contrôle</h2>
            <p className="mute">Contrôles de saisie, de cohérence et présence des pièces — pas un audit juridique automatisé.</p>
          </div>
          <span className={`lg-pill ${info.actions.length ? "warn" : "ok"}`}>
            {info.actions.length ? `${info.actions.length} point(s) à traiter` : "Rien à traiter"}
          </span>
        </div>

        {info.actions.length === 0 ? (
          <div className="quiet" style={{ marginTop: 16 }}>
            <Icon n="circlecheck" /> Aucun point à traiter actuellement.
          </div>
        ) : (
          <div style={{ marginTop: 10 }}>
            {info.actions.map((a) => {
              const t = TONE[a.kind];
              return (
                <div className="dos-finding" key={a.id}>
                  <div className="priority-mark" style={{ background: t.tone === "bad" ? "#fdeceb" : "#fff0d7", color: t.tone === "bad" ? "#b3261e" : "#ad7429" }}>
                    <Icon n="warn" />
                  </div>
                  <div>
                    <b>{a.title}</b>
                    <p>{"detail" in a && a.detail ? a.detail : t.detail}</p>
                  </div>
                  <Link href={withBack(`/cabinet/dossiers/${id}/actions`, b)} className="lg-btn secondary">Traiter</Link>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="lg-card space-top">
        <h2>Contrôles juridiques (moteur de règles)</h2>
        <p className="mute">Catalogue de règles versionné, appliqué à la source de données unique du dossier — non exhaustif, à valider juridiquement.</p>
        {legalFindings.length === 0 ? (
          <div className="quiet"><Icon n="circlecheck" /> Aucune règle non conforme active.</div>
        ) : (
          <ul className="lg-docs">
            {legalFindings.map((r, i) => (
              <li key={i}>
                <Icon n="warn" />
                <span className="n">{r.legal_rules.description}</span>
                <span className={`lg-pill ${r.legal_rules.severity === "bloquant" ? "bad" : "warn"}`}>{r.legal_rules.severity}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </DossierFrame>
  );
}
