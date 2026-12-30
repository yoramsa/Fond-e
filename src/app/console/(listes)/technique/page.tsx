import type { Metadata } from "next";
import Link from "@/components/ui/lien";
import { Filtres } from "@/components/espace/filtres";
import liste from "@/components/espace/liste.module.css";
import { adresse, lirePage, Pagination } from "@/components/espace/pagination";
import { ReglagesEnvois } from "@/components/courrier/reglages";
import { Technique } from "@/components/supervision/fiche";
import styles from "@/components/supervision/supervision.module.css";
import { Icone } from "@/components/ui/icone";
import { Vide } from "@/components/ui/vide";
import { nomDossier } from "@/lib/adresses";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { ETATS_ENVOIS, lireReglagesCourrier } from "@/lib/courriers";
import { formatHeure, jourRelatif, pluriel } from "@/lib/format";
import { OPERATIONS, type DossierCite } from "@/lib/journal";
import { ENVOI, lireJournal, lireRecherche, lireSignalements, PAR_PAGE } from "@/lib/supervision";

export const metadata: Metadata = { title: "Journal technique" };

type Ligne = { id: string; date: string; echec: boolean; titre: string; dossierId: string | null; dossier: DossierCite | null; detail: Record<string, unknown> };

export default async function TechniquePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase } = await requirePlatformAdmin();
  const parametres = await searchParams;
  const recherche = lireRecherche(parametres);
  const { q, jour, cabinet, type, echecs } = recherche;
  const page = lirePage(parametres.page);
  const [{ evenements, total, suivant }, reglages] = await Promise.all([lireJournal(supabase, recherche, page), lireReglagesCourrier(supabase)]);
  // Les envois interrompus viennent d'une autre table : on les place à leur date, page par page.
  const signalements =
    !type || type === ENVOI ? await lireSignalements(supabase, recherche, { apres: suivant, avant: page > 1 ? (evenements[0]?.created_at ?? "1970-01-01") : null }) : [];
  const lignes: Ligne[] = [
    ...evenements.map((e) => ({
      id: e.id,
      date: e.created_at,
      echec: ["document_lecture_echouee", "courriel_echec", "courriel_incertain", "annonce_fin_echec", "annonce_fin_incertain"].includes(e.event_type),
      titre: e.titre,
      dossierId: e.dossier_id,
      dossier: e.dossiers,
      detail: { opération: e.event_type, événement: e.id, message: e.message_human, auteur: e.auteur, dossier: e.dossier_id, cabinet: e.cabinet_id, date: e.created_at, ...e.detail },
    })),
    ...signalements.map((s) => ({
      id: s.id,
      date: s.created_at,
      echec: true,
      titre: "Envoi interrompu, signalé par le navigateur",
      dossierId: s.dossier_id,
      dossier: s.dossiers,
      detail: { opération: ENVOI, signalement: s.id, fichier: s.filename, taille: s.size_bytes === null ? null : `${s.size_bytes} octets`, erreur: s.erreur, dossier: s.dossier_id, cabinet: s.cabinet_id, date: s.created_at },
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const filtres = { q, jour, cabinet, type };

  return (
    <div className={`${styles.page} ${styles.seule}`}>
      <section className={styles.liste}>
        <h1>Journal technique</h1>
        <div className={styles.filtres}>
          <Filtres
            valeur={q}
            placeholder="Dossier, opération ou identifiant"
            date={jour}
            gardes={{ echecs: echecs ? "1" : undefined, cabinet }}
            choix={[
              {
                nom: "type",
                label: "Type",
                valeur: type,
                options: [...Object.entries(OPERATIONS).map(([valeur, { titre }]) => ({ valeur, label: titre })), { valeur: ENVOI, label: "Envoi interrompu" }],
              },
            ]}
          />
          <Link href={adresse("/console/technique", { ...filtres, echecs: echecs ? undefined : "1" })} className={liste.puce} aria-current={echecs ? "true" : undefined}>
            <Icone nom="warning-circle" />
            {echecs ? "Échecs seulement" : "Échecs"}
          </Link>
        </div>
        <p className={styles.compte}>{pluriel(total + (total <= PAR_PAGE ? signalements.length : 0), "opération", "opérations")}. E-mails automatiques : <a href="#envois" className="lien">{ETATS_ENVOIS[reglages.mode].titre.toLowerCase()}</a></p>
        {lignes.length === 0 ? (
          <Vide icone="terminal-window" titre="Aucune opération trouvée">
            <p>Essayez un autre nom, un autre jour, ou l&apos;identifiant complet.</p>
          </Vide>
        ) : (
          <div className={styles.table}>
            {lignes.map((ligne) => (
              <details key={ligne.id} className={`${styles.rangee} ${ligne.echec ? styles.echec : ""}`}>
                <summary>
                  <time dateTime={ligne.date}>
                    {jourRelatif(ligne.date)}
                    <br />
                    {formatHeure(ligne.date, true)}
                  </time>
                  <i />
                  <span>
                    <b>{ligne.titre}</b>
                    {ligne.echec ? <span className="masque">, en échec</span> : null}
                  </span>
                  <span className={styles.ou}>{ligne.dossier ? nomDossier(ligne.dossier) : "Hors dossier"}</span>
                  <Icone nom="caret-down" />
                </summary>
                <Technique valeurs={ligne.detail} />
                {ligne.dossierId && ligne.dossier ? (
                  <Link href={`/console/dossiers/${ligne.dossierId}`} className="lien">
                    Ouvrir le dossier {ligne.dossier.ref}
                  </Link>
                ) : null}
              </details>
            ))}
          </div>
        )}
        <Pagination
          page={page}
          total={total}
          parPage={PAR_PAGE}
          lien={(cible) => adresse("/console/technique", { ...filtres, echecs: echecs ? "1" : undefined, page: cible > 1 ? String(cible) : undefined })}
        />
        <ReglagesEnvois reglages={reglages} administration />
      </section>
    </div>
  );
}
