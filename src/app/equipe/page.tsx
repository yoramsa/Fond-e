import type { Route } from "next";
import Link from "next/link";
import { badge } from "@/components/dossier/badge";
import { lirePage, Pagination } from "@/components/espace/pagination";
import { Recherche } from "@/components/espace/recherche";
import { requireEquipe } from "@/lib/auth/guards";
import { ACTIONS, type Action, type Attendu } from "@/lib/engine/demandes";
import { isUuid } from "@/lib/engine/documents";
import { depuis } from "@/lib/format";
import { compterFile, lireFile, PAR_PAGE, rafraichirSuivi, type LigneFile } from "@/lib/suivi";
import styles from "./page.module.css";

const VUES: { cle: string; label: string; attendu?: Attendu }[] = [
  { cle: "a_traiter", label: "À traiter", attendu: "equipe" },
  { cle: "client", label: "Chez le client", attendu: "client" },
  { cle: "cabinet", label: "Chez le cabinet", attendu: "cabinet" },
  { cle: "termines", label: "Terminés", attendu: "personne" },
  { cle: "tous", label: "Tous" },
];

type Parametres = { vue?: string; action?: string; q?: string; cabinet?: string; a?: string; page?: string };

function adresse(parametres: Parametres): Route {
  const entrees = Object.entries(parametres).filter((entree): entree is [string, string] => Boolean(entree[1]));
  return (entrees.length > 0 ? `/equipe?${new URLSearchParams(entrees)}` : "/equipe") as Route;
}

function Ligne({ ligne }: { ligne: LigneFile }) {
  const urgence = ligne.priorite === 1 ? badge.danger : ligne.priorite <= 3 ? badge.attention : badge.neutre;
  return (
    <Link href={`/equipe/dossiers/${ligne.id}`} className={styles.ligne}>
      <span className={styles.qui}>
        <span className={styles.client}>{ligne.client_full_name}</span>
        <span className={styles.detail}>
          {ligne.ref} · {ligne.cabinet}
          {ligne.company_name ? ` · ${ligne.company_name}` : ""}
        </span>
      </span>
      <span className={styles.etape}>{ligne.etape}</span>
      <span className={styles.action}>
        <span className={`${badge.badge} ${urgence}`}>{ligne.libelle}</span>
        <span className={styles.detail}>
          {depuis(ligne.depuis)} · {ligne.responsable_nom ?? "Sans responsable"}
        </span>
      </span>
    </Link>
  );
}

export default async function FileDeTravailPage({ searchParams }: { searchParams: Promise<Parametres> }) {
  const personne = await requireEquipe();
  const parametres = await searchParams;
  const vue = VUES.find(({ cle }) => cle === parametres.vue) ?? VUES[0]!;
  const action = parametres.action && parametres.action in ACTIONS ? (parametres.action as Action) : undefined;
  const cabinet = parametres.cabinet && isUuid(parametres.cabinet) ? parametres.cabinet : undefined;
  const responsable = parametres.a === "moi" ? personne.user.id : undefined;
  const page = lirePage(parametres.page);
  const q = String(parametres.q ?? "").slice(0, 100);

  const enAttente = await rafraichirSuivi(personne);
  const [comptes, { lignes, total }, filtre] = await Promise.all([
    compterFile(personne, { responsable, cabinet }),
    // Une recherche porte sur tous les dossiers, quelle que soit la vue.
    lireFile(personne, { attendu: q ? undefined : vue.attendu, action: q ? undefined : action, cabinet, responsable, recherche: q, page }, "priorite"),
    cabinet ? personne.supabase.from("cabinets").select("name").eq("id", cabinet).maybeSingle() : null,
  ]);
  const compter = (attendu?: Attendu) =>
    comptes.filter((c) => !attendu || c.attendu === attendu).reduce((somme, { nombre }) => somme + nombre, 0);
  const garder = { cabinet, a: parametres.a === "moi" ? "moi" : undefined };
  const actions = comptes
    .filter(({ attendu }) => attendu === "equipe")
    .sort((a, b) => Object.keys(ACTIONS).indexOf(a.action) - Object.keys(ACTIONS).indexOf(b.action));

  return (
    <div>
      <div className={styles.haut}>
        <div>
          <h1 className={styles.h1}>Dossiers</h1>
          <p className={styles.detail}>
            {filtre?.data ? `${filtre.data.name} · ` : ""}
            {compter("equipe")} à traiter sur {compter()}
          </p>
        </div>
        <Recherche valeur={q} placeholder="Client, société, cabinet ou référence" filtres={garder} />
      </div>

      <nav className={styles.vues} aria-label="Vues">
        {VUES.map(({ cle, label, attendu }) => (
          <Link
            key={cle}
            href={adresse({ ...garder, vue: cle === "a_traiter" ? undefined : cle })}
            className={styles.vue}
            aria-current={cle === (q ? "tous" : vue.cle) ? "page" : undefined}
          >
            {label} <span className={styles.compte}>{compter(attendu)}</span>
          </Link>
        ))}
      </nav>

      <div className={styles.filtres}>
        {!q && vue.cle === "a_traiter"
          ? actions.map((c) => (
              <Link
                key={c.action}
                href={adresse({ ...garder, action: c.action === action ? undefined : c.action })}
                className={styles.filtre}
                aria-current={c.action === action ? "true" : undefined}
              >
                {ACTIONS[c.action]} <span className={styles.compte}>{c.nombre}</span>
              </Link>
            ))
          : null}
        <Link
          href={adresse({ ...parametres, page: undefined, a: responsable ? undefined : "moi" })}
          className={styles.filtre}
          aria-current={responsable ? "true" : undefined}
        >
          Mes dossiers
        </Link>
        {cabinet || q ? (
          <Link href="/equipe" className={styles.effacer}>
            Effacer les filtres
          </Link>
        ) : null}
      </div>

      {enAttente > 0 ? (
        <p className={styles.detail} role="status">
          {enAttente} dossiers sont encore en cours de mise à jour. Actualisez la page pour les classer.
        </p>
      ) : null}

      {lignes.length === 0 ? (
        <p className={styles.vide}>{q ? `Aucun dossier ne correspond à « ${q} ».` : "Aucun dossier ici."}</p>
      ) : (
        <div className={styles.liste}>
          {lignes.map((ligne) => (
            <Ligne key={ligne.id} ligne={ligne} />
          ))}
        </div>
      )}
      <Pagination
        page={page}
        total={total}
        parPage={PAR_PAGE}
        lien={(cible) => adresse({ ...parametres, page: cible > 1 ? String(cible) : undefined })}
      />
    </div>
  );
}
