import type { Metadata } from "next";
import Link from "@/components/ui/lien";
import { SuiviLecture } from "@/components/dossier/suivi-lecture";
import { Filtres } from "@/components/espace/filtres";
import liste from "@/components/espace/liste.module.css";
import { adresse, lirePage, Pagination } from "@/components/espace/pagination";
import { Technique } from "@/components/supervision/fiche";
import styles from "@/components/supervision/supervision.module.css";
import { Icone } from "@/components/ui/icone";
import { Vide } from "@/components/ui/vide";
import { nomDossier } from "@/lib/adresses";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { formatHeure, jourRelatif, pluriel } from "@/lib/format";
import { lireRecherche, lireTraitements, PAR_PAGE, type Traitement } from "@/lib/supervision";

export const metadata: Metadata = { title: "Traitements" };

const ETATS = { en_cours: "En cours", terminee: "Terminées", echouee: "En échec" } as const;
type Etat = keyof typeof ETATS;

function duree({ started_at, finished_at }: Traitement): string | null {
  if (!finished_at) return null;
  const secondes = Math.max(0, Date.parse(finished_at) - Date.parse(started_at)) / 1000;
  return secondes < 60 ? `${secondes.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s` : `${Math.floor(secondes / 60)} min ${Math.round(secondes % 60)} s`;
}

export default async function TraitementsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase } = await requirePlatformAdmin();
  const parametres = await searchParams;
  const recherche = lireRecherche(parametres);
  const etat: Etat | "" = Object.hasOwn(ETATS, parametres.etat ?? "") ? (parametres.etat as Etat) : "";
  const page = lirePage(parametres.page);
  const { traitements, total } = await lireTraitements(supabase, recherche, etat, page);
  const filtres = { q: recherche.q, jour: recherche.jour };

  return (
    <div className={`${styles.page} ${styles.seule}`}>
      <SuiviLecture documentIds={traitements.filter(({ status, interrompue }) => status === "en_cours" && !interrompue).map(({ document_id }) => document_id)} />
      <section className={styles.liste}>
        <h1>Lectures de documents</h1>
        <div className={styles.filtres}>
          <Filtres valeur={recherche.q} placeholder="Dossier, fichier ou identifiant" date={recherche.jour} gardes={{ etat }} />
          <nav className={liste.segment} aria-label="État">
            <Link href={adresse("/console/traitements", filtres)} aria-current={etat ? undefined : "page"}>
              Toutes
            </Link>
            {Object.entries(ETATS).map(([cle, label]) => (
              <Link key={cle} href={adresse("/console/traitements", { ...filtres, etat: cle })} aria-current={etat === cle ? "page" : undefined}>
                {label}
              </Link>
            ))}
          </nav>
        </div>
        <p className={styles.compte}>{pluriel(total, "lecture", "lectures")}, faites sur notre serveur. Aucune IA extérieure.</p>
        {traitements.length === 0 ? (
          <Vide icone="scan" titre="Aucune lecture ici">
            <p>Chaque document déposé est lu une fois, puis relancé seulement si besoin.</p>
          </Vide>
        ) : (
          <div className={styles.table}>
            {traitements.map((t) => {
              const echec = t.status === "echouee" || t.interrompue;
              return (
                <details key={t.document_id} className={`${styles.rangee} ${echec ? styles.echec : t.status === "en_cours" ? styles.cours : ""}`}>
                  <summary>
                    <time dateTime={t.started_at}>
                      {jourRelatif(t.started_at)}
                      <br />
                      {formatHeure(t.started_at, true)}
                    </time>
                    <i />
                    <span>
                      <b>{t.interrompue ? "Lecture interrompue" : t.status === "echouee" ? "Lecture en échec" : t.status === "en_cours" ? "Lecture en cours" : "Lecture terminée"}</b>
                      <small>
                        {t.documents.original_filename}
                        {duree(t) ? `, ${duree(t)}` : ""}
                      </small>
                    </span>
                    <span className={styles.ou}>{nomDossier(t.dossiers)}</span>
                    <Icone nom="caret-down" />
                  </summary>
                  <Technique
                    valeurs={{
                      opération: "lecture",
                      état: t.interrompue ? "interrompue" : t.status,
                      document: t.document_id,
                      dossier: t.dossier_id,
                      essai: `${t.essais} avec ce moteur, ${t.attempts} en tout`,
                      rejouable: t.status === "echouee" ? (t.retryable ? "oui" : "non") : null,
                      moteur: t.moteur,
                      début: t.started_at,
                      fin: t.finished_at,
                      durée: duree(t),
                      cause: t.error_human,
                    }}
                  />
                  <Link href={`/console/dossiers/${t.dossier_id}/documents/${t.document_id}`} className="lien">
                    Voir ce que le moteur a trouvé
                  </Link>
                </details>
              );
            })}
          </div>
        )}
        <Pagination page={page} total={total} parPage={PAR_PAGE} lien={(cible) => adresse("/console/traitements", { ...filtres, etat, page: cible > 1 ? String(cible) : undefined })} />
      </section>
    </div>
  );
}
