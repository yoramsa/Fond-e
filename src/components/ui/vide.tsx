import { Icone } from "./icone";
import type { NomIcone } from "./noms";
import styles from "./vide.module.css";

/** Rien à montrer : on dit pourquoi, et quoi faire s'il y a quelque chose à faire. */
export function Vide({ icone, titre, children }: { icone: NomIcone; titre: string; children?: React.ReactNode }) {
  return (
    <div className={styles.vide}>
      <span>
        <Icone nom={icone} />
      </span>
      <h2>{titre}</h2>
      {children}
    </div>
  );
}
