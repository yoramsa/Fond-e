import Link from "next/link";
import { notFound } from "next/navigation";
import AddPieces from "@/components/cabinet/AddPieces";
import Icon from "@/components/v2/Icon";
import DossierFrame, { SituationCard } from "@/components/v2/DossierFrame";
import { getCabinetSession } from "@/lib/supabase/session";
import { getDossierActions } from "@/lib/v2/dossierActions";
import { actionsLabel } from "@/lib/v2/buildActions";
import { withBack } from "@/lib/v2/backLink";
import { depotPrefixAction, addDepotAction } from "./actions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const FIELD_LABELS: { key: string; label: string }[] = [
  { key: "societe.nom", label: "Dénomination sociale" },
  { key: "president.nom", label: "Président" },
  { key: "societe.activite", label: "Activité" },
  { key: "capital.montant", label: "Capital social (€)" },
];

export default async function Resume({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ b?: string }> }) {
  const [{ id }, { b }] = await Promise.all([params, searchParams]);
  const { supabase, cabinetId } = await getCabinetSession();
  const [info, { data: dossier }, { data: facts }, { data: rules }] = await Promise.all([
    getDossierActions(supabase, id, { cabinetId: cabinetId ?? undefined }),
    supabase.from("dossiers").select("client_email, created_at").eq("id", id).maybeSingle(),
    supabase.from("dossier_facts").select("field_key, raw_value, normalized_value, validation_status").eq("dossier_id", id),
    supabase.from("dossier_rule_results").select("id").eq("dossier_id", id).eq("status", "non_conforme"),
  ]);
  if (!info) notFound();
  const { situation: s } = info;
  const factByKey = new Map((facts ?? []).map((f) => [f.field_key as string, f]));
  const address = ["siege.adresse", "siege.code_postal", "siege.ville"]
    .map((k) => factByKey.get(k)?.normalized_value ?? factByKey.get(k)?.raw_value)
    .filter(Boolean)
    .join(" ");
  const money = (v: string | undefined) => (v && Number.isFinite(Number(v)) ? Number(v).toLocaleString("fr-FR", { style: "currency", currency: "EUR" }) : "Non renseigné");

  return (
    <DossierFrame id={id} tab="overview" b={b} situation={s}>
      <div className="dos-grid">
        <div className="dos-main">
          <SituationCard s={s}>
            {s.state === "action" && (
              <div className="inline-actions">
                <Link href={withBack(`/cabinet/dossiers/${id}/actions`, b)} className="lg-btn primary">
                  {actionsLabel(info.actions.length)}
                </Link>
              </div>
            )}
            {s.state === "analyse" && info.analysing && (
              <div className="inline-actions">
                <Link href={withBack(`/cabinet/dossiers/${id}/analyse`, b)} className="lg-btn primary">
                  Suivre l&apos;analyse
                </Link>
              </div>
            )}
            {s.state === "attente" && s.headline.startsWith("En attente de :") && (
              <details className="fold" open>
                <summary>Ajouter le document reçu</summary>
                <AddPieces actions={{ prefix: depotPrefixAction.bind(null, id), add: addDepotAction.bind(null, id) }} />
              </details>
            )}
          </SituationCard>

          <section className="lg-card">
            <div className="ov-section-head" style={{ padding: 0 }}>
              <h2>Informations du dossier</h2>
              <Link href={withBack(`/cabinet/dossiers/${id}/actions`, b)} className="text-btn">Corriger</Link>
            </div>
            <dl className="info-grid">
              {FIELD_LABELS.map(({ key, label }) => {
                const f = factByKey.get(key);
                const value = key === "capital.montant" ? money(f?.normalized_value ?? f?.raw_value) : f?.normalized_value || f?.raw_value || "Non renseigné";
                return (
                  <div key={key}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                );
              })}
              <div>
                <dt>Adresse du siège social</dt>
                <dd>{address || "Non renseigné"}</dd>
              </div>
              <div>
                <dt>E-mail du client</dt>
                <dd>{dossier?.client_email || "Non renseigné"}</dd>
              </div>
            </dl>
          </section>
        </div>

        <aside className="dos-side">
          <section className="lg-card">
            <h3>Contrôle du dossier</h3>
            <p className="mute">{info.actions.length ? `${info.actions.length} point(s) à traiter.` : "Aucune anomalie en attente de votre part."}</p>
            <Link href={withBack(`/cabinet/dossiers/${id}/rapport`, b)} className="lg-btn secondary block">Consulter le rapport</Link>
          </section>
          <section className="lg-card">
            <h3>Où en est-on ?</h3>
            <p className="mute">{(rules ?? []).length} règle(s) juridique(s) non conforme(s) actuellement.</p>
            <Link href={withBack(`/cabinet/dossiers/${id}/deroulement`, b)} className="lg-btn secondary block">Voir le déroulement</Link>
          </section>
          {info.confirmReception && (
            <section className="lg-card">
              <h3>Statuts signés reçus ?</h3>
              <p className="mute">Si le client vous a remis les statuts signés, confirmez-le dans le rapport de contrôle : le dossier reprend alors à l&apos;étape suivante.</p>
              <Link href={withBack(`/cabinet/dossiers/${id}/actions`, b)} className="lg-btn secondary block">Confirmer la réception</Link>
            </section>
          )}
          <section className="lg-card">
            <h3>Démarches hors Légalgo</h3>
            <p className="mute"><Icon n="shield" /> Certaines étapes (banque, greffe, annonce légale, Guichet unique) sont simulées ou restent à faire par le cabinet. Le détail figure dans le rapport et le déroulement.</p>
          </section>
        </aside>
      </div>
    </DossierFrame>
  );
}
