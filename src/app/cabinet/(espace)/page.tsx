import Link from "next/link";
import { requireCabinetMember } from "@/lib/auth/guards";
import { badge, BADGE_STYLE } from "@/components/dossier/badge";
import { DOCUMENT_EVALUATION_SELECT, toDocumentBrut } from "@/lib/dossiers";
import { evaluerDossier } from "@/lib/engine/evaluation";
import shared from "../../shared.module.css";
import styles from "./page.module.css";

export default async function TableauDeBordPage() {
  const { supabase, cabinetId } = await requireCabinetMember();

  const { data: dossiers, error } = await supabase
    .from("dossiers")
    .select(`id, ref, formality_type, client_full_name, company_name, created_at, documents(${DOCUMENT_EVALUATION_SELECT})`)
    .eq("cabinet_id", cabinetId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Lecture des dossiers impossible : ${error.message}`);
  }

  const list = dossiers;

  return (
    <div>
      <div className={styles.topRow}>
        <div>
          <h1 className={styles.h1}>Dossiers</h1>
          <p className={styles.subtitle}>
            {list.length === 0
              ? "Aucun dossier pour l'instant."
              : `${list.length} dossier${list.length > 1 ? "s" : ""}`}
          </p>
        </div>
        <Link
          href="/cabinet/dossiers/nouveau"
          className={`${shared.button} ${shared.buttonPrimary}`}
        >
          Nouvelle formalité
        </Link>
      </div>

      {list.length === 0 ? (
        <div className={styles.empty}>
          <p>Créez votre premier dossier pour démarrer une formalité.</p>
        </div>
      ) : (
        <div className={styles.list}>
          {list.map((dossier) => {
            const { state } = evaluerDossier(
              dossier.formality_type,
              dossier.documents.map(toDocumentBrut)
            );
            return (
              <Link key={dossier.id} href={`/cabinet/dossiers/${dossier.id}`} className={styles.row}>
                <div className={styles.rowLeft}>
                  <span className={styles.ref}>{dossier.ref}</span>
                  <span className={styles.client}>{dossier.client_full_name}</span>
                  {dossier.company_name ? (
                    <span className={styles.company}>{dossier.company_name}</span>
                  ) : null}
                </div>
                <div className={styles.rowRight}>
                  <span className={`${badge.badge} ${BADGE_STYLE[state.code]}`}>{state.label}</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
