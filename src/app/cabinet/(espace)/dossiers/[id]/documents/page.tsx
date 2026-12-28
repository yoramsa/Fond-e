import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LecturesOubliees } from "@/components/dossier/lectures-oubliees";
import { SuiviLecture } from "@/components/dossier/suivi-lecture";
import { Icone } from "@/components/ui/icone";
import { DepotMembre } from "@/components/upload/upload-widget";
import { dossierCabinet } from "@/lib/dossiers";
import { classerDocuments, ETATS_DOCUMENT } from "@/lib/engine/classement";
import { documentsEnLecture } from "@/lib/engine/evaluation";
import { formatDate, pluriel } from "@/lib/format";
import { nomLisible, rubriqueDe, RUBRIQUES, type Rubrique } from "@/lib/rangement";
import { Espace, lireId } from "../espace";
import styles from "../page.module.css";
import { LigneDocument, type DocumentRange } from "./ligne";

export const metadata: Metadata = { title: "Documents de la formalité" };

const PAR = { cabinet: "Votre cabinet", equipe: "Légalgo", client: "Votre client" } as const;

/** Les documents par rubriques. Une rubrique vide ne s'affiche pas ; ce qui a été remplacé reste consultable, à part. */
export default async function DocumentsPage({ params }: { params: Promise<{ id: string }> }) {
  const id = await lireId(params);
  const [charge, { cabinetId }] = await dossierCabinet(id);
  if (!charge) notFound();
  const { dossier, evaluation } = charge;
  const classes = classerDocuments(dossier.formality_type, evaluation);
  const fichiers = new Map(dossier.documents.map((fichier) => [fichier.id, fichier]));

  const rubriques = new Map<Rubrique | "anciens", DocumentRange[]>();
  for (const document of evaluation.documents) {
    const classe = classes[document.id]!;
    const fichier = fichiers.get(document.id)!;
    const rubrique = rubriqueDe(document, dossier.formality_type, evaluation);
    const place = classe.etat === "remplace" || classe.etat === "ecarte" ? "anciens" : rubrique;
    rubriques.set(place, [
      ...(rubriques.get(place) ?? []),
      {
        id: document.id,
        nom: nomLisible(classe, rubrique, document.nom),
        icone: RUBRIQUES[rubrique].icone,
        etat: ETATS_DOCUMENT[classe.etat],
        alerte: classe.etat === "a_remplacer",
        fichier: document.nom,
        contenu: classe.libelle,
        par: PAR[fichier.origine],
        le: formatDate(fichier.created_at),
        octets: fichier.size_bytes,
      },
    ]);
  }
  const anciens = rubriques.get("anciens") ?? [];
  // Deux documents valables du même nom, sous les yeux ensemble, se distinguent.
  const distinguer = (documents: DocumentRange[]) =>
    documents.map((document) => {
      const memes = documents.filter(({ nom }) => nom === document.nom);
      return memes.length > 1 ? { ...document, etat: `${document.etat}, ${memes.indexOf(document) + 1} sur ${memes.length}` } : document;
    });

  return (
    <Espace dossier={dossier} cle="documents">
      <SuiviLecture documentIds={documentsEnLecture(evaluation)} />
      <LecturesOubliees documentIds={evaluation.documents.filter(({ jamaisLu }) => jamaisLu).map((d) => d.id)} />
      {evaluation.documents.length === 0 ? <p className="doux">Aucun document pour l&apos;instant.</p> : null}
      {(Object.keys(RUBRIQUES) as Rubrique[]).map((rubrique) => {
        const documents = rubriques.get(rubrique);
        return documents ? (
          <section key={rubrique}>
            <h2>{RUBRIQUES[rubrique].label}</h2>
            <ul className={styles.lignes}>
              {distinguer(documents).map((document) => (
                <LigneDocument key={document.id} document={document} />
              ))}
            </ul>
          </section>
        ) : null;
      })}
      {anciens.length > 0 ? (
        <details className={styles.replie}>
          <summary>{pluriel(anciens.length, "document remplacé ou écarté", "documents remplacés ou écartés")}</summary>
          <ul className={styles.lignes}>
            {anciens.map((document) => (
              <LigneDocument key={document.id} document={document} />
            ))}
          </ul>
        </details>
      ) : null}
      <details className={styles.ajouter}>
        <summary className="lien">
          <Icone nom="plus" />
          Ajouter un document
        </summary>
        <DepotMembre cabinetId={cabinetId} dossierId={id} />
      </details>
    </Espace>
  );
}
