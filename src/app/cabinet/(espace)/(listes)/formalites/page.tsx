import type { Metadata } from "next";
import { LignesFormalites } from "@/components/cabinet/lignes";
import styles from "@/components/cabinet/repertoire.module.css";
import { Filtres } from "@/components/espace/filtres";
import liste from "@/components/espace/liste.module.css";
import { adresse, lirePage, Pagination } from "@/components/espace/pagination";
import { ETAPES } from "@/components/ui/etapes";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { Vide } from "@/components/ui/vide";
import { requireCabinetMember } from "@/lib/auth/guards";
import { FORMALITES } from "@/lib/engine/formalites";
import { compterFormalites, lireFile, PAR_PAGE, rafraichirSuivi, type CompteCabinet, type Filtres as FiltresFile, type Tri } from "@/lib/suivi";

export const metadata: Metadata = { title: "Formalités" };

const ETATS: Record<string, { label: string; compte: (n: CompteCabinet) => number; filtre: Partial<FiltresFile>; discret?: true }> = {
  encours: { label: "En cours", compte: (n) => n.toutes - n.termine, filtre: { attendu: ["equipe", "legalgo", "cabinet", "client"] } },
  vous: { label: "À vous", compte: (n) => n.vous, filtre: { aVous: true } },
  legalgo: { label: "Légalgo", compte: (n) => n.legalgo, filtre: { aVous: false, attendu: ["equipe", "legalgo", "cabinet"] } },
  client: { label: "Client", compte: (n) => n.client, filtre: { aVous: false, attendu: "client" } },
  attente: { label: "Sans réponse", compte: (n) => n.sans_reponse, filtre: { sansReponse: true }, discret: true },
  termine: { label: "Terminées", compte: (n) => n.termine, filtre: { aVous: false, attendu: "personne" } },
};
const TRIS: { valeur: Tri; label: string }[] = [
  { valeur: "activite", label: "Dernière activité" },
  { valeur: "attente", label: "Attente la plus longue" },
  { valeur: "anciennes", label: "Les plus anciennes" },
  { valeur: "nom", label: "Nom, de A à Z" },
];
/** Les étapes du moteur, sous les noms que le cabinet voit partout ailleurs. */
const etapes = [...new Set(FORMALITES.flatMap((formalite) => formalite.etapes.map(({ label }) => label)))].map((valeur, i) => ({
  valeur,
  label: `${i + 1}. ${ETAPES[i] ?? valeur}`,
}));
type Parametres = { q?: string; etat?: string; etape?: string; tri?: string; page?: string };

export default async function FormalitesPage({ searchParams }: { searchParams: Promise<Parametres> }) {
  const personne = await requireCabinetMember();
  const parametres = await searchParams;
  const q = String(parametres.q ?? "").slice(0, 100);
  const etat = Object.hasOwn(ETATS, parametres.etat ?? "") ? parametres.etat! : undefined;
  const etape = etapes.find(({ valeur }) => valeur === parametres.etape)?.valeur;
  const tri = TRIS.find(({ valeur }) => valeur === parametres.tri)?.valeur;
  const page = lirePage(parametres.page);
  const gardes = { q, etat, etape, tri };
  await rafraichirSuivi(personne);
  const [{ lignes, total }, compte] = await Promise.all([
    lireFile(personne, { cabinet: personne.cabinetId, recherche: q, etape, page, ...(etat ? ETATS[etat]!.filtre : {}) }, tri ?? "cabinet"),
    compterFormalites(personne, { recherche: q, etape }),
  ]);
  const filtree = Boolean(q || etape);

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
          <Link href={adresse("/cabinet/formalites", { ...gardes, etat: undefined })} aria-current={etat ? undefined : "page"}>
            Toutes {compte.toutes}
          </Link>
          {Object.entries(ETATS).map(([cle, { label, compte: compter, discret }]) =>
            discret && compter(compte) === 0 && cle !== etat ? null : (
              <Link key={cle} href={adresse("/cabinet/formalites", { ...gardes, etat: cle })} aria-current={cle === etat ? "page" : undefined}>
                {label} {compter(compte)}
              </Link>
            )
          )}
        </nav>
        <Filtres
          valeur={q}
          placeholder="Client, société, référence, SIREN"
          gardes={{ etat }}
          choix={[
            { nom: "etape", label: "Toutes les étapes", valeur: etape ?? "", options: etapes },
            { nom: "tri", label: "À vous d'abord", valeur: tri ?? "", options: TRIS },
          ]}
        />
      </div>
      {etat === "attente" ? <p className={liste.note}>Votre client, ou votre cabinet, a la main depuis au moins 7 jours.</p> : null}
      {lignes.length === 0 ? (
        <Vide icone="folder" titre={filtree ? "Aucune formalité trouvée" : "Aucune formalité ici"}>
          <p>{filtree ? "Rien ne correspond à cette recherche." : compte.toutes === 0 ? "Confiez votre première formalité : Légalgo s'occupe de la suite." : "Choisissez un autre onglet."}</p>
        </Vide>
      ) : (
        <LignesFormalites lignes={lignes} />
      )}
      <Pagination page={page} total={total} parPage={PAR_PAGE} lien={(cible) => adresse("/cabinet/formalites", { ...gardes, page: cible > 1 ? String(cible) : undefined })} />
    </div>
  );
}
