import Link from "next/link";
import { requireCabinetMember } from "@/lib/auth/guards";
import shared from "../../../shared.module.css";
import styles from "@/components/dossier/dossier.module.css";
import { NouveauDossierForm } from "./form";

export default async function NouveauDossierPage() {
  const { supabase, cabinetId } = await requireCabinetMember();

  const { data: formalites, error } = await supabase
    .from("formality_types")
    .select("code, label")
    .order("label");

  if (error) {
    throw new Error(`Lecture des formalités impossible : ${error.message}`);
  }

  return (
    <div>
      <Link href="/cabinet" className={styles.back}>
        ← Tous les dossiers
      </Link>
      <h1 className={shared.title}>Confier une formalité</h1>
      <p className={shared.subtitle}>Quelques informations suffisent. Légalgo s&apos;occupe de la suite.</p>
      <NouveauDossierForm cabinetId={cabinetId} formalites={formalites} />
    </div>
  );
}
