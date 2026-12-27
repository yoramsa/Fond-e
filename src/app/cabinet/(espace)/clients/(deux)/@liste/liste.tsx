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
import { anciennete, pluriel } from "@/lib/format";
import { lireClients } from "@/lib/repertoire";
import { PAR_PAGE, rafraichirSuivi } from "@/lib/suivi";

export type Parametres = { q?: string; tri?: string; page?: string };

export async function Liste({ parametres = {} }: { parametres?: Parametres }) {
  const personne = await requireCabinetMember();
  const q = String(parametres.q ?? "").slice(0, 100);
  const tri = parametres.tri === "activite" ? "activite" : undefined;
  const page = lirePage(parametres.page);
  await rafraichirSuivi(personne);
  const { lignes, total } = await lireClients(personne, q, tri ?? "nom", page);
  return (
    <>
      <div className={liste.tete}>
        <h1>Vos clients</h1>
        <Link href="/cabinet/clients/nouveau" className="btn btn2" aria-label="Ajouter un client">
          <Icone nom="user-plus" />
          <span className={styles.siLarge}>Ajouter un client</span>
        </Link>
      </div>
      {total === 0 && !q ? null : (
        <div className={liste.barre}>
          <Filtres
            page="/cabinet/clients"
            valeur={q}
            placeholder="Nom, e-mail, téléphone"
            choix={[{ nom: "tri", label: "Nom, de A à Z", valeur: tri ?? "", options: [{ valeur: "activite", label: "Dernière activité" }] }]}
          />
        </div>
      )}
      {lignes.length === 0 ? (
        <Vide icone="users" titre={q ? "Aucun client trouvé" : "Votre répertoire se remplit tout seul"}>
          <p>{q ? `Rien ne correspond à « ${q} ».` : "Chaque formalité confiée crée la fiche de son client. Vous pouvez aussi en ajouter une."}</p>
        </Vide>
      ) : (
        <>
          <div className={`${styles.colonnes} ${styles.fiches}`} aria-hidden="true">
            <span>Client</span>
            <span>Société</span>
            <span>Formalités</span>
            <span className={styles.date}>Activité</span>
          </div>
          <ul className={`${liste.lignes} ${styles.fiches}`}>
            {lignes.map(({ id, nature, nom, interlocuteur, email, telephone, societes, en_cours, terminees, activite }) => (
              <li key={id}>
                <LienFiche page="/cabinet/clients" id={id}>
                  <span className={liste.nom}>
                    <b>{nom}</b>
                    <small className="coupe">{email ?? telephone ?? interlocuteur ?? (nature === "morale" ? "Personne morale" : "Coordonnées à compléter")}</small>
                  </span>
                  <span className={`coupe ${liste.filet} ${styles.second}`}>{societes ?? <span className="doux">Aucune société</span>}</span>
                  <span className={styles.etat}>
                    {en_cours > 0 ? (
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
      <Pagination page={page} total={total} parPage={PAR_PAGE} lien={(cible) => adresse("/cabinet/clients", { q, tri, page: cible > 1 ? String(cible) : undefined })} />
    </>
  );
}
