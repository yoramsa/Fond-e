import { situation } from "@/app/cabinet/situation";
import { ETAPES, rangEtape } from "@/components/ui/etapes";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { MiniRoute, Route } from "@/components/ui/route";
import { Badge } from "@/components/ui/signature";
import { nomDossier } from "@/lib/adresses";
import { ETATS_DOCUMENT, type EtatDocument } from "@/lib/engine/classement";
import { formaliteLabel } from "@/lib/engine/formalites";
import { anciennete, formatDate } from "@/lib/format";
import type { LigneDocument } from "@/lib/repertoire";
import type { LigneFile } from "@/lib/suivi";
import styles from "./repertoire.module.css";
import liste from "@/components/espace/liste.module.css";

/** Des formalités, chacune avec ce qu'elle attend. `interne` : dans une fiche, sans étape ni date. */
export function LignesFormalites({ lignes, interne }: { lignes: readonly LigneFile[]; interne?: boolean }) {
  return (
    <>
      {interne ? null : (
        <div className={`${styles.colonnes} ${styles.formalites}`} aria-hidden="true">
          <span>Formalité</span>
          <span>Où elle en est</span>
          <span>Étape</span>
          <span className={styles.date}>Activité</span>
        </div>
      )}
      <ul className={`${liste.lignes} ${styles.formalites} ${interne ? styles.interne : ""}`}>
        {lignes.map((ligne) => {
          const { ton, label, motif } = situation(ligne);
          const rang = rangEtape(ligne.formality_type, ligne.etape);
          const terminee = ton === "termine";
          return (
            <li key={ligne.id}>
              <Link href={`/cabinet/dossiers/${ligne.id}`}>
                <span className={liste.nom}>
                  <b>{interne ? formaliteLabel(ligne.formality_type) : nomDossier(ligne)}</b>
                  <small>{interne ? `${nomDossier(ligne)}, ${formatDate(ligne.created_at)}` : ligne.company_name ? ligne.client_full_name : ligne.ref}</small>
                </span>
                <span className={`${styles.etat} ${interne ? "" : liste.filet}`}>
                  <Badge ton={ton}>{label}</Badge>
                  {motif ? <small>{motif}</small> : null}
                </span>
                {interne ? null : (
                  <>
                    <span className={styles.etape}>
                      <MiniRoute rang={rang} terminee={terminee} />
                      <small>{terminee ? "Terminée" : `Étape ${rang} sur ${ETAPES.length}`}</small>
                    </span>
                    <span className={styles.date}>
                      <span className="masque">Dernière activité : </span>
                      {anciennete(ligne.activite)}
                    </span>
                  </>
                )}
                <Icone nom="arrow-right" />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Les formalités d'une fiche, et le parcours de celle qui avance. */
export function FormalitesFiche({ lignes }: { lignes: readonly LigneFile[] }) {
  const active = lignes.find((ligne) => situation(ligne).ton !== "termine");
  return (
    <>
      <LignesFormalites lignes={lignes} interne />
      {active ? (
        <div className={styles.parcours}>
          {lignes.length > 1 ? <b>{nomDossier(active)}</b> : null}
          <Route rang={rangEtape(active.formality_type, active.etape)} sansNoms />
        </div>
      ) : null}
    </>
  );
}

const TON_DOCUMENT = { lecture: "neutre", verification: "neutre", valide: "termine", a_remplacer: "alerte", remplace: "neutre", ecarte: "neutre" } as const;
export const EtatDuDocument = ({ etat }: { etat: EtatDocument }) => <Badge ton={TON_DOCUMENT[etat]}>{ETATS_DOCUMENT[etat]}</Badge>;

const PAR = { cabinet: "Déposé par votre cabinet", equipe: "Ajouté par Légalgo", client: "Envoyé par votre client" } as const;

/** Des documents. Le nom ouvre l'aperçu à côté, le bouton enregistre le fichier. */
export function LignesDocuments({ lignes, interne }: { lignes: readonly LigneDocument[]; interne?: boolean }) {
  return (
    <ul className={`${liste.lignes} ${styles.documents} ${interne ? styles.interne : ""}`}>
      {lignes.map(({ id, libelle, original_filename, nom, ref, origine, created_at, etat, rang, exemplaires }) => (
        <li key={id}>
          <a href={`/fichiers/${id}`} target="_blank" rel="noreferrer">
            <Icone nom="file-text" />
            <span className={liste.nom}>
              <b>{libelle ?? original_filename}</b>
              <small className="coupe">
                {interne ? `${PAR[origine]}, le ${formatDate(created_at)}` : libelle ? original_filename : "Type à préciser par Légalgo"}
              </small>
            </span>
            {interne ? null : (
              <span>
                {nom}
                <small>{ref}</small>
              </span>
            )}
            <span>
              <EtatDuDocument etat={etat} />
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
