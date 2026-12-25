import type { Analyse } from "@/lib/engine/analyse";
import {
  cibleChamp,
  type ComparaisonEvaluee,
  type DocumentEvalue,
  type PieceEvaluee,
} from "@/lib/engine/evaluation";
import { pieceDefinition } from "@/lib/engine/pieces";
import { Comparaisons, Controles, type Edition } from "./controles";
import styles from "./document-detail.module.css";
import { CorrigerValeur } from "./reponses";

const METHODE = {
  texte_natif: "texte du fichier",
  ocr: "reconnaissance de caractères",
  ia: "IA extérieure",
} as const;

/** `fichier` : adresse d'ouverture du document ; null en supervision, qui ne lit pas les pièces. */
type Contexte = { documentId: string; edition: Edition; fichier: string | null };

function Provenance({
  page,
  methode,
  confiance,
  extrait,
  fichier,
}: {
  page: number;
  methode: keyof typeof METHODE;
  confiance: number | null;
  extrait: string;
  fichier: string | null;
}) {
  return (
    <span className={styles.provenance}>
      {fichier ? (
        <a href={`${fichier}#page=${page}`} target="_blank" rel="noreferrer">
          Page {page}
        </a>
      ) : (
        `Page ${page}`
      )}
      {` · ${METHODE[methode]}`}
      {confiance === null ? "" : ` (${confiance} %)`}
      <q className={styles.extrait}>{extrait}</q>
    </span>
  );
}

function Informations({ piece, contexte }: { piece: PieceEvaluee; contexte: Contexte }) {
  const { documentId, edition, fichier } = contexte;
  if (piece.champs.length === 0) return null;
  return (
    <>
      <h3 className={styles.sousTitre}>Informations extraites</h3>
      <dl className={styles.infos}>
        {piece.champs.map(({ cle, label, valeur, lu, corrige, doute, indispensable }) => (
          <div key={cle} className={styles.info}>
            <dt>{label}</dt>
            <dd>
              <span className={valeur === null || doute ? styles.valeurDouteuse : styles.valeur}>
                {valeur ?? "Non trouvé"}
              </span>
              {doute && lu && lu.autres.length > 0 ? (
                <span className={styles.doute}>Lu aussi : {lu.autres.join(", ")}</span>
              ) : doute ? (
                <span className={styles.doute}>Lecture peu sûre</span>
              ) : null}
              {corrige ? (
                <span className={styles.provenance}>
                  Validé par une personne{lu && lu.valeur !== valeur ? ` · lu « ${lu.valeur} »` : ""}
                </span>
              ) : null}
              {lu ? <Provenance {...lu} fichier={fichier} /> : null}
              {lu?.certifiee ? (
                <span className={styles.provenance}>Confirmé par la bande de lecture optique du document</span>
              ) : null}
              {edition ? (
                <CorrigerValeur
                  cible={{ ...edition, documentId, cible: cibleChamp(piece.cle, cle) }}
                  label={label}
                  valeurLue={corrige ? valeur : (lu?.valeur ?? null)}
                  corrige={corrige}
                  doute={doute !== null}
                />
              ) : (
                <span className={styles.technique}>
                  {lu ? `${lu.regle.id} v${lu.regle.version}` : indispensable ? "Indispensable" : ""}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function Piece({ piece, contexte }: { piece: PieceEvaluee; contexte: Contexte }) {
  const { lue } = piece;
  return (
    <section className={styles.card}>
      <h2 className={styles.pieceTitre}>{piece.label}</h2>
      {lue ? (
        <p className={styles.pages}>
          {lue.pages[0] === lue.pages[1] ? `Page ${lue.pages[0]}` : `Pages ${lue.pages[0]} à ${lue.pages[1]}`}
        </p>
      ) : null}
      <h3 className={styles.sousTitre}>Contrôles réalisés</h3>
      <Controles controles={piece.controles} documentId={contexte.documentId} edition={contexte.edition} />
      <Informations piece={piece} contexte={contexte} />

      {lue && lue.indices.length > 0 ? (
        <details className={styles.indices}>
          <summary>Pourquoi ce type de document ?</summary>
          <ul>
            {lue.indices.map((indice, index) => (
              <li key={index}>
                {indice.libelle}
                {contexte.edition ? null : (
                  <span className={styles.technique}>
                    {indice.poids > 0 ? "+" : ""}
                    {indice.poids} points ·{" "}
                  </span>
                )}
                <Provenance {...indice} fichier={contexte.fichier} />
              </li>
            ))}
          </ul>
          {contexte.edition ? null : (
            <p className={styles.technique}>
              Score {lue.score} · {lue.regle.id} v{lue.regle.version}
            </p>
          )}
        </details>
      ) : null}
    </section>
  );
}

export function Lecture({ analyse, technique }: { analyse: Analyse; technique: boolean }) {
  const { pages, avertissements } = analyse.source;
  return (
    <section className={styles.card}>
      <h2 className={styles.cardTitle}>Lecture</h2>
      <p>
        {analyse.origine === "ia"
          ? "Lu par une IA extérieure, à la demande d'une personne."
          : "Lu sur notre serveur. Rien n'a été envoyé à une IA."}
      </p>
      <details className={styles.indices} open={technique}>
        <summary>Détail par page</summary>
        <ul className={styles.lecture}>
          {pages.map(({ numero, methode, confiance }) => (
            <li key={numero}>
              Page {numero} : {METHODE[methode]}
              {confiance === null ? "" : `, ${confiance} % de confiance`}
            </li>
          ))}
        </ul>
      </details>
      {avertissements.map((avertissement) => (
        <p key={avertissement} className={styles.doute}>
          {avertissement}
        </p>
      ))}
      {technique ? (
        <p className={styles.technique}>
          Moteur {analyse.moteur}
          {analyse.pistes.length > 0
            ? ` · pistes écartées : ${analyse.pistes
                .map(({ type, score }) => `${pieceDefinition(type).label} (${score})`)
                .join(", ")}`
            : ""}
        </p>
      ) : null}
    </section>
  );
}

export function DocumentDetail({
  document,
  comparaisons,
  edition,
  fichier,
}: {
  document: DocumentEvalue;
  comparaisons: readonly ComparaisonEvaluee[];
  edition: Edition;
  fichier: string | null;
}) {
  const liees = comparaisons.filter(({ elements }) =>
    elements.some(({ documentId }) => documentId === document.id)
  );
  return (
    <>
      {document.pieces.map((piece) => (
        <Piece key={piece.cle} piece={piece} contexte={{ documentId: document.id, edition, fichier }} />
      ))}
      <Comparaisons comparaisons={liees} edition={edition} titre="Comparé aux autres documents" />
    </>
  );
}
