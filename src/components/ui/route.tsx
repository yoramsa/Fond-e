import { ETAPES } from "./etapes";
import { Icone } from "./icone";
import styles from "./ui.module.css";

const resume = (rang: number) => (rang > ETAPES.length ? "Formalité terminée" : `Étape ${rang} sur ${ETAPES.length} : ${ETAPES[rang - 1]}`);

/**
 * Ce que le cabinet voit à la place du parcours dès que le Kbis est accepté : la société existe, même s'il manque encore
 * une pièce d'une étape précédente. L'équipe, elle, garde l'étape exacte.
 */
export function Creee() {
  return (
    <p className={styles.creee}>
      <Icone nom="seal-check" />
      <span>
        <b>Société créée</b>
        Dernières vérifications par Légalgo
      </span>
    </p>
  );
}

/** La même chose, pour une ligne de liste. */
export function MiniCreee() {
  return (
    <span className={styles.miniCreee}>
      <Icone nom="seal-check" />
      Kbis reçu
    </span>
  );
}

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
 * `sansNoms` : les pastilles seules, dans un aperçu ; l'étape en cours reste écrite dessous.
 */
export function Route({ rang, sansNoms, modele }: { rang: number; sansNoms?: boolean; /** Présentation du service, sans dossier. */ modele?: boolean }) {
  return (
    <div className={`${styles.route} ${sansNoms ? styles.sansNoms : modele ? styles.modele : ""}`} data-rang={Math.min(rang, ETAPES.length)}>
      <ol>
        {ETAPES.map((etape, i) => {
          const fait = i + 1 < rang;
          const actuelle = i + 1 === rang;
          return (
            <li key={etape} className={fait ? styles.liFait : actuelle ? styles.liActuel : undefined} aria-current={actuelle ? "step" : undefined}>
              <span className={styles.noeud}>{fait ? <Icone nom="check-bold" titre="Fait" /> : <span aria-hidden="true">{i + 1}</span>}</span>
              <span className={styles.nomEtape}>
                {etape}
              </span>
            </li>
          );
        })}
      </ol>
      {modele ? null : (
        <p className={styles.resume} aria-hidden="true">
          {rang > ETAPES.length ? <b>Formalité terminée</b> : <>Étape {rang} sur {ETAPES.length} <b>{ETAPES[rang - 1]}</b></>}
        </p>
      )}
    </div>
  );
}
