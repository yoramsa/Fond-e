import Link from "@/components/ui/lien";
import { Filtres } from "@/components/espace/filtres";
import liste from "@/components/espace/liste.module.css";
import { adresse, lirePage, Pagination } from "@/components/espace/pagination";
import { Avatar } from "@/components/ui/avatar";
import { ETAPES, RESTE_A_LIVRER, rangEtape } from "@/components/ui/etapes";
import { MiniRoute } from "@/components/ui/route";
import { Vide } from "@/components/ui/vide";
import { adresseDossier, nomDossier } from "@/lib/adresses";
import { requireEquipe } from "@/lib/auth/guards";
import type { Attendu } from "@/lib/engine/demandes";
import { isUuid } from "@/lib/engine/documents";
import { pluriel } from "@/lib/format";
import { compterFile, lireFile, PAR_PAGE, suiviAJour } from "@/lib/suivi";
import styles from "./page.module.css";

const ETATS: Record<string, { label: string; attendu: readonly Attendu[] }> = {
  traiter: { label: "À traiter", attendu: ["equipe", "legalgo"] },
  attente: { label: "En attente", attendu: ["client", "cabinet"] },
  termines: { label: "À livrer et facturer", attendu: ["personne"] },
};

type Parametres = { q?: string; etat?: string; cabinet?: string; page?: string };

export default async function DossiersPage({ searchParams }: { searchParams: Promise<Parametres> }) {
  const personne = await requireEquipe();
  const parametres = await searchParams;
  const q = String(parametres.q ?? "").slice(0, 100);
  const etat = ETATS[parametres.etat ?? ""];
  const cabinet = parametres.cabinet && isUuid(parametres.cabinet) ? parametres.cabinet : undefined;
  const page = lirePage(parametres.page);
  await suiviAJour();
  const [comptes, { lignes, total }, cabinets] = await Promise.all([
    compterFile(personne, { cabinet }),
    lireFile(personne, { attendu: etat?.attendu, cabinet, recherche: q, page }, "priorite"),
    personne.supabase.from("cabinets").select("id, name").order("name").limit(1000),
  ]);
  const compter = (cote?: readonly Attendu[]) =>
    comptes.filter(({ attendu }) => !cote || cote.includes(attendu)).reduce((n, c) => n + c.nombre, 0);

  return (
    <div className={liste.page}>
      <div className={liste.tete}>
        <h1>{q ? pluriel(total, "résultat", "résultats") : pluriel(compter(), "dossier", "dossiers")}</h1>
        <nav className={liste.onglets} aria-label="État">
          <Link href={adresse("/equipe/dossiers", { q, cabinet })} aria-current={etat ? undefined : "page"}>
            Tous
          </Link>
          {Object.entries(ETATS).map(([cle, { label, attendu }]) => (
            <Link
              key={cle}
              href={adresse("/equipe/dossiers", { q, cabinet, etat: cle })}
              aria-current={cle === parametres.etat ? "page" : undefined}
            >
              {label} {compter(attendu)}
            </Link>
          ))}
        </nav>
      </div>
      <div className={liste.barre}>
        <Filtres
          valeur={q}
          placeholder="Client, société, cabinet ou référence"
          gardes={{ etat: parametres.etat }}
          choix={[
            {
              nom: "cabinet",
              label: "Tous les cabinets",
              valeur: cabinet ?? "",
              options: (cabinets.data ?? []).map(({ id, name }) => ({ valeur: id, label: name })),
            },
          ]}
        />
      </div>
      {lignes.length === 0 ? (
        <Vide icone="folder" titre={q ? "Aucun dossier trouvé" : "Aucun dossier ici"}>
          <p>{q ? `Rien ne correspond à « ${q} ». Essayez un autre nom, ou la référence.` : "Les dossiers arrivent quand un cabinet confie une formalité."}</p>
        </Vide>
      ) : (
        <ul className={`${liste.lignes} ${styles.dossiers}`}>
          {lignes.map((ligne) => (
            <li key={ligne.id}>
              <Link href={adresseDossier(ligne.id)}>
                <span className={liste.nom}>
                  <b>{nomDossier(ligne)}</b>
                  <small>
                    {ligne.company_name ? `${ligne.client_full_name}, ` : null}
                    {ligne.ref}
                  </small>
                </span>
                <span className={`${liste.filet} ${styles.cabinet}`}>{ligne.cabinet}</span>
                <span className={styles.etape}>
                  <MiniRoute rang={rangEtape(ligne.formality_type, ligne.etape)} />
                  <small>{ligne.action === "termine" ? ETAPES[6] : ligne.etape}</small>
                </span>
                <span className={ligne.attendu === "equipe" ? styles.agir : styles.libelle}>{ligne.action === "termine" ? RESTE_A_LIVRER : ligne.libelle}</span>
                <span className={styles.responsable} title={ligne.responsable_nom ?? "Sans responsable"}>
                  <Avatar nom={ligne.responsable_nom} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pagination
        page={page}
        total={total}
        parPage={PAR_PAGE}
        lien={(cible) => adresse("/equipe/dossiers", { ...parametres, page: cible > 1 ? String(cible) : undefined })}
      />
    </div>
  );
}
