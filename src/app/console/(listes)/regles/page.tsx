import type { Metadata } from "next";
import fiche from "@/components/dossier/fiche.module.css";
import { Icone } from "@/components/ui/icone";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { analyserTexte } from "@/lib/engine/analyse";
import { pieceDefinition } from "@/lib/engine/pieces";
import {
  FAMILLES,
  MOTEUR,
  REGISTRE,
  versionConforme,
  VERSIONS,
  type Famille,
  type RegleDecrite,
} from "@/lib/engine/regles";
import { ECART_MINIMAL, SEUIL_CERTAIN, SEUIL_POSSIBLE } from "@/lib/engine/regles/reconnaissance";
import { formatDate } from "@/lib/format";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Règles" };

const INTRODUCTION: Record<Famille, string> = {
  attente: "Quels documents, à quelle étape, et fournis par qui.",
  demande: "Posées seulement si aucune pièce ne donne la réponse, et toujours après relecture par l'équipe Légalgo.",
  reconnaissance: `Chaque indice trouvé apporte des points. À ${SEUIL_CERTAIN} points le type est certain, à ${SEUIL_POSSIBLE} il est à confirmer. Un écart de moins de ${ECART_MINIMAL} points entre deux types demande aussi une confirmation.`,
  information: "Les formulations cherchées dans le texte pour trouver chaque information.",
  controle: "Ce qui est vérifié dans chaque document pris seul.",
  comparaison: "Ce qui doit concorder d'un document à l'autre.",
};

/** Rejoue la règle maintenant, sur son texte type. */
function rejouer({ exemple }: RegleDecrite): { reussi: boolean; resultat: string } | null {
  if (!exemple) return null;
  const { pieces } = analyserTexte(
    {
      format: "pdf",
      signatureElectronique: false,
      avertissements: [],
      pages: [
        {
          numero: 1,
          methode: "texte_natif",
          lignes: exemple.texte.split("\n").map((texte) => ({ texte, confiance: null })),
        },
      ],
    },
    MOTEUR
  );
  const reussi = pieces.length === 1 && pieces[0]!.type === exemple.piece;
  return {
    reussi,
    resultat: pieces.map(({ type, score }) => `${pieceDefinition(type).label}, ${score} points`).join(", ") || "rien",
  };
}

function Regle({ regle }: { regle: RegleDecrite }) {
  const conforme = versionConforme(regle);
  const essai = rejouer(regle);
  return (
    <details className={styles.regle}>
      <summary>
        <span className={styles.titre}>{regle.titre}</span>
        <span className={styles.id}>
          {regle.id} v{regle.version}
        </span>
        <Icone nom="caret-down" />
      </summary>
      <div className={styles.contenu}>
        <p>{regle.description}</p>
        <dl className={styles.details}>
          <div>
            <dt>Concerne</dt>
            <dd>{regle.portee}</dd>
          </div>
          {regle.details.map(({ libelle, valeur, motif }, index) => (
            <div key={index}>
              <dt>{libelle}</dt>
              <dd>
                {valeur}
                {motif ? <code className={styles.motif}>{motif}</code> : null}
              </dd>
            </div>
          ))}
          <div>
            <dt>Source</dt>
            <dd>
              {regle.source.url ? (
                <a href={regle.source.url} target="_blank" rel="noreferrer">
                  {regle.source.texte}
                </a>
              ) : (
                regle.source.texte
              )}
            </dd>
          </div>
          <div>
            <dt>Validation métier</dt>
            <dd>{regle.validation === "validee" ? "Validée" : "À valider par un professionnel"}</dd>
          </div>
        </dl>
        {regle.exemple && essai ? (
          <div className={styles.essai}>
            <b className={essai.reussi ? undefined : styles.alerte}>
              <Icone nom={essai.reussi ? "check-circle-fill" : "warning-circle"} />
              {essai.reussi ? "Vérifiée à l'instant" : "Échec de la vérification"}
            </b>
            <p>
              Texte type : « {regle.exemple.texte.replaceAll("\n", " / ")} ». Résultat : {essai.resultat}.
            </p>
          </div>
        ) : null}
        <h3>Versions</h3>
        <ul className={styles.historique}>
          {[...(VERSIONS[regle.id] ?? [])].reverse().map(({ version, date, motif, empreinte }) => (
            <li key={version}>
              v{version}, {formatDate(date)}. {motif} <code>{empreinte}</code>
            </li>
          ))}
        </ul>
        {conforme ? null : (
          <p className={styles.alerte}>Contenu différent de la version publiée : règle à versionner.</p>
        )}
      </div>
    </details>
  );
}

export default async function ReglesPage() {
  await requirePlatformAdmin();
  const ecarts = REGISTRE.filter((regle) => !versionConforme(regle)).length;
  const aValider = REGISTRE.filter(({ validation }) => validation === "a_valider").length;

  return (
    <div className={fiche.page}>
      <div>
        <h1>{REGISTRE.length} règles</h1>
        <p className="doux">Tout ce que le moteur vérifie, rejoué à l&apos;ouverture. Version de lecture {MOTEUR}.</p>
        <br />
        <p className={`avis ${ecarts > 0 ? "rouge" : ""}`}>
          <Icone nom={ecarts > 0 ? "warning-circle" : "check-circle-fill"} />
          {ecarts > 0 ? `${ecarts} modifiées sans version` : "Conformes à leur version"}
        </p>
        {aValider > 0 ? (
          <p className={`avis ambre ${styles.provisoire}`}>
            <Icone nom="seal-question" />
            {aValider === REGISTRE.length ? "Toutes sont provisoires" : `${aValider} sont provisoires`}, à valider par un professionnel.
          </p>
        ) : null}
      </div>

      {(Object.keys(FAMILLES) as Famille[]).map((famille) => {
        const regles = REGISTRE.filter((regle) => regle.famille === famille);
        return (
          <section key={famille} className={fiche.section}>
            <h2>
              {FAMILLES[famille]} <small>{regles.length}</small>
            </h2>
            <p className={styles.introduction}>{INTRODUCTION[famille]}</p>
            {regles.map((regle) => (
              <Regle key={regle.id} regle={regle} />
            ))}
          </section>
        );
      })}
    </div>
  );
}
