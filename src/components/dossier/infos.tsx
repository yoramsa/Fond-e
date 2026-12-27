import { formaliteLabel } from "@/lib/engine/formalites";
import type { DossierCharge } from "@/lib/dossiers";
import { formatDate, formatSiren } from "@/lib/format";
import styles from "./fiche.module.css";

/** Ce que le répertoire du cabinet dit du client et de la société d'une formalité confiée. */
export type FicheConfiee = Record<"interlocuteur" | "adresse" | "telephone" | "forme" | "siren" | "siege" | "capital", string | null>;

export function InfosDossier({ dossier, cabinet, fiche }: { dossier: DossierCharge; cabinet: string | null; fiche?: FicheConfiee | null }) {
  const complements: [string, string | null | undefined][] = [
    ["Interlocuteur", fiche?.interlocuteur],
    ["Téléphone", fiche?.telephone],
    ["Adresse du client", fiche?.adresse],
    ["Forme", fiche?.forme],
    ["SIREN", fiche?.siren && formatSiren(fiche.siren)],
    ["Siège", fiche?.siege],
    ["Capital", fiche?.capital],
  ];
  const lignes: [string, string][] = [
    ...(cabinet ? ([["Cabinet", cabinet]] as [string, string][]) : []),
    ["Formalité", formaliteLabel(dossier.formality_type)],
    ["Client", dossier.client_full_name],
    ["E-mail", dossier.client_email],
    ["Société", dossier.company_name ?? "Nom pas encore choisi"],
    ["Référence", dossier.ref],
    ["Confié le", formatDate(dossier.created_at)],
    ["Contact du client", dossier.contact_autorise === null ? "À préciser par le cabinet" : dossier.contact_autorise ? "Légalgo directement" : "Par le cabinet"],
    ...complements.flatMap(([label, valeur]): [string, string][] => (valeur ? [[label, valeur]] : [])),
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
