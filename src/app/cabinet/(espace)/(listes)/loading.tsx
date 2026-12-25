import { Attente } from "@/components/ui/attente";
import styles from "./formalites/page.module.css";

export default function Chargement() {
  return (
    <div className={styles.page}>
      <Attente />
    </div>
  );
}
