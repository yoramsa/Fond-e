import { formaliteLabel } from "@/lib/engine/formalites";
import type { DossierCharge } from "@/lib/dossiers";
import { formatDate } from "@/lib/format";
import styles from "./fiche.module.css";

export function InfosDossier({ dossier, cabinet }: { dossier: DossierCharge; cabinet: string | null }) {
  const lignes: [string, string][] = [
    ...(cabinet ? ([["Cabinet", cabinet]] as [string, string][]) : []),
    ["Formalité", formaliteLabel(dossier.formality_type)],
    ["Client", dossier.client_full_name],
    ["E-mail", dossier.client_email],
    ["Société", dossier.company_name ?? "Nom pas encore choisi"],
    ["Référence", dossier.ref],
    ["Confié le", formatDate(dossier.created_at)],
    ["Contact du client", dossier.contact_autorise === null ? "À préciser par le cabinet" : dossier.contact_autorise ? "Légalgo directement" : "Par le cabinet"],
  ];
  return (
    <section className={styles.section}>
      <h2>Le dossier</h2>
      <dl className={styles.fiche}>
        {lignes.map(([label, valeur]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{valeur}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
