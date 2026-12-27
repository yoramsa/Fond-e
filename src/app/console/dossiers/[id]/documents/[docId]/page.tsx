import type { Metadata } from "next";
import Link from "@/components/ui/lien";
import { notFound } from "next/navigation";
import fiche from "@/components/dossier/fiche.module.css";
import { Icone } from "@/components/ui/icone";
import { nomDossier } from "@/lib/adresses";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { chargerDossier } from "@/lib/dossiers";
import type { ComparaisonEvaluee, ControleEvalue } from "@/lib/engine/evaluation";
import { pieceDefinition } from "@/lib/engine/pieces";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Document supervisé" };

const METHODE = { texte_natif: "texte du fichier", ocr: "reconnaissance de caractères", ia: "IA extérieure" } as const;
const STATUT = {
  conforme: { icone: "check-circle-fill", style: fiche.bon, label: "Conforme" },
  a_verifier: { icone: "warning-circle", style: fiche.alerte, label: "À vérifier" },
  ecart: { icone: "git-diff", style: fiche.mauvais, label: "Écart" },
} as const;

type Source = { page: number; methode: keyof typeof METHODE; confiance: number | null; extrait: string };
function Provenance({ page, methode, confiance, extrait }: Source) {
  return (
    <small className={styles.provenance}>
      Page {page}, {METHODE[methode]}
      {confiance === null ? "" : ` (${confiance} %)`} <q>{extrait}</q>
    </small>
  );
}

function Controles({ controles }: { controles: readonly (ControleEvalue | ComparaisonEvaluee)[] }) {
  return (
    <ul className={fiche.carte}>
      {controles.map((controle) => {
        const { icone, style, label } = STATUT[controle.leve ? "conforme" : controle.statut];
        return (
          <li key={controle.cible} className={fiche.ligne}>
            <div>
              <b>{controle.titre}</b>
              <p>{controle.explication}</p>
              {"elements" in controle ? (
                <dl className={fiche.valeurs}>
                  {controle.elements.map(({ origine, valeur }, i) => (
                    <div key={i}>
                      <dt>{origine}</dt>
                      <dd>{valeur}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              <code className={styles.regle}>
                {controle.regle.id} v{controle.regle.version}
                {controle.leve ? ", vérifié par une personne" : ""}
              </code>
            </div>
            <span className={`${fiche.etat} ${style}`}>
              <Icone nom={icone} />
              {label}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** La supervision voit ce que le moteur a fait et pourquoi, pas le fichier du client. */
export default async function ConsoleDocumentPage({ params }: { params: Promise<{ id: string; docId: string }> }) {
  const { id, docId } = await params;
  const { supabase } = await requirePlatformAdmin();
  const charge = await chargerDossier(supabase, id);
  const document = charge?.evaluation.documents.find((item) => item.id === docId);
  if (!charge || !document) notFound();
  const { analyse } = document;
  const liees = charge.evaluation.comparaisons.filter(({ elements }) => elements.some(({ documentId }) => documentId === docId));

  return (
    <div className={fiche.page}>
      <div>
        <Link href={`/console/dossiers/${id}`} className="lien">
          <Icone nom="arrow-left" />
          {nomDossier(charge.dossier)}
        </Link>
        <h1 className={styles.titre}>{document.nom}</h1>
        <p className={document.erreur ? "erreur" : "doux"}>
          {document.erreur ??
            (document.lecture === "en_cours" ? "Lecture en cours" : document.lecture === "a_lire" ? "Pas encore lu" : analyse?.origine === "ia" ? "Lu par une IA extérieure, à la demande d'une personne." : "Lu sur notre serveur. Rien n'a été envoyé à une IA.")}
        </p>
        <p className={styles.regle}>
          document <code>{document.id}</code>
        </p>
      </div>

      {document.pieces.map((piece) => (
        <section key={piece.cle} className={fiche.section}>
          <h2>
            {piece.label}
            {piece.lue ? <small>{piece.lue.pages[0] === piece.lue.pages[1] ? `Page ${piece.lue.pages[0]}` : `Pages ${piece.lue.pages[0]} à ${piece.lue.pages[1]}`}</small> : null}
          </h2>
          <h3 className={styles.sous}>Contrôles</h3>
          <Controles controles={piece.controles} />
          {piece.champs.length > 0 ? (
            <>
              <h3 className={styles.sous}>Informations lues</h3>
              <ul className={fiche.carte}>
                {piece.champs.map(({ cle, label, valeur, lu, corrige, doute, indispensable }) => (
                  <li key={cle} className={fiche.ligne}>
                    <div>
                      <small>{label}</small>
                      <b className={valeur === null || doute ? fiche.alerte : undefined}>{valeur ?? "Non trouvé"}</b>
                      {doute ? <small>{lu && lu.autres.length > 0 ? `Lu aussi : ${lu.autres.join(", ")}` : "Lecture peu sûre"}</small> : null}
                      {corrige ? <small>Validé par une personne{lu && lu.valeur !== valeur ? `, lu « ${lu.valeur} »` : ""}</small> : null}
                      {lu ? <Provenance {...lu} /> : null}
                      {lu?.certifiee ? <small>Confirmé par la bande de lecture optique du document</small> : null}
                    </div>
                    <code className={styles.regle}>{lu ? `${lu.regle.id} v${lu.regle.version}` : indispensable ? "Indispensable" : ""}</code>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {piece.lue && piece.lue.indices.length > 0 ? (
            <details className={fiche.groupe}>
              <summary>
                Pourquoi ce type de document ?
                <span>
                  Score {piece.lue.score}, {piece.lue.regle.id} v{piece.lue.regle.version}
                </span>
                <Icone nom="caret-down" />
              </summary>
              <ul>
                {piece.lue.indices.map((indice, i) => (
                  <li key={i} className={fiche.ligne}>
                    <div>
                      <b>{indice.libelle}</b>
                      <Provenance {...indice} />
                    </div>
                    <span className="doux petit">
                      {indice.poids > 0 ? "+" : ""}
                      {indice.poids} points
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </section>
      ))}

      {liees.length > 0 ? (
        <section className={fiche.section}>
          <h2>Comparé aux autres documents</h2>
          <Controles controles={liees} />
        </section>
      ) : null}

      {analyse ? (
        <section className={fiche.section}>
          <h2>Lecture</h2>
          <ul className={fiche.carte}>
            {analyse.source.pages.map(({ numero, methode, confiance }) => (
              <li key={numero} className={fiche.ligne}>
                <span>
                  Page {numero}, {METHODE[methode]}
                </span>
                <span className="doux petit">{confiance === null ? "" : `${confiance} % de confiance`}</span>
              </li>
            ))}
          </ul>
          {analyse.source.avertissements.map((avertissement) => (
            <p key={avertissement} className={fiche.alerte}>
              {avertissement}
            </p>
          ))}
          <p className={styles.regle}>
            Moteur {analyse.moteur}
            {analyse.pistes.length > 0 ? `. Pistes écartées : ${analyse.pistes.map(({ type, score }) => `${pieceDefinition(type).label} (${score})`).join(", ")}` : ""}
          </p>
        </section>
      ) : null}
    </div>
  );
}
