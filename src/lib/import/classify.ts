import type { RealFileType } from "./detectType";

export type PieceKind =
  | "identite"
  | "justificatif_domicile"
  | "contrat_domiciliation"
  | "fiche_client"
  | "instructions_client"
  | "document_bancaire"
  | "tableau_capital"
  | "statuts"
  | "attestation_depot_capital"
  | "a_classer";

export type ClassificationInput = {
  /** Nom de fichier tel que déposé — signal faible, jamais déterminant seul. */
  filename: string;
  /** Texte extrait du document (OCR ou extraction native). Signal principal. */
  extractedText?: string | null;
  realType: RealFileType;
};

export type ClassificationResult = {
  kind: PieceKind;
  /** 0 à 1. */
  confidence: number;
  /** Mots-clés / signaux ayant mené à cette classification, pour traçabilité. */
  reasons: string[];
};

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

type Keyword = string | RegExp;
type KeywordGroup = { kind: PieceKind; keywords: Keyword[]; weight: number };

const matches = (text: string, k: Keyword) => (typeof k === "string" ? text.includes(normalize(k)) : k.test(text));
const label = (k: Keyword) => (typeof k === "string" ? k : k.source);

// Mots-clés recherchés dans le texte extrait du document. C'est le signal
// principal de classification : le nom de fichier n'intervient qu'en appoint
// (cf. classifyPiece ci-dessous), conformément à l'exigence de classification
// indépendante du nom de fichier (section 8 du cahier des charges).
const CONTENT_KEYWORD_GROUPS: KeywordGroup[] = [
  {
    kind: "identite",
    weight: 1,
    keywords: [
      "carte nationale d'identite",
      "carte nationale d identite",
      "republique francaise",
      "passeport",
      "permis de conduire",
      "ne(e) le",
      /\bnee le\b/,
      /\bne le\b/,
      "n° cni",
      "n cni",
    ],
  },
  {
    kind: "justificatif_domicile",
    weight: 1,
    keywords: [
      "justificatif de domicile",
      "facture d'electricite",
      "facture d electricite",
      "quittance de loyer",
      "attestation d'hebergement",
      "attestation d hebergement",
      /\bedf\b/,
      "engie",
    ],
  },
  {
    kind: "contrat_domiciliation",
    weight: 1,
    keywords: [
      "contrat de domiciliation",
      "convention de domiciliation",
      "domiciliataire",
      "societe de domiciliation",
    ],
  },
  {
    kind: "fiche_client",
    weight: 1,
    keywords: ["fiche client", "fiche de renseignements", "questionnaire de creation"],
  },
  {
    kind: "instructions_client",
    weight: 0.8,
    keywords: ["instructions", "merci de bien vouloir", "je vous demande de", "consignes"],
  },
  {
    kind: "document_bancaire",
    weight: 1,
    keywords: ["relevé d'identite bancaire", "releve d identite bancaire", "rib", "iban", "bic", "banque"],
  },
  {
    kind: "statuts",
    weight: 1,
    keywords: [
      /^\s*statuts\b/m,
      "societe par actions simplifiee",
      "article 1er",
      "objet social",
      "entre les soussignes",
    ],
  },
  {
    kind: "attestation_depot_capital",
    weight: 1,
    keywords: [
      "attestation de depot",
      "depot de fonds",
      "depot des fonds",
      "attestation de depot de fonds",
      "attestation de depot des fonds",
      "certificat du depositaire",
      "depot des fonds correspondant au capital",
    ],
  },
];

/**
 * Classe une pièce importée dans une catégorie métier, en se fondant
 * d'abord sur son contenu extrait, en appoint sur son type réel détecté par
 * signature binaire, et seulement en dernier recours sur son nom de fichier.
 * Déterministe : aucune invention, aucun appel à un modèle d'IA.
 */
export function classifyPiece(input: ClassificationInput): ClassificationResult {
  const reasons: string[] = [];

  if (input.realType === "xlsx") {
    return { kind: "tableau_capital", confidence: 0.7, reasons: ["type réel : tableur (xlsx)"] };
  }

  const text = input.extractedText ? normalize(input.extractedText) : "";
  if (text) {
    let best: { kind: PieceKind; score: number; matched: Keyword[] } | null = null;
    for (const group of CONTENT_KEYWORD_GROUPS) {
      const matched = group.keywords.filter((k) => matches(text, k));
      if (matched.length === 0) continue;
      const score = matched.length * group.weight;
      if (!best || score > best.score) {
        best = { kind: group.kind, score, matched };
      }
    }
    if (best) {
      return {
        kind: best.kind,
        confidence: Math.min(0.95, 0.5 + 0.15 * best.matched.length),
        reasons: best.matched.map((m) => `mot-clé détecté : « ${label(m)} »`),
      };
    }
  }

  // Aucun contenu exploitable (image non océrisée, extraction absente...) :
  // le nom de fichier n'est qu'un indice faible, jamais une preuve.
  const name = normalize(input.filename);
  const filenameHints: Array<{ kind: PieceKind; patterns: string[] }> = [
    { kind: "identite", patterns: ["cni", "identite", "passeport"] },
    { kind: "justificatif_domicile", patterns: ["domicile", "facture"] },
    { kind: "contrat_domiciliation", patterns: ["domiciliation"] },
    { kind: "fiche_client", patterns: ["fiche_client", "fiche-client"] },
    { kind: "instructions_client", patterns: ["instruction"] },
    { kind: "document_bancaire", patterns: ["rib", "banque", "bancaire"] },
    { kind: "statuts", patterns: ["statut"] },
    { kind: "attestation_depot_capital", patterns: ["attestation_depot", "depot_capital", "depot_fonds"] },
  ];
  for (const hint of filenameHints) {
    if (hint.patterns.some((p) => name.includes(p))) {
      reasons.push(`indice faible issu du nom de fichier (contenu non exploitable)`);
      return { kind: hint.kind, confidence: 0.25, reasons };
    }
  }

  return { kind: "a_classer", confidence: 0, reasons: ["aucun signal de contenu ou de nom exploitable"] };
}
