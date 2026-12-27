import { Attente } from "@/components/ui/attente";
import styles from "@/components/cabinet/repertoire.module.css";

export default function Chargement() {
  return (
    <div className={styles.page}>
      <Attente />
    </div>
  );
}
