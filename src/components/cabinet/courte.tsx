import styles from "./fiche.module.css";

const VISIBLES = 5;

/** Une liste qui reste courte : les premières lignes, puis les autres à la demande. */
export function Courte({ className, lignes, visibles = VISIBLES }: { className?: string; lignes: readonly React.ReactNode[]; visibles?: number }) {
  if (lignes.length === 0) return null;
  // Cacher une seule ligne prendrait autant de place que la montrer.
  const reste = lignes.length > visibles + 1 ? lignes.slice(visibles) : [];
  return (
    <>
      <ul className={className}>{reste.length > 0 ? lignes.slice(0, visibles) : lignes}</ul>
      {reste.length > 0 ? (
        <details className={styles.reste}>
          <summary>Afficher les {reste.length} autres</summary>
          <ul className={className}>{reste}</ul>
        </details>
      ) : null}
    </>
  );
}
