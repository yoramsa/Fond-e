import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { DocumentRange } from "@/components/cabinet/document";
import { ListeDocuments } from "@/components/cabinet/documents";
import { LecturesOubliees } from "@/components/dossier/lectures-oubliees";
import { SuiviLecture } from "@/components/dossier/suivi-lecture";
import { Icone } from "@/components/ui/icone";
import { DepotMembre } from "@/components/upload/upload-widget";
import { dossierCabinet } from "@/lib/dossiers";
import { classerDocuments } from "@/lib/engine/classement";
import { documentsEnLecture } from "@/lib/engine/evaluation";
import { pluriel } from "@/lib/format";
import { nomLisible, rubriqueDe, RUBRIQUES, type Rubrique } from "@/lib/rangement";
import { Espace, lireId } from "../espace";
import styles from "../page.module.css";

export const metadata: Metadata = { title: "Documents de la formalité" };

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
        etat: classe.etat,
        fichier: document.nom,
        contenu: classe.libelle,
        origine: fichier.origine,
        le: fichier.created_at,
        octets: fichier.size_bytes,
      },
    ]);
  }
  const anciens = rubriques.get("anciens") ?? [];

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
            <ListeDocuments documents={documents} />
          </section>
        ) : null;
      })}
      {anciens.length > 0 ? (
        <details className={styles.replie}>
          <summary>{pluriel(anciens.length, "document remplacé ou écarté", "documents remplacés ou écartés")}</summary>
          <ListeDocuments documents={anciens} />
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
