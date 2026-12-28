import type { Metadata } from "next";
import { ChoixFiche } from "@/components/cabinet/choix-fiche";
import type { DocumentRange } from "@/components/cabinet/document";
import { ListeDocuments } from "@/components/cabinet/documents";
import { Filtres } from "@/components/espace/filtres";
import liste from "@/components/espace/liste.module.css";
import { adresse, lirePage, Pagination } from "@/components/espace/pagination";
import Link from "@/components/ui/lien";
import { Vide } from "@/components/ui/vide";
import { isUuid } from "@/lib/engine/documents";
import { isPieceCode, PIECES } from "@/lib/engine/pieces";
import { natureDe, NATURES, type Nature } from "@/lib/rangement";
import { lireClient, lireDocuments, lireSociete, type LigneDocument } from "@/lib/repertoire";
import { cabinetAJour, PAR_PAGE } from "@/lib/suivi";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Documents" };
const TYPES = Object.entries(PIECES)
  .map(([valeur, { label }]) => ({ valeur, label }))
  .sort((a, b) => a.label.localeCompare(b.label, "fr"));
/** Documents montrés d'emblée par société, quand plusieurs se partagent la page. */
const APERCU = 4;
type Parametres = { q?: string; type?: string; client?: string; societe?: string; tous?: string; page?: string };

const ranger = ({ id, dossier_id, ref, type, libelle, original_filename, etat, origine, created_at, size_bytes }: LigneDocument): DocumentRange => ({
  id,
  nom: libelle ?? original_filename,
  icone: NATURES[natureDe(type)].icone,
  etat,
  fichier: original_filename,
  origine,
  le: created_at,
  octets: size_bytes,
  dossier: { id: dossier_id, ref },
});

/** Retrouver un document parmi tous les clients. Une société par groupe ; seule, ses documents se rangent par nature. */
export default async function DocumentsPage({ searchParams }: { searchParams: Promise<Parametres> }) {
  const personne = await cabinetAJour();
  const parametres = await searchParams;
  const q = String(parametres.q ?? "").slice(0, 100);
  const type = isPieceCode(parametres.type) ? parametres.type : undefined;
  const client = isUuid(parametres.client ?? "") ? parametres.client : undefined;
  const societe = isUuid(parametres.societe ?? "") ? parametres.societe : undefined;
  const tous = parametres.tous === "1" ? "1" : undefined;
  const page = lirePage(parametres.page);
  const [{ lignes, total }, ficheClient, ficheSociete] = await Promise.all([
    lireDocuments(personne, { recherche: q, type, client, societe, tous: Boolean(tous) }, page),
    client ? lireClient(personne, client) : null,
    societe ? lireSociete(personne, societe) : null,
  ]);
  const gardes = { q, type, client, societe, tous };
  const filtree = Boolean(q || type || client || societe);
  const groupes = [...Map.groupBy(lignes, (ligne) => ligne.societe_id ?? ligne.client_id ?? ligne.dossier_id).values()];
  const seul = groupes.length === 1 ? groupes[0] : undefined;
  const natures = Map.groupBy(seul ?? [], (ligne) => natureDe(ligne.type));

  return (
    <div className={`${liste.page} ${styles.page}`}>
      <div className={liste.tete}>
        <h1>Vos documents</h1>
      </div>
      <div className={liste.barre}>
        <Filtres valeur={q} placeholder="Document, client, société" gardes={{ client, societe, tous }} choix={[{ nom: "type", label: "Type", valeur: type ?? "", options: TYPES }]}>
          <ChoixFiche genre="client" choisie={ficheClient?.nom} />
          <ChoixFiche genre="societe" choisie={ficheSociete?.denomination} />
        </Filtres>
      </div>
      {lignes.length === 0 ? (
        <Vide icone="files" titre={filtree ? "Aucun document trouvé" : "Aucun document pour l'instant"}>
          <p>{filtree ? "Rien ne correspond à cette recherche." : "Les documents de toutes vos formalités seront réunis ici."}</p>
        </Vide>
      ) : null}
      {groupes.map((groupe) => {
        const { dossier_id, client_id, societe_id, nom, client_full_name } = groupe[0]!;
        const filtre = societe_id ? { societe: societe_id } : client_id ? { client: client_id } : null;
        return (
          <section key={societe_id ?? client_id ?? dossier_id} className={styles.groupe}>
            <h2>
              {filtre && !seul ? <Link href={adresse("/cabinet/documents", { ...gardes, ...filtre })}>{nom}</Link> : nom}
              {client_full_name === nom ? null : <small>{client_full_name}</small>}
            </h2>
            {seul ? (
              (Object.keys(NATURES) as Nature[]).map((nature) => {
                const documents = natures.get(nature);
                return documents ? (
                  <div key={nature}>
                    <h3>{NATURES[nature].label}</h3>
                    <ListeDocuments documents={documents.map(ranger)} />
                  </div>
                ) : null;
              })
            ) : (
              <ListeDocuments documents={groupe.map(ranger)} visibles={APERCU} />
            )}
          </section>
        );
      })}
      <Pagination page={page} total={total} parPage={PAR_PAGE} lien={(cible) => adresse("/cabinet/documents", { ...gardes, page: cible > 1 ? String(cible) : undefined })} />
      {total > 0 || filtree ? (
        <Link href={adresse("/cabinet/documents", { ...gardes, tous: tous ? undefined : "1" })} className="lien">
          {tous ? "Masquer les documents remplacés ou écartés" : "Afficher aussi les documents remplacés ou écartés"}
        </Link>
      ) : null}
    </div>
  );
}
