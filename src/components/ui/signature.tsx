import styles from "./signature.module.css";

type Ton = "vous" | "legalgo" | "client" | "termine" | "accepte" | "neutre" | "alerte" | "erreur";

/** Un état, en deux ou trois mots. L'ambre est réservé à ce qui demande une intervention. */
export function Badge({ ton, children }: { ton: Ton; children: React.ReactNode }) {
  return <span className={`${styles.badge} ${styles[ton]}`}>{children}</span>;
}

/** Petit intitulé au-dessus d'un titre ou d'un bloc. */
export function Etiquette({ children }: { children: React.ReactNode }) {
  return <p className={styles.etiquette}>{children}</p>;
}

/**
 * Ce qui attend la personne, sur fond vert forêt. `calme` : rien ne l'attend, le panneau le dit
 * sans réclamer l'attention. `large` : les boutons se placent à droite du texte.
 */
export function Panneau({
  titre,
  etiquette,
  calme,
  large,
  gestes,
  nom,
  children,
}: {
  titre: React.ReactNode;
  etiquette?: React.ReactNode;
  calme?: boolean;
  large?: boolean;
  /** Boutons et liens. */
  gestes?: React.ReactNode;
  /** Nom de la zone pour les lecteurs d'écran. */
  nom?: string;
  children?: React.ReactNode;
}) {
  return (
    <section className={`${styles.panneau} ${calme ? styles.calme : ""} ${large ? styles.large : ""}`} aria-label={nom}>
      <div>
        {etiquette ? <p className={styles.etiquette}>{etiquette}</p> : null}
        <h2>{titre}</h2>
        {children}
      </div>
      {gestes ? <div className={styles.gestes}>{gestes}</div> : null}
    </section>
  );
}
