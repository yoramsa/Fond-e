import { Courte } from "./courte";
import { LigneDocument, type DocumentRange } from "./document";
import styles from "./document.module.css";

/** Deux documents du même nom se distinguent par leur formalité, puis par leur fichier. */
function distinguer(document: DocumentRange, memes: readonly DocumentRange[]): string | null {
  const { dossier, fichier, nom } = document;
  const voisins = memes.filter((autre) => autre.dossier?.id === dossier?.id);
  return [voisins.length < memes.length ? dossier?.ref : null, voisins.length > 1 && fichier !== nom ? fichier : null].filter(Boolean).join(", ") || null;
}

/** Des documents réunis, un par ligne. */
export function ListeDocuments({ documents, visibles = documents.length }: { documents: readonly DocumentRange[]; visibles?: number }) {
  const memes = Map.groupBy(documents, ({ nom }) => nom);
  return (
    <Courte
      className={styles.lignes}
      visibles={visibles}
      lignes={documents.map((document) => (
        <LigneDocument key={document.id} document={document} distinction={distinguer(document, memes.get(document.nom)!)} />
      ))}
    />
  );
}
