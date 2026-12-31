import { adresse } from "@/components/espace/pagination";
import { situation } from "@/app/cabinet/situation";
import { ETAPES, rangEtape } from "@/components/ui/etapes";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { MiniCreee, MiniRoute } from "@/components/ui/route";
import { Badge } from "@/components/ui/signature";
import { nomDossier } from "@/lib/adresses";
import { formaliteLabel } from "@/lib/engine/formalites";
import { anciennete, formatDate } from "@/lib/format";
import type { LigneCabinet } from "@/lib/suivi";
import { Courte } from "./courte";
import styles from "./repertoire.module.css";
import liste from "@/components/espace/liste.module.css";

/** Des formalités, chacune avec ce qu'elle attend. */
export function LignesFormalites({ lignes }: { lignes: readonly LigneCabinet[] }) {
  return (
    <>
      <div className={`${styles.colonnes} ${styles.formalites}`} aria-hidden="true">
        <span>Formalité</span>
        <span>Où elle en est</span>
        <span>Étape</span>
        <span className={styles.date}>Activité</span>
      </div>
      <ul className={`${liste.lignes} ${styles.formalites}`}>
        {lignes.map((ligne) => {
          const { ton, label, motif } = situation(ligne);
          const rang = rangEtape(ligne.formality_type, ligne.etape);
          return (
            <li key={ligne.id}>
              <Link href={`/cabinet/dossiers/${ligne.id}`}>
                <span className={liste.nom}>
                  <b>{nomDossier(ligne)}</b>
                  <small>
                    {ligne.company_name ? `${ligne.client_full_name}, ` : null}
                    <span className="uni">{ligne.ref}</span>
                  </small>
                </span>
                <span className={`${styles.etat} ${liste.filet}`}>
                  <Badge ton={ton}>{label}</Badge>
                  {motif ? <small>{motif}</small> : null}
                </span>
                <span className={styles.etape}>
                  {ligne.creee ? (
                    <MiniCreee />
                  ) : (
                    <>
                      <MiniRoute rang={rang} />
                      <small>Étape {rang} sur {ETAPES.length}</small>
                    </>
                  )}
                </span>
                <span className={styles.date}>
                  <span className="masque">Dernière activité : </span>
                  {anciennete(ligne.activite)}
                </span>
                <Icone nom="arrow-right" />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Les formalités d'une fiche : laquelle, et où elle en est. Le reste est dans la formalité. */
export function FormalitesFiche({ lignes, total, nommer, recherche }: { lignes: readonly LigneCabinet[]; total: number; /** Plusieurs sociétés se mêlent. */ nommer?: boolean; recherche: string }) {
  if (total === 0) return <p className="doux">Aucune formalité pour l&apos;instant.</p>;
  return (
    <>
      <Courte
        className={`${liste.lignes} ${styles.formalites} ${styles.interne}`}
        lignes={lignes.map((ligne) => {
          const { ton, label } = situation(ligne);
          const formalite = formaliteLabel(ligne.formality_type);
          return (
            <li key={ligne.id}>
              <Link href={`/cabinet/dossiers/${ligne.id}`}>
                <span className={liste.nom}>
                  <b>{nommer ? nomDossier(ligne) : formalite}</b>
                  <small>
                    {nommer ? formalite : `Le ${formatDate(ligne.created_at)}`}, <span className="uni">{ligne.ref}</span>
                  </small>
                </span>
                <Badge ton={ton}>{label}</Badge>
                <Icone nom="arrow-right" />
              </Link>
            </li>
          );
        })}
      />
      {total > lignes.length ? (
        <Link href={adresse("/cabinet/formalites", { q: recherche })} className="lien">
          Voir les {total} formalités
        </Link>
      ) : null}
    </>
  );
}
