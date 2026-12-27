import Link from "@/components/ui/lien";
import { Filtres } from "@/components/espace/filtres";
import liste from "@/components/espace/liste.module.css";
import { adresse, lirePage, Pagination } from "@/components/espace/pagination";
import { ETAPES, rangEtape } from "@/components/ui/etapes";
import { Icone } from "@/components/ui/icone";
import { MiniRoute } from "@/components/ui/route";
import { Vide } from "@/components/ui/vide";
import { nomDossier } from "@/lib/adresses";
import { requireCabinetMember } from "@/lib/auth/guards";
import type { Attendu } from "@/lib/engine/demandes";
import { formaliteLabel } from "@/lib/engine/formalites";
import { lireFile, PAR_PAGE, rafraichirSuivi } from "@/lib/suivi";
import { situation } from "../../../situation";
import styles from "./page.module.css";

const ETATS: Record<string, { label: string; aVous: boolean; attendu?: readonly Attendu[] }> = {
  vous: { label: "À vous", aVous: true },
  legalgo: { label: "Légalgo", aVous: false, attendu: ["equipe", "legalgo", "cabinet"] },
  client: { label: "Client", aVous: false, attendu: ["client"] },
  termine: { label: "Terminées", aVous: false, attendu: ["personne"] },
};
type Parametres = { q?: string; etat?: string; page?: string };

export default async function FormalitesPage({ searchParams }: { searchParams: Promise<Parametres> }) {
  const personne = await requireCabinetMember();
  const parametres = await searchParams;
  const q = String(parametres.q ?? "").slice(0, 100);
  const etat = Object.hasOwn(ETATS, parametres.etat ?? "") ? ETATS[parametres.etat!] : undefined;
  const page = lirePage(parametres.page);
  await rafraichirSuivi(personne);
  const lire = (filtre: { aVous?: boolean; attendu?: readonly Attendu[] }, cible = 1) =>
    lireFile(personne, { cabinet: personne.cabinetId, recherche: q, page: cible, aVous: filtre.aVous, attendu: filtre.attendu }, "cabinet");
  const [{ lignes, total }, toutes, ...totaux] = await Promise.all([
    lire(etat ?? {}, page),
    lire({}),
    ...Object.values(ETATS).map((filtre) => lire(filtre)),
  ]);

  return (
    <div className={styles.page}>
      <div className={styles.tete}>
        <h1>Vos formalités</h1>
        <Link href="/cabinet/dossiers/nouveau" className="btn btn1" aria-label="Confier une formalité">
          <Icone nom="plus" />
          <span className="ordi">Confier une formalité</span>
        </Link>
      </div>
      <div className={styles.barre}>
        <nav className={liste.onglets} aria-label="État">
          <Link href={adresse("/cabinet/formalites", { q })} aria-current={etat ? undefined : "page"}>
            Toutes {toutes.total}
          </Link>
          {Object.entries(ETATS).map(([cle, { label }], i) => (
            <Link key={cle} href={adresse("/cabinet/formalites", { q, etat: cle })} aria-current={cle === parametres.etat ? "page" : undefined}>
              {label} {totaux[i]!.total}
            </Link>
          ))}
        </nav>
        <Filtres valeur={q} placeholder="Client, société, référence" gardes={{ etat: parametres.etat }} />
      </div>
      {lignes.length === 0 ? (
        <Vide icone="folder" titre={q ? "Aucune formalité trouvée" : "Aucune formalité ici"}>
          <p>{q ? `Rien ne correspond à « ${q} ».` : toutes.total === 0 ? "Confiez votre première formalité : Légalgo s'occupe de la suite." : "Choisissez un autre onglet."}</p>
        </Vide>
      ) : (
        <ul className={styles.liste}>
          {lignes.map((ligne) => {
            const { ton, icone, label } = situation(ligne);
            const rang = rangEtape(ligne.formality_type, ligne.etape);
            const terminee = ton === "termine";
            return (
              <li key={ligne.id} className={styles[ton]}>
                <Link href={`/cabinet/dossiers/${ligne.id}`}>
                  <span className={styles.nom}>
                    <b>{nomDossier(ligne)}</b>
                    <small>{ligne.company_name ? ligne.client_full_name : ligne.ref}</small>
                  </span>
                  <span className={styles.formalite}>
                    {formaliteLabel(ligne.formality_type)}
                    <small>{ligne.ref}</small>
                  </span>
                  <span className={styles.etape}>
                    <MiniRoute rang={rang} terminee={terminee} />
                    <small>{terminee ? "Terminée" : `Étape ${rang} sur ${ETAPES.length}`}</small>
                  </span>
                  <span className={styles.etat}>
                    <Icone nom={icone} />
                    {label}
                  </span>
                  <Icone nom="caret-right" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Pagination page={page} total={total} parPage={PAR_PAGE} lien={(cible) => adresse("/cabinet/formalites", { ...parametres, page: cible > 1 ? String(cible) : undefined })} />
    </div>
  );
}
