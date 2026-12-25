import { formaliteLabel } from "@/lib/engine/formalites";
import { formatDate } from "@/lib/format";
import styles from "./dossier-infos.module.css";

export type DossierInfosRow = {
  ref: string;
  formality_type: string;
  client_full_name: string;
  client_email: string;
  company_name: string | null;
  created_at: string;
};

export function DossierInfos({
  dossier,
  cabinetName,
  children,
}: {
  dossier: DossierInfosRow;
  cabinetName?: string;
  children?: React.ReactNode;
}) {
  const rows: [string, string][] = [
    ...(cabinetName ? ([["Cabinet", cabinetName]] as [string, string][]) : []),
    ["Formalité", formaliteLabel(dossier.formality_type)],
    ["Client", dossier.client_full_name],
    ["E-mail", dossier.client_email],
    ["Société", dossier.company_name ?? "Nom non renseigné"],
    ["Référence", dossier.ref],
    ["Créé le", formatDate(dossier.created_at)],
  ];

  return (
    <section className={styles.card}>
      <h2 className={styles.title}>Informations</h2>
      <dl className={styles.list}>
        {rows.map(([label, value]) => (
          <div key={label} className={styles.row}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {children}
    </section>
  );
}
