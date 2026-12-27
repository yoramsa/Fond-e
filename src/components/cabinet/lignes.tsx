import { situation } from "@/app/cabinet/situation";
import { ETAPES, rangEtape } from "@/components/ui/etapes";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { MiniRoute } from "@/components/ui/route";
import { nomDossier } from "@/lib/adresses";
import { ETATS_DOCUMENT } from "@/lib/engine/classement";
import { formaliteLabel } from "@/lib/engine/formalites";
import { anciennete, formatDate } from "@/lib/format";
import type { LigneDocument } from "@/lib/repertoire";
import type { LigneFile } from "@/lib/suivi";
import styles from "./repertoire.module.css";

/** Des formalités, chacune avec ce qu'elle attend. `interne` : dans une fiche, sans étape ni date. */
export function LignesFormalites({ lignes, interne }: { lignes: readonly LigneFile[]; interne?: boolean }) {
  return (
    <ul className={`${styles.liste} ${interne ? styles.interne : ""}`}>
      {lignes.map((ligne) => {
        const { ton, icone, label, motif } = situation(ligne);
        const rang = rangEtape(ligne.formality_type, ligne.etape);
        const terminee = ton === "termine";
        return (
          <li key={ligne.id} className={styles[ton]}>
            <Link href={`/cabinet/dossiers/${ligne.id}`}>
              <span className={styles.nom}>
                <b>{interne ? formaliteLabel(ligne.formality_type) : nomDossier(ligne)}</b>
                <small>{interne ? `${nomDossier(ligne)}, ${formatDate(ligne.created_at)}` : ligne.company_name ? ligne.client_full_name : ligne.ref}</small>
              </span>
              {interne ? null : (
                <span className={styles.etape}>
                  <MiniRoute rang={rang} terminee={terminee} />
                  <small>{terminee ? "Terminée" : `Étape ${rang} sur ${ETAPES.length}`}</small>
                </span>
              )}
              <span className={styles.etat}>
                <Icone nom={icone} />
                <span>
                  {label}
                  {motif ? <small>{motif}</small> : null}
                </span>
              </span>
              {interne ? null : (
                <span className={styles.date}>
                  <span className="masque">Dernière activité : </span>
                  {anciennete(ligne.activite)}
                </span>
              )}
              <Icone nom="caret-right" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const PAR = { cabinet: "Déposé par votre cabinet", equipe: "Ajouté par Légalgo", client: "Envoyé par votre client" } as const;

/** Des documents. Le nom ouvre l'aperçu à côté, le bouton enregistre le fichier. */
export function LignesDocuments({ lignes, interne }: { lignes: readonly LigneDocument[]; interne?: boolean }) {
  return (
    <ul className={`${styles.liste} ${styles.documents} ${interne ? styles.interne : ""}`}>
      {lignes.map(({ id, libelle, original_filename, nom, ref, origine, created_at, etat, rang, exemplaires }) => (
        <li key={id}>
          <a href={`/fichiers/${id}`} target="_blank" rel="noreferrer">
            <span className={styles.nom}>
              <b>{libelle ?? original_filename}</b>
              <small className="coupe">
                {interne ? `${PAR[origine]}, le ${formatDate(created_at)}` : libelle ? original_filename : "Type à préciser par Légalgo"}
              </small>
            </span>
            {interne ? null : (
              <span className={styles.second}>
                {nom}
                <small>{ref}</small>
              </span>
            )}
            <span>
              <span className={`${styles.badge} ${styles[etat] ?? ""}`}>{ETATS_DOCUMENT[etat]}</span>
              <small>
                {interne ? null : `${PAR[origine]}, le ${formatDate(created_at)}`}
                {exemplaires && exemplaires > 1 ? `${interne ? "" : ". "}Exemplaire ${rang} sur ${exemplaires}` : null}
              </small>
            </span>
          </a>
          <a href={`/fichiers/${id}?telecharger`} aria-label={`Télécharger ${original_filename}`}>
            <Icone nom="download-simple" />
          </a>
        </li>
      ))}
    </ul>
  );
}
