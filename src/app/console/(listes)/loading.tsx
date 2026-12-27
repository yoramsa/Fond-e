import liste from "@/components/espace/liste.module.css";
import { Attente } from "@/components/ui/attente";

export default function Chargement() {
  return (
    <div className={liste.page}>
      <Attente lignes={8} />
    </div>
  );
}
