import styles from "@/components/cabinet/repertoire.module.css";
import { Filtres } from "@/components/espace/filtres";
import liste from "@/components/espace/liste.module.css";
import { adresse, lirePage, Pagination } from "@/components/espace/pagination";
import { LienFiche } from "@/components/espace/zones";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { Badge } from "@/components/ui/signature";
import { Vide } from "@/components/ui/vide";
import { requireCabinetMember } from "@/lib/auth/guards";
import { anciennete, formatDate, formatSiren, pluriel } from "@/lib/format";
import { lireSocietes } from "@/lib/repertoire";
import { PAR_PAGE, rafraichirSuivi } from "@/lib/suivi";

const TRIS = [
  { valeur: "activite", label: "Dernière activité" },
  { valeur: "echeance", label: "Prochaine échéance" },
] as const;
export type Parametres = { q?: string; tri?: string; page?: string };

export async function Liste({ parametres = {} }: { parametres?: Parametres }) {
  const personne = await requireCabinetMember();
  const q = String(parametres.q ?? "").slice(0, 100);
  const tri = TRIS.find(({ valeur }) => valeur === parametres.tri)?.valeur;
  const page = lirePage(parametres.page);
  await rafraichirSuivi(personne);
  const { lignes, total } = await lireSocietes(personne, q, tri ?? "nom", page);
  return (
    <>
      <div className={liste.tete}>
        <h1>{tri === "echeance" ? "Prochaines échéances" : "Vos sociétés"}</h1>
        <Link href="/cabinet/societes/nouveau" className="btn btn2" aria-label="Ajouter une société">
          <Icone nom="plus" />
          <span className={styles.siLarge}>Ajouter une société</span>
        </Link>
      </div>
      {total === 0 && !q && !tri ? null : (
        <div className={liste.barre}>
          <Filtres page="/cabinet/societes" valeur={q} placeholder="Nom, forme, SIREN" choix={[{ nom: "tri", label: "Nom, de A à Z", valeur: tri ?? "", options: TRIS }]} />
        </div>
      )}
      {lignes.length === 0 ? (
        <Vide icone="buildings" titre={q ? "Aucune société trouvée" : tri === "echeance" ? "Aucune échéance notée" : "Vos sociétés apparaîtront ici"}>
          <p>
            {q
              ? `Rien ne correspond à « ${q} ».`
              : tri === "echeance"
                ? "Ajoutez une échéance depuis la fiche d'une société."
                : "Une formalité avec un nom de société crée sa fiche. Vous pouvez aussi en ajouter une."}
          </p>
        </Vide>
      ) : (
        <>
          <div className={`${styles.colonnes} ${styles.fiches}`} aria-hidden="true">
            <span>Société</span>
            <span>Clients</span>
            <span>Formalités</span>
            <span className={styles.date}>Activité</span>
          </div>
          <ul className={`${liste.lignes} ${styles.fiches}`}>
            {lignes.map(({ id, denomination, forme, siren, clients, en_cours, terminees, echeance, activite }) => (
              <li key={id}>
                <LienFiche page="/cabinet/societes" id={id}>
                  <span className={liste.nom}>
                    <b>{denomination}</b>
                    <small>{[forme, siren ? formatSiren(siren) : en_cours > 0 ? "en création" : null].filter(Boolean).join(", ") || "SIREN à compléter"}</small>
                  </span>
                  <span className={`coupe ${liste.filet} ${styles.second}`}>{clients ?? <span className="doux">Aucun client lié</span>}</span>
                  <span className={styles.etat}>
                    {echeance ? (
                      <Badge ton={tri === "echeance" ? "alerte" : "neutre"}>Échéance le {formatDate(echeance)}</Badge>
                    ) : en_cours > 0 ? (
                      <Badge ton="legalgo">{en_cours} en cours</Badge>
                    ) : terminees > 0 ? (
                      <Badge ton="neutre">{pluriel(terminees, "terminée", "terminées")}</Badge>
                    ) : (
                      <span className="doux petit">Aucune</span>
                    )}
                  </span>
                  <span className={styles.date}>
                    <span className="masque">Dernière activité : </span>
                    {anciennete(activite)}
                  </span>
                  <Icone nom="arrow-right" />
                </LienFiche>
              </li>
            ))}
          </ul>
        </>
      )}
      <Pagination page={page} total={total} parPage={PAR_PAGE} lien={(cible) => adresse("/cabinet/societes", { q, tri, page: cible > 1 ? String(cible) : undefined })} />
    </>
  );
}
