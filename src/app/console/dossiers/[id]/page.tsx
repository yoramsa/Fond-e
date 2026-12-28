import type { Metadata } from "next";
import Link from "@/components/ui/lien";
import { notFound } from "next/navigation";
import { Coherence } from "@/components/dossier/coherence";
import { Documents } from "@/components/dossier/documents";
import fiche from "@/components/dossier/fiche.module.css";
import { InfosDossier } from "@/components/dossier/infos";
import { PiecesAttendues } from "@/components/dossier/pieces-attendues";
import { JournalDossier } from "@/components/supervision/evenements";
import { Technique } from "@/components/supervision/fiche";
import styles from "@/components/supervision/supervision.module.css";
import { Icone } from "@/components/ui/icone";
import { RESTE_A_LIVRER, rangEtape } from "@/components/ui/etapes";
import { Route } from "@/components/ui/route";
import { nomDossier } from "@/lib/adresses";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { chargerDossier } from "@/lib/dossiers";
import { etapeActuelle } from "@/lib/engine/demandes";
import { formatDateTime, pluriel } from "@/lib/format";
import { COLONNES_JOURNAL, lireEvenement, type LigneJournal } from "@/lib/journal";

export const metadata: Metadata = { title: "Dossier supervisé" };

export default async function ConsoleDossierPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requirePlatformAdmin();
  const charge = await chargerDossier(supabase, id);
  if (!charge) notFound();
  const { dossier, evaluation, suivi } = charge;

  const [{ data: cabinet }, journal, signalements] = await Promise.all([
    supabase.from("cabinets").select("name").eq("id", dossier.cabinet_id).maybeSingle(),
    supabase
      .from("dossier_events")
      .select(COLONNES_JOURNAL)
      .eq("dossier_id", id)
      .order("created_at", { ascending: false })
      .overrideTypes<LigneJournal[], { merge: false }>(),
    supabase
      .from("signalements_envoi")
      .select("id, filename, size_bytes, erreur, created_at")
      .eq("dossier_id", id)
      .order("created_at", { ascending: false }),
  ]);
  if (journal.error || signalements.error) {
    throw new Error(`Lecture du journal impossible : ${(journal.error ?? signalements.error)?.message}`);
  }
  const etape = etapeActuelle(dossier, evaluation);

  return (
    <div className={fiche.page}>
      <div>
        <Link href="/console/dossiers" className="lien">
          <Icone nom="arrow-left" />
          Dossiers
        </Link>
        <h1>{nomDossier(dossier)}</h1>
        <p className="doux">
          {dossier.client_full_name}, {dossier.ref}. {suivi.action === "termine" ? RESTE_A_LIVRER : suivi.libelle}.
        </p>
        <br />
        <p className="avis">
          <Icone nom="eye" />
          Consultation seule. Ce dossier est traité par l&apos;équipe Légalgo, avec un compte de l&apos;équipe.
        </p>
      </div>
      <div className="ordi">
        <Route rang={rangEtape(dossier.formality_type, etape.label)} />
      </div>
      <section className={fiche.section}>
        <h2>
          Journal du dossier <small>{pluriel(journal.data.length, "événement", "événements")}</small>
        </h2>
        <JournalDossier evenements={journal.data.map((ligne) => lireEvenement(ligne, dossier))} />
      </section>
      {signalements.data.length > 0 ? (
        <section className={fiche.section}>
          <h2>Envois interrompus ({signalements.data.length})</h2>
          <ul>
            {signalements.data.map((s) => (
              <li key={s.id} className={fiche.groupe}>
                <details className={styles.journalItem}>
                  <summary className={fiche.ligne}>
                    <span>
                      <b>L&apos;envoi du document « {s.filename} » n&apos;a pas abouti. Il peut être relancé.</b>
                      <small>Signalé par le navigateur, {formatDateTime(s.created_at)}</small>
                    </span>
                    <Icone nom="caret-down" />
                  </summary>
                  <Technique valeurs={{ signalement: s.id, taille: s.size_bytes === null ? null : `${s.size_bytes} octets`, erreur: s.erreur }} />
                </details>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section className={fiche.section}>
        <h2>Documents reçus ({dossier.documents.length})</h2>
        <Documents dossier={dossier} documents={evaluation.documents} />
      </section>
      <Coherence comparaisons={evaluation.comparaisons} />
      <PiecesAttendues evaluation={evaluation} />
      <InfosDossier dossier={dossier} cabinet={cabinet?.name ?? null} />
    </div>
  );
}
