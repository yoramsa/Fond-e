import type { Route } from "next";
import Link from "@/components/ui/lien";
import { Icone } from "@/components/ui/icone";
import { nomDossier } from "@/lib/adresses";
import { formatHeure, jourRelatif } from "@/lib/format";
import type { Evenement } from "@/lib/journal";
import { Technique } from "./fiche";
import styles from "./supervision.module.css";

function parJour(evenements: readonly Evenement[]): [string, Evenement[]][] {
  const jours = new Map<string, Evenement[]>();
  for (const evenement of evenements) {
    const jour = jourRelatif(evenement.created_at);
    jours.set(jour, [...(jours.get(jour) ?? []), evenement]);
  }
  return [...jours];
}

const quoi = (evenement: Evenement) => `${evenement.message_human}${evenement.precision ? ` ${evenement.precision}.` : ""}`;

/** Une ligne par événement ; chacune ouvre son explication à côté. */
export function Evenements({ evenements, choisi, lien }: { evenements: readonly Evenement[]; choisi: string | null; lien: (id: string) => Route }) {
  return parJour(evenements).map(([jour, liste]) => (
    <section key={jour}>
      <h2 className={styles.jour}>{jour}</h2>
      <ol className={styles.evenements}>
        {liste.map((e) => (
          <li key={e.id}>
            <Link href={lien(e.id)} scroll={false} aria-current={e.id === choisi ? "true" : undefined}>
              <time dateTime={e.created_at}>{formatHeure(e.created_at)}</time>
              <span className={styles.rond}>
                <Icone nom={e.icone} />
              </span>
              <span className={styles.quoi}>
                <b>{e.titre}</b>
                <small>
                  {e.auteur}
                  {e.dossiers ? <span className="tel">, {nomDossier(e.dossiers)}</span> : null}
                </small>
              </span>
              <span className={styles.ou}>{e.dossiers ? nomDossier(e.dossiers) : ""}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  ));
}

/** Le journal entier d'un dossier : le message exact de la base, et son détail à déplier. */
export function JournalDossier({ evenements }: { evenements: readonly Evenement[] }) {
  return parJour(evenements).map(([jour, liste]) => (
    <section key={jour}>
      <h3 className={styles.jour}>{jour}</h3>
      <ol className={styles.evenements}>
        {liste.map((e) => (
          <li key={e.id} className={styles.journalItem}>
            <details>
              <summary>
                <time dateTime={e.created_at}>{formatHeure(e.created_at)}</time>
                <span className={styles.rond}>
                  <Icone nom={e.icone} />
                </span>
                <span className={styles.quoi}>
                  <b>{quoi(e)}</b>
                  <small>
                    {e.auteur}, {e.category === "metier" ? "métier" : "système"}
                  </small>
                </span>
                <Icone nom="caret-down" />
              </summary>
              <Technique valeurs={{ événement: e.id, opération: e.event_type, date: e.created_at, ...e.detail }} />
            </details>
          </li>
        ))}
      </ol>
    </section>
  ));
}
