import Link from "next/link";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { Journal } from "@/components/journal/journal";
import { formatDate } from "@/lib/format";
import {
  COLONNES_JOURNAL,
  COLONNES_SIGNALEMENTS,
  ligneJournal,
  ligneSignalement,
  type LigneJournal,
} from "@/lib/journal";
import styles from "./page.module.css";

export default async function ConsolePage() {
  const { supabase } = await requirePlatformAdmin();

  const [cabinetsResult, dossiersResult, eventsResult, signalementsResult] = await Promise.all([
    supabase
      .from("cabinets")
      .select("id, name, created_at, dossiers(count)")
      .order("created_at", { ascending: false }),
    supabase
      .from("dossiers")
      .select("id, ref, client_full_name, cabinet_id, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("dossier_events")
      .select(COLONNES_JOURNAL)
      .order("created_at", { ascending: false })
      .limit(50)
      .overrideTypes<LigneJournal[], { merge: false }>(),
    supabase
      .from("signalements_envoi")
      .select(COLONNES_SIGNALEMENTS)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  if (cabinetsResult.error || dossiersResult.error || eventsResult.error || signalementsResult.error) {
    throw new Error("Lecture des données de supervision impossible.");
  }

  const cabinets = cabinetsResult.data;
  const cabinetNameById = new Map(cabinets.map((c) => [c.id, c.name]));
  const nomCabinet = (id: string | null) => (id ? (cabinetNameById.get(id) ?? id) : "Équipe Légalgo");
  const events = eventsResult.data.map((ligne) => ({
    ...ligneJournal(ligne),
    cabinetName: nomCabinet(ligne.cabinet_id),
  }));
  const signalements = signalementsResult.data.map((ligne) => ({
    ...ligneSignalement(ligne),
    cabinetName: nomCabinet(ligne.cabinet_id),
  }));

  return (
    <div>
      <p className={styles.consultation}>
        Supervision, en consultation seule. Les dossiers se traitent avec un compte de l&apos;équipe Légalgo.
      </p>
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Cabinets ({cabinets.length})</h2>
        {cabinets.length === 0 ? (
          <p className={styles.empty}>Aucun cabinet pour l&apos;instant.</p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Cabinet</th>
                <th>Dossiers</th>
                <th>Créé le</th>
              </tr>
            </thead>
            <tbody>
              {cabinets.map((cabinet) => (
                <tr key={cabinet.id}>
                  <td>{cabinet.name}</td>
                  <td>{cabinet.dossiers[0]?.count ?? 0}</td>
                  <td>{formatDate(cabinet.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Dossiers (50 plus récents)</h2>
        {dossiersResult.data.length === 0 ? (
          <p className={styles.empty}>Aucun dossier pour l&apos;instant.</p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Dossier</th>
                <th>Cabinet</th>
                <th>Créé le</th>
              </tr>
            </thead>
            <tbody>
              {dossiersResult.data.map((dossier) => (
                <tr key={dossier.id}>
                  <td>
                    <Link href={`/console/dossiers/${dossier.id}`} className={styles.dossierLink}>
                      {dossier.client_full_name}
                    </Link>
                    <div className={styles.empty}>{dossier.ref}</div>
                  </td>
                  <td>{cabinetNameById.get(dossier.cabinet_id)}</td>
                  <td>{formatDate(dossier.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Journal (tous cabinets, 50 derniers événements)</h2>
        <div className={styles.card}>
          <Journal events={events} />
        </div>
      </section>

      {signalements.length > 0 ? (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Envois interrompus (20 derniers)</h2>
          <div className={styles.card}>
            <Journal events={signalements} />
          </div>
        </section>
      ) : null}
    </div>
  );
}
