import type { Metadata } from "next";
import styles from "@/components/cabinet/repertoire.module.css";
import { Filtres } from "@/components/espace/filtres";
import { adresse, lirePage, Pagination } from "@/components/espace/pagination";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { Vide } from "@/components/ui/vide";
import { requireCabinetMember } from "@/lib/auth/guards";
import { anciennete, formatDate, formatSiren, pluriel } from "@/lib/format";
import { lireSocietes } from "@/lib/repertoire";
import { PAR_PAGE, rafraichirSuivi } from "@/lib/suivi";

export const metadata: Metadata = { title: "Sociétés" };
const TRIS = [
  { valeur: "activite", label: "Dernière activité" },
  { valeur: "echeance", label: "Prochaine échéance" },
] as const;
type Parametres = { q?: string; tri?: string; page?: string };

export default async function SocietesPage({ searchParams }: { searchParams: Promise<Parametres> }) {
  const personne = await requireCabinetMember();
  const parametres = await searchParams;
  const q = String(parametres.q ?? "").slice(0, 100);
  const tri = TRIS.find(({ valeur }) => valeur === parametres.tri)?.valeur;
  const page = lirePage(parametres.page);
  await rafraichirSuivi(personne);
  const { lignes, total } = await lireSocietes(personne, q, tri ?? "nom", page);
  return (
    <div className={styles.page}>
      <div className={styles.tete}>
        <h1>{tri === "echeance" ? "Prochaines échéances" : "Vos sociétés"}</h1>
        <Link href="/cabinet/societes/nouveau" className="btn btn2" aria-label="Ajouter une société">
          <Icone nom="plus" />
          <span className="ordi">Ajouter une société</span>
        </Link>
      </div>
      {total === 0 && !q && !tri ? null : (
        <div className={styles.barre}>
          <Filtres valeur={q} placeholder="Nom, forme, SIREN" choix={[{ nom: "tri", label: "Nom, de A à Z", valeur: tri ?? "", options: TRIS }]} />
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
        <ul className={`${styles.liste} ${styles.fiches}`}>
          {lignes.map(({ id, denomination, forme, siren, clients, en_cours, terminees, echeance, activite }) => (
            <li key={id}>
              <Link href={`/cabinet/societes/${id}`}>
                <span className={styles.nom}>
                  <b>{denomination}</b>
                  <small>{[forme, siren ? formatSiren(siren) : en_cours > 0 ? "en création" : null].filter(Boolean).join(", ") || "SIREN à compléter"}</small>
                </span>
                <span className={`coupe ${styles.large}`}>{clients ?? <span className="doux">Aucun client lié</span>}</span>
                <span className={styles.second}>
                  {en_cours > 0 ? <b>{pluriel(en_cours, "formalité en cours", "formalités en cours")}</b> : <span className="doux">{terminees > 0 ? pluriel(terminees, "formalité terminée", "formalités terminées") : "Aucune formalité"}</span>}
                  {echeance ? <small>Échéance le {formatDate(echeance)}</small> : null}
                </span>
                <span className={styles.date}>
                  <span className="masque">Dernière activité : </span>
                  {anciennete(activite)}
                </span>
                <Icone nom="caret-right" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} total={total} parPage={PAR_PAGE} lien={(cible) => adresse("/cabinet/societes", { q, tri, page: cible > 1 ? String(cible) : undefined })} />
    </div>
  );
}
