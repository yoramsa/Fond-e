import shared from "@/app/shared.module.css";
import styles from "./recherche.module.css";

/** Recherche par simple adresse : elle se partage et survit au retour en arrière. */
export function Recherche({
  valeur,
  placeholder,
  filtres = {},
}: {
  valeur: string;
  placeholder: string;
  filtres?: Record<string, string | undefined>;
}) {
  return (
    <form className={styles.recherche} role="search">
      {Object.entries(filtres).map(([nom, valeurFiltre]) =>
        valeurFiltre ? <input key={nom} type="hidden" name={nom} value={valeurFiltre} /> : null
      )}
      <input
        type="search"
        name="q"
        defaultValue={valeur}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={100}
        className={shared.input}
      />
      <button type="submit" className={`${shared.button} ${shared.buttonGhost}`}>
        Chercher
      </button>
    </form>
  );
}
