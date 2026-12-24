import { requirePlatformAdmin } from "@/lib/auth/guards";
import { Journal } from "@/components/journal/journal";
import { formatDate } from "@/lib/format";
import styles from "./page.module.css";

export default async function ConsolePage() {
  const { supabase } = await requirePlatformAdmin();

  const [cabinetsResult, eventsResult] = await Promise.all([
    supabase
      .from("cabinets")
      .select("id, name, created_at, dossiers(count)")
      .order("created_at", { ascending: false }),
    supabase
      .from("dossier_events")
      .select("id, cabinet_id, category, message_human, detail, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  if (cabinetsResult.error || eventsResult.error) {
    throw new Error("Lecture des données de supervision impossible.");
  }

  const cabinets = cabinetsResult.data;
  const cabinetNameById = new Map(cabinets.map((c) => [c.id, c.name]));
  const events = eventsResult.data.map((event) => ({
    ...event,
    cabinetName: cabinetNameById.get(event.cabinet_id) ?? event.cabinet_id,
  }));

  return (
    <div>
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
        <h2 className={styles.sectionTitle}>Journal (tous cabinets, 50 derniers événements)</h2>
        <div className={styles.card}>
          <Journal events={events} />
        </div>
      </section>
    </div>
  );
}
