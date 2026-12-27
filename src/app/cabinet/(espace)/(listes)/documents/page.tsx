import type { Metadata } from "next";
import { LignesDocuments } from "@/components/cabinet/lignes";
import styles from "@/components/cabinet/repertoire.module.css";
import { Filtres } from "@/components/espace/filtres";
import liste from "@/components/espace/liste.module.css";
import { adresse, lirePage, Pagination } from "@/components/espace/pagination";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { Vide } from "@/components/ui/vide";
import { requireCabinetMember } from "@/lib/auth/guards";
import { ETATS_DOCUMENT, type EtatDocument } from "@/lib/engine/classement";
import { isUuid } from "@/lib/engine/documents";
import { isPieceCode, PIECES } from "@/lib/engine/pieces";
import { lireClient, lireDocuments, lireSociete } from "@/lib/repertoire";
import { PAR_PAGE, rafraichirSuivi } from "@/lib/suivi";

export const metadata: Metadata = { title: "Documents" };
const TYPES = Object.entries(PIECES)
  .map(([valeur, { label }]) => ({ valeur, label }))
  .sort((a, b) => a.label.localeCompare(b.label, "fr"));
const ETATS = Object.entries(ETATS_DOCUMENT).map(([valeur, label]) => ({ valeur, label }));
type Parametres = { q?: string; type?: string; etat?: string; client?: string; societe?: string; page?: string };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<Parametres> }) {
  const personne = await requireCabinetMember();
  const parametres = await searchParams;
  const q = String(parametres.q ?? "").slice(0, 100);
  const type = isPieceCode(parametres.type) ? parametres.type : undefined;
  const etat = Object.hasOwn(ETATS_DOCUMENT, parametres.etat ?? "") ? (parametres.etat as EtatDocument) : undefined;
  const client = isUuid(parametres.client ?? "") ? parametres.client : undefined;
  const societe = isUuid(parametres.societe ?? "") ? parametres.societe : undefined;
  const page = lirePage(parametres.page);
  await rafraichirSuivi(personne);
  const [{ lignes, total }, ficheClient, ficheSociete] = await Promise.all([
    lireDocuments(personne, { recherche: q, type, etat, client, societe }, page),
    client ? lireClient(personne, client) : null,
    societe ? lireSociete(personne, societe) : null,
  ]);
  const fiche = ficheClient?.nom ?? ficheSociete?.denomination;
  const gardes = { q, type, etat, client, societe };
  const filtree = Boolean(q || type || etat || client || societe);
  return (
    <div className={styles.page}>
      <div className={styles.tete}>
        <h1>Vos documents</h1>
      </div>
      {total === 0 && !filtree ? null : (
        <div className={styles.barre}>
          <Filtres
            valeur={q}
            placeholder="Document, client, société"
            gardes={{ client, societe }}
            choix={[
              { nom: "type", label: "Tous les types", valeur: type ?? "", options: TYPES },
              { nom: "etat", label: "Tous les états", valeur: etat ?? "", options: ETATS },
            ]}
          />
          {fiche ? (
            <div>
              <Link href={adresse("/cabinet/documents", { q, type, etat })} className={liste.puce} aria-label={`Ne plus limiter à ${fiche}`} style={{ width: "fit-content" }}>
                {fiche}
                <Icone nom="x" />
              </Link>
            </div>
          ) : null}
        </div>
      )}
      {lignes.length === 0 ? (
        <Vide icone="files" titre={filtree ? "Aucun document trouvé" : "Aucun document pour l'instant"}>
          <p>{filtree ? "Rien ne correspond à cette recherche." : "Les documents de toutes vos formalités seront réunis ici."}</p>
        </Vide>
      ) : (
        <LignesDocuments lignes={lignes} />
      )}
      <Pagination page={page} total={total} parPage={PAR_PAGE} lien={(cible) => adresse("/cabinet/documents", { ...gardes, page: cible > 1 ? String(cible) : undefined })} />
    </div>
  );
}
