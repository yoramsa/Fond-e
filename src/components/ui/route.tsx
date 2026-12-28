import { ETAPES } from "./etapes";
import { Icone } from "./icone";
import styles from "./ui.module.css";

const resume = (rang: number) => `Étape ${rang} sur ${ETAPES.length} : ${ETAPES[rang - 1]}`;

/** Avancement en sept petits segments, pour une ligne de liste. */
export function MiniRoute({ rang }: { rang: number }) {
  return (
    <span className={styles.mini} role="img" aria-label={resume(rang)}>
      {ETAPES.map((etape, i) => (
        <i key={etape} className={i + 1 < rang ? styles.miniFait : i + 1 === rang ? styles.miniActuel : undefined} />
      ))}
    </span>
  );
}

/**
 * Les sept étapes d'une formalité. Le trait ne se redessine que si le dossier change réellement d'étape.
 * La septième n'est pas suivie par le moteur : elle reste à effectuer, jamais annoncée comme faite.
 * `sansNoms` : les pastilles seules, dans un aperçu ; l'étape en cours reste écrite dessous.
 */
export function Route({ rang, sansNoms, modele }: { rang: number; sansNoms?: boolean; /** Présentation du service, sans dossier. */ modele?: boolean }) {
  return (
    <div className={`${styles.route} ${sansNoms ? styles.sansNoms : modele ? styles.modele : ""}`} data-rang={Math.min(rang, 7)}>
      <ol>
        {ETAPES.map((etape, i) => {
          const fait = i + 1 < rang;
          const actuelle = i + 1 === rang;
          return (
            <li key={etape} className={fait ? styles.liFait : actuelle ? styles.liActuel : undefined} aria-current={actuelle ? "step" : undefined}>
              <span className={styles.noeud}>{fait ? <Icone nom="check-bold" titre="Fait" /> : <span aria-hidden="true">{i + 1}</span>}</span>
              <span className={styles.nomEtape}>
                {etape}
                {i === 6 && !modele ? <small>{actuelle ? " à effectuer" : " suivi à venir"}</small> : null}
              </span>
            </li>
          );
        })}
      </ol>
      {modele ? null : (
        <p className={styles.resume} aria-hidden="true">
          Étape {rang} sur {ETAPES.length} <b>{ETAPES[rang - 1]}</b>
        </p>
      )}
    </div>
  );
}
