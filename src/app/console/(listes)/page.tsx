import type { Metadata } from "next";
import Link from "@/components/ui/lien";
import { Filtres } from "@/components/espace/filtres";
import { adresse, lirePage, Pagination } from "@/components/espace/pagination";
import { Evenements } from "@/components/supervision/evenements";
import { Fiche } from "@/components/supervision/fiche";
import styles from "@/components/supervision/supervision.module.css";
import { Vide } from "@/components/ui/vide";
import { nomDossier } from "@/lib/adresses";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { formatDateTime, pluriel } from "@/lib/format";
import { AUTEURS, OPERATIONS } from "@/lib/journal";
import { incidentsActuels, lireJournal, lireRecherche, lireUnEvenement, PAR_PAGE } from "@/lib/supervision";

export const metadata: Metadata = { title: "Journal d'audit" };

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase } = await requirePlatformAdmin();
  const parametres = await searchParams;
  const recherche = lireRecherche(parametres);
  const { q, jour, auteur, cabinet, type } = recherche;
  const page = lirePage(parametres.page);
  const [{ evenements, total }, cabinets, incidents] = await Promise.all([
    lireJournal(supabase, recherche, page),
    supabase.from("cabinets").select("id, name").order("name").limit(1000),
    incidentsActuels(),
  ]);
  const filtres = { q, jour, auteur, cabinet, type, page: page > 1 ? String(page) : undefined };
  const demande = parametres.e ? (evenements.find(({ id }) => id === parametres.e) ?? (await lireUnEvenement(supabase, parametres.e))) : null;
  const choisi = demande ?? evenements[0] ?? null;
  const documentId = typeof choisi?.detail?.document_id === "string" ? choisi.detail.document_id : null;
  const incident = choisi?.event_type === "document_lecture_echouee" ? incidents.find((i) => i.documentId === documentId && !i.resolu) : undefined;

  return (
    <div className={`${styles.page} ${choisi ? "" : styles.seule} ${demande ? styles.ouverte : ""}`}>
      <section className={styles.liste}>
        <h1>Journal d&apos;audit</h1>
        <div className={styles.filtres}>
          <Filtres
            valeur={q}
            placeholder="Dossier, opération ou identifiant"
            date={jour}
            choix={[
              { nom: "auteur", label: "Auteur", valeur: auteur, options: Object.entries(AUTEURS).map(([valeur, label]) => ({ valeur, label })) },
              { nom: "type", label: "Opération", valeur: type, options: Object.entries(OPERATIONS).map(([valeur, { titre }]) => ({ valeur, label: titre })) },
              { nom: "cabinet", label: "Cabinet", valeur: cabinet, options: (cabinets.data ?? []).map(({ id, name }) => ({ valeur: id, label: name })) },
            ]}
          />
        </div>
        <p className={styles.compte}>{pluriel(total, "événement", "événements")}</p>
        {evenements.length === 0 ? (
          <Vide icone="book-open-text" titre="Aucun événement trouvé">
            <p>Essayez un autre nom, un autre jour, ou l&apos;identifiant complet.</p>
          </Vide>
        ) : (
          <Evenements evenements={evenements} choisi={choisi?.id ?? null} lien={(id) => adresse("/console", { ...filtres, e: id })} />
        )}
        <Pagination page={page} total={total} parPage={PAR_PAGE} lien={(cible) => adresse("/console", { ...filtres, page: cible > 1 ? String(cible) : undefined })} />
      </section>
      {choisi ? (
        <Fiche
          quand={formatDateTime(choisi.created_at)}
          titre={choisi.titre}
          agir={incident ? "Une personne de l'équipe doit agir" : null}
          retour={adresse("/console", filtres)}
          lignes={[
            [
              "Dossier",
              choisi.dossiers && choisi.dossier_id ? (
                <Link href={`/console/dossiers/${choisi.dossier_id}`} className="lien">
                  {nomDossier(choisi.dossiers)}, {choisi.dossiers.ref}
                </Link>
              ) : (
                "Aucun dossier concerné"
              ),
            ],
            ["Par", choisi.auteur],
            ["Pourquoi", choisi.pourquoi],
            ["Ce qui a été fait", `${choisi.message_human}${choisi.precision ? ` ${choisi.precision}.` : ""}`],
            ["Conséquence", choisi.suite],
          ]}
          technique={{ événement: choisi.id, opération: choisi.event_type, catégorie: choisi.category, dossier: choisi.dossier_id, cabinet: choisi.cabinet_id, date: choisi.created_at, ...choisi.detail }}
        />
      ) : null}
    </div>
  );
}
