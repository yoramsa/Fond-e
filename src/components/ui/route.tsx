import { ETAPES } from "./etapes";
import { Icone } from "./icone";
import styles from "./ui.module.css";

const y = (x: number) => 27 + 13 * Math.sin((x * Math.PI * 2) / 200);
const trace = (de: number, a: number) => {
  let d = "";
  for (let x = de; x <= a; x += 5) d += `${d ? "L" : "M"}${x} ${y(x).toFixed(1)}`;
  return d;
};

/** Avancement en sept petits segments. `terminee` : tout ce que Légalgo suit est fait. */
export function MiniRoute({ rang, terminee }: { rang: number; terminee?: boolean }) {
  return (
    <span
      className={styles.mini}
      role="img"
      aria-label={terminee ? "Formalité terminée" : `Étape ${rang} sur ${ETAPES.length} : ${ETAPES[rang - 1]}`}
    >
      {ETAPES.map((etape, i) => (
        <i key={etape} className={i + 1 < rang ? styles.miniFait : i + 1 === rang && !terminee ? styles.miniActuel : undefined} />
      ))}
    </span>
  );
}

/** Le chemin d'une formalité. Il se redessine quand le dossier change réellement d'étape. */
export function Route({ rang, terminee, clair, modele }: { rang: number; terminee?: boolean; clair?: boolean; /** Présentation du service, sans dossier. */ modele?: boolean }) {
  const x = Math.min(50 + 100 * (rang - 1), 650);
  return (
    <div key={rang} className={`${styles.route} ${clair ? styles.routeClaire : ""}`}>
      <svg className={styles.reste} viewBox="0 0 700 58" preserveAspectRatio="none" aria-hidden="true">
        <path d={trace(Math.min(x, 645), 650)} vectorEffect="non-scaling-stroke" />
      </svg>
      <svg className={styles.fait} viewBox="0 0 700 58" preserveAspectRatio="none" aria-hidden="true">
        <path d={trace(50, x)} vectorEffect="non-scaling-stroke" />
      </svg>
      <ol>
        {ETAPES.map((etape, i) => {
          const fait = i + 1 < rang;
          const actuelle = i + 1 === rang && !terminee;
          return (
            <li
              key={etape}
              className={fait ? styles.liFait : actuelle ? styles.liActuel : undefined}
              aria-current={actuelle ? "step" : undefined}
            >
              <span className={styles.noeud}>{fait ? <Icone nom="check-bold" titre="Fait" /> : null}</span>
              {etape}
              {i === 6 && !modele ? <small> suivi à venir</small> : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
