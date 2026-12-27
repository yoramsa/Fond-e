import type { Route } from "next";
import Link from "@/components/ui/lien";
import { Icone } from "@/components/ui/icone";
import type { NomIcone } from "@/components/ui/noms";
import { Vide } from "@/components/ui/vide";
import { questionsDuDocument } from "@/lib/points";
import type { DossierCharge } from "@/lib/dossiers";
import { demandeDuDocument } from "@/lib/engine/demandes";
import { formatFileSize } from "@/lib/engine/documents";
import type { DocumentEvalue } from "@/lib/engine/evaluation";
import { formatDate, pluriel } from "@/lib/format";
import styles from "./fiche.module.css";
import { Relire } from "./relire";

const PAR = { cabinet: "le cabinet", equipe: "l'équipe", client: "le client" } as const;

function etat(document: DocumentEvalue): { icone: NomIcone; texte: string; style?: string } {
  if (document.ecarte) return { icone: "prohibit", texte: "Écarté, il ne compte plus" };
  if (document.lecture === "en_cours") return { icone: "waveform", texte: "Lecture en cours", style: styles.lecture };
  if (document.pieces.length === 0) {
    if (document.lecture === "a_lire") return { icone: "clock", texte: "Pas encore lu", style: styles.alerte };
    if (document.lecture === "echouee") return { icone: "file-x", texte: document.erreur ?? "Lecture impossible", style: styles.mauvais };
    return { icone: "question", texte: "Document non reconnu", style: styles.alerte };
  }
  const points = questionsDuDocument(document).length;
  if (points > 0) return { icone: "warning-circle", texte: pluriel(points, "point à vérifier", "points à vérifier"), style: styles.alerte };
  // Une personne a dit ce que c'est, mais Légalgo n'y a rien lu : aucun contrôle n'a porté sur le contenu.
  return document.analyse === null
    ? { icone: "eye-slash", texte: "Non lu, type indiqué par l'équipe" }
    : { icone: "check-circle-fill", texte: "En ordre", style: styles.bon };
}

/** `edition` absent : lecture seule, pour la supervision, qui n'ouvre jamais les fichiers. */
export function Documents({ dossier, documents, edition = false }: { dossier: DossierCharge; documents: readonly DocumentEvalue[]; edition?: boolean }) {
  if (documents.length === 0) {
    return (
      <Vide icone="files" titre="Aucun document pour l'instant">
        <p>Dès qu&apos;un document arrive, Légalgo le lit et le classe ici.</p>
      </Vide>
    );
  }
  const base = `/${edition ? "equipe" : "console"}/dossiers/${dossier.id}/documents`;
  return (
    <ul className={styles.carte}>
      {documents.map((document) => {
        const fichier = dossier.documents.find(({ id }) => id === document.id)!;
        const demande = demandeDuDocument(dossier, document.id);
        const homonyme = documents.some(({ id, nom }) => id !== document.id && nom === document.nom);
        const { icone, texte, style = "" } = etat(document);
        return (
          <li key={document.id} className={styles.docRow}>
            <span className={styles.icone}>
              <Icone nom={document.pieces[0]?.type === "piece_identite" ? "identification-card" : "files"} />
            </span>
            <Link href={`${base}/${document.id}` as Route}>
              <b>{document.pieces.map(({ label }) => label).join(", ") || document.nom}</b>
              <small>
                {document.pieces.length > 0 ? `${document.nom}, ` : ""}
                déposé par {PAR[fichier.origine]} le {formatDate(fichier.created_at)}
                {fichier.size_bytes ? `, ${formatFileSize(fichier.size_bytes)}` : ""}
                {homonyme ? ". Un autre fichier porte le même nom" : ""}
              </small>
              {demande ? <small>En réponse à : {demande.libelle}</small> : null}
            </Link>
            <p className={`${styles.etat} ${style}`}>
              <Icone nom={icone} />
              {texte}
            </p>
            {edition && document.relancable && document.pieces.length === 0 && document.lecture !== "en_cours" ? (
              <Relire documentId={document.id} label={document.lecture === "a_lire" ? "Lire ce document" : "Relancer la lecture"} />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
