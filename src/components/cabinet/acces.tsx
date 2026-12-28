import { adresse } from "@/components/espace/pagination";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import styles from "./fiche.module.css";

/** Les documents restent dans la bibliothèque : la fiche y mène, elle ne les recopie pas. */
export function AccesDocuments(filtre: { client: string } | { societe: string }) {
  return (
    <Link href={adresse("/cabinet/documents", filtre)} className={styles.acces}>
      <Icone nom="files" />
      <span>{"client" in filtre ? "Documents de ce client" : "Documents de cette société"}</span>
      <Icone nom="arrow-right" />
    </Link>
  );
}
