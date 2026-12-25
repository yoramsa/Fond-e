import Link from "next/link";
import { notFound } from "next/navigation";
import { Comparaisons } from "@/components/dossier/controles";
import { DocumentList } from "@/components/dossier/document-list";
import { DossierEtat } from "@/components/dossier/dossier-etat";
import { DossierInfos } from "@/components/dossier/dossier-infos";
import { PiecesAttendues } from "@/components/dossier/pieces-attendues";
import { Journal } from "@/components/journal/journal";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { chargerDossier } from "@/lib/dossiers";
import {
  COLONNES_JOURNAL,
  COLONNES_SIGNALEMENTS,
  ligneJournal,
  ligneSignalement,
  type LigneJournal,
} from "@/lib/journal";
import styles from "@/components/dossier/dossier.module.css";

export default async function ConsoleDossierPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requirePlatformAdmin();
  const charge = await chargerDossier(supabase, id);
  if (!charge) notFound();
  const { dossier, evaluation } = charge;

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
      .select(COLONNES_SIGNALEMENTS)
      .eq("dossier_id", id)
      .order("created_at", { ascending: false }),
  ]);
  if (journal.error || signalements.error) {
    throw new Error(`Lecture du journal impossible : ${(journal.error ?? signalements.error)?.message}`);
  }

  return (
    <div>
      <Link href="/console" className={styles.back}>
        ← Supervision
      </Link>
      <DossierEtat dossier={dossier} state={evaluation.state} />
      <p className={styles.message}>
        Consultation seule. Ce dossier est traité par l&apos;équipe Légalgo, avec un compte de l&apos;équipe.
      </p>
      <div className={styles.grid}>
        <div className={styles.column}>
          <PiecesAttendues evaluation={evaluation} />
          <Comparaisons comparaisons={evaluation.comparaisons} edition={null} />
          <div className={styles.card}>
            <h2 className={styles.cardTitle}>Documents reçus ({dossier.documents.length})</h2>
            <DocumentList dossier={dossier} documents={evaluation.documents} />
          </div>
          <div className={styles.card}>
            <h2 className={styles.cardTitle}>Journal du dossier</h2>
            <Journal events={journal.data.map(ligneJournal)} />
          </div>
          {signalements.data.length > 0 ? (
            <div className={styles.card}>
              <h2 className={styles.cardTitle}>Envois interrompus ({signalements.data.length})</h2>
              <Journal events={signalements.data.map(ligneSignalement)} />
            </div>
          ) : null}
        </div>
        <DossierInfos dossier={dossier} cabinetName={cabinet?.name} />
      </div>
    </div>
  );
}
