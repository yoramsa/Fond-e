import { formalite, type PieceAttendue } from "./formalites";
import { LectureSchema, type PieceLue } from "./lecture";
import { CHAMPS, isPieceCode, pieceDefinition, type PieceCode } from "./pieces";

/**
 * Évalue un dossier à partir des seuls faits enregistrés : fichiers déposés,
 * lectures abouties, corrections du cabinet. Rien n'est stocké ni supposé :
 * une pièce non trouvée est annoncée comme telle, jamais comme refusée.
 */

/** Au-delà, une lecture restée « en cours » a été interrompue et peut être relancée. */
export const LECTURE_INTERROMPUE_MS = 6 * 60 * 1000;

export type DocumentBrut = {
  id: string;
  manual_type: string | null;
  analyse: {
    status: "en_cours" | "terminee" | "echouee";
    started_at: string;
    result: unknown;
    error_human: string | null;
    retryable: boolean;
  } | null;
};

export type PieceEvaluee = {
  type: PieceCode;
  label: string;
  points: string[];
  informations: { label: string; valeur: string }[];
};

export type DocumentEvalue = {
  id: string;
  lecture: "a_lire" | "en_cours" | "lue" | "echouee";
  erreur: string | null;
  relancable: boolean;
  corrige: boolean;
  pieces: PieceEvaluee[];
};

export type AttenteEvaluee = {
  code: string;
  label: string;
  cas: string | null;
  statut: "recue" | "a_verifier" | "manquante";
};

export type DossierStateCode =
  | "nouveau"
  | "documents_recus"
  | "lecture_en_cours"
  | "pieces_manquantes"
  | "a_verifier"
  | "pieces_recues";

export type EvaluationDossier = {
  state: { code: DossierStateCode; label: string; description: string };
  attendues: AttenteEvaluee[];
  selonCas: AttenteEvaluee[];
  documents: DocumentEvalue[];
  nonIdentifies: number;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function dateParis(date: Date): string {
  return date.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
}

function validDate(value: string | null): string | null {
  return value && ISO_DATE.test(value) && !Number.isNaN(Date.parse(value)) ? value : null;
}

function frenchDate(iso: string): string {
  return iso.split("-").reverse().join("/");
}

function monthsBefore(today: string, months: number): string {
  const [year, month, day] = today.split("-").map(Number) as [number, number, number];
  const lastDay = new Date(Date.UTC(year, month - months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 - months, Math.min(day, lastDay)))
    .toISOString()
    .slice(0, 10);
}

function pointsAVerifier(piece: PieceLue, today: string): string[] {
  const definition = pieceDefinition(piece.type);
  const issued = validDate(piece.date_document);
  const expires = validDate(piece.date_expiration);
  const points: string[] = [];

  if (!piece.lisible) points.push("Document difficile à lire");
  if (piece.certitude === "faible") points.push("Type de pièce à confirmer");
  if (definition.signature && piece.signature === "absente") points.push("Signature non trouvée");
  if (definition.signature && piece.signature === "indeterminee") {
    points.push("Signature à vérifier");
  }
  if (expires && expires < today) points.push(`Expirée depuis le ${frenchDate(expires)}`);
  if (definition.ancienneteMax) {
    if (!issued) {
      points.push(`Date non trouvée (moins de ${definition.ancienneteMax} mois exigés)`);
    } else if (issued < monthsBefore(today, definition.ancienneteMax)) {
      points.push(`Date du ${frenchDate(issued)}, plus de ${definition.ancienneteMax} mois`);
    }
  }
  return points;
}

function evaluerPiece(piece: PieceLue, today: string): PieceEvaluee {
  const { champs, label } = pieceDefinition(piece.type);
  const informations: PieceEvaluee["informations"] = champs.flatMap((cle) => {
    const valeurs = piece.informations
      .filter((info) => info.cle === cle && info.valeur.trim())
      .map((info) => info.valeur.trim());
    return valeurs.length > 0 ? [{ label: CHAMPS[cle], valeur: valeurs.join(", ") }] : [];
  });
  const issued = validDate(piece.date_document);
  const expires = validDate(piece.date_expiration);
  if (issued) informations.push({ label: "Date du document", valeur: frenchDate(issued) });
  if (expires) informations.push({ label: "Valable jusqu'au", valeur: frenchDate(expires) });
  return { type: piece.type, label, points: pointsAVerifier(piece, today), informations };
}

function plural(count: number, one: string, many: string): string {
  return count > 1 ? `${count} ${many}` : `${count} ${one}`;
}

export function evaluerDossier(
  formalityType: string,
  documents: readonly DocumentBrut[],
  now: Date = new Date()
): EvaluationDossier {
  const today = dateParis(now);
  const lues: PieceLue[] = [];

  const evalues = documents.map((document): DocumentEvalue => {
    const { analyse } = document;
    const parsed =
      analyse?.status === "terminee" ? LectureSchema.safeParse(analyse.result) : undefined;
    const manual = isPieceCode(document.manual_type) ? document.manual_type : null;
    let pieces = parsed?.success ? parsed.data.pieces : [];

    let evaluees: PieceEvaluee[];
    if (manual) {
      // La correction du cabinet l'emporte ; on garde ce qui a été lu pour ce type.
      pieces = pieces
        .filter((piece) => piece.type === manual)
        .map((piece) => ({ ...piece, certitude: "elevee" as const }));
      evaluees =
        pieces.length > 0
          ? pieces.map((piece) => evaluerPiece(piece, today))
          : [{ type: manual, label: pieceDefinition(manual).label, points: [], informations: [] }];
    } else {
      evaluees = pieces.map((piece) => evaluerPiece(piece, today));
    }
    lues.push(...pieces);

    const interrupted =
      analyse?.status === "en_cours" &&
      now.getTime() - Date.parse(analyse.started_at) > LECTURE_INTERROMPUE_MS;
    const unreadable = parsed !== undefined && !parsed.success;

    return {
      id: document.id,
      lecture: !analyse
        ? "a_lire"
        : analyse.status === "terminee" && !unreadable
          ? "lue"
          : analyse.status === "en_cours" && !interrupted
            ? "en_cours"
            : "echouee",
      erreur: interrupted
        ? "La lecture a été interrompue."
        : (analyse?.error_human ?? (unreadable ? "Le résultat de la lecture est inexploitable." : null)),
      relancable: !analyse || interrupted || (analyse.status === "echouee" && analyse.retryable),
      corrige: manual !== null,
      pieces: evaluees,
    };
  });

  const toutes = evalues.flatMap((document) => document.pieces);
  const evaluerAttente = (attente: PieceAttendue): AttenteEvaluee => {
    const candidates = toutes.filter((piece) => attente.accepte.includes(piece.type));
    return {
      code: attente.code,
      label: attente.label,
      cas: attente.cas ?? null,
      statut:
        candidates.length === 0
          ? "manquante"
          : candidates.some((piece) => piece.points.length === 0)
            ? "recue"
            : "a_verifier",
    };
  };
  const ferme = ({ cas, exigeeSi }: PieceAttendue) =>
    !cas ||
    (exigeeSi !== undefined &&
      lues.some(
        (piece) =>
          piece.type === exigeeSi.piece &&
          piece.informations.some(
            (info) =>
              info.cle === exigeeSi.champ && info.valeur.trim().toLowerCase() === exigeeSi.valeur
          )
      ));

  const definitions = formalite(formalityType)?.pieces ?? [];
  const attendues = definitions.filter(ferme).map(evaluerAttente);
  const selonCas = definitions.filter((attente) => !ferme(attente)).map(evaluerAttente);
  const nonIdentifies = evalues.filter((document) => document.pieces.length === 0).length;

  return {
    state: deriveState(evalues, attendues, nonIdentifies),
    attendues,
    selonCas,
    documents: evalues,
    nonIdentifies,
  };
}

function deriveState(
  documents: DocumentEvalue[],
  attendues: AttenteEvaluee[],
  nonIdentifies: number
): EvaluationDossier["state"] {
  const manquantes = attendues.filter((attente) => attente.statut === "manquante").length;
  const aVerifier = attendues.filter((attente) => attente.statut === "a_verifier").length;
  const enCours = documents.filter((document) => document.lecture === "en_cours").length;

  if (documents.length === 0) {
    return {
      code: "nouveau",
      label: "Nouveau dossier",
      description: "Aucun document déposé pour l'instant.",
    };
  }
  if (enCours > 0) {
    return {
      code: "lecture_en_cours",
      label: "Lecture en cours",
      description: `${plural(enCours, "document en cours", "documents en cours")} de lecture.`,
    };
  }
  if (nonIdentifies === documents.length) {
    return {
      code: "documents_recus",
      label: "Documents reçus",
      description: `${plural(documents.length, "document reçu, non identifié", "documents reçus, non identifiés")}.`,
    };
  }
  if (manquantes > 0) {
    return {
      code: "pieces_manquantes",
      label: plural(manquantes, "pièce manquante", "pièces manquantes"),
      description: `${plural(attendues.length - manquantes, "pièce trouvée", "pièces trouvées")} sur ${attendues.length} attendues.`,
    };
  }
  if (aVerifier > 0) {
    return {
      code: "a_verifier",
      label: "À vérifier",
      description: `Aucune pièce ne manque, ${plural(aVerifier, "est à vérifier", "sont à vérifier")}.`,
    };
  }
  return {
    code: "pieces_recues",
    label: "Pièces reçues",
    description: "Toutes les pièces attendues ont été trouvées. À relire avant le dépôt.",
  };
}
