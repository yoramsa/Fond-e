import { formatDateTime } from "@/lib/format";
import styles from "./journal.module.css";

export type JournalRow = {
  id: string;
  category: "metier" | "systeme";
  message_human: string;
  /** De quoi il s'agit, en clair, quand la base n'a retenu qu'un code. */
  precision?: string | null;
  auteur: string;
  detail: Record<string, unknown> | null;
  created_at: string;
  cabinetName?: string;
};

const CATEGORY_LABEL = { metier: "Métier", systeme: "Système" } as const;

export function Journal({ events }: { events: JournalRow[] }) {
  if (events.length === 0) {
    return <p className={styles.journalEmpty}>Aucun événement enregistré pour l&apos;instant.</p>;
  }

  return (
    <div className={styles.journal}>
      {events.map((event) => (
        <div
          key={event.id}
          className={`${styles.journalItem} ${
            event.category === "systeme" ? styles.journalItemSysteme : ""
          }`}
        >
          <p className={styles.journalMessage}>{event.message_human}</p>
          {event.precision ? <p className={styles.journalMessage}>{event.precision}</p> : null}
          <div className={styles.journalMeta}>
            <span className={styles.journalCategory}>{CATEGORY_LABEL[event.category]}</span>
            <span>{event.auteur}</span>
            {event.cabinetName ? <span>{event.cabinetName}</span> : null}
            <span>{formatDateTime(event.created_at)}</span>
          </div>
          {event.detail ? (
            <details className={styles.journalDetails}>
              <summary>Détail technique</summary>
              <pre className={styles.journalPre}>{JSON.stringify(event.detail, null, 2)}</pre>
            </details>
          ) : null}
        </div>
      ))}
    </div>
  );
}
