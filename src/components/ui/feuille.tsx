import type { Paragraphe } from "@/lib/engine/statuts/preparer";
import styles from "./feuille.module.css";

const BALISES = { titre: "h2", article: "h3", sous_titre: "h4" } as const;

/** Un acte rédigé par Légalgo, comme une feuille de papier. Les valeurs venues du dossier sont surlignées. */
export function Feuille({ paragraphes }: { paragraphes: readonly Paragraphe[] }) {
  return (
    <article className={styles.feuille}>
      {paragraphes.map(({ genre, fragments }, i) => {
        const Balise = genre in BALISES ? BALISES[genre as keyof typeof BALISES] : "p";
        return (
          <Balise key={i} className={styles[genre]}>
            {fragments.map(({ texte, cas }, j) =>
              cas ? (
                <span key={j} className={styles[cas]}>
                  {texte}
                </span>
              ) : (
                texte
              )
            )}
          </Balise>
        );
      })}
    </article>
  );
}
