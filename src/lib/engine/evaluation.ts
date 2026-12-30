import type { Instruction } from "./depot";
import { AnalyseSchema, type Analyse, type ChampLu, type PieceLue, typeRefuse } from "./analyse";
import { formalite, PRESIDENT, type AttenteDefinition, type Categorie, type Faits } from "./formalites";
import { estUtilisable, type Information } from "./informations";
import {
  champDefinition,
  isChampCle,
  isPieceCode,
  pieceDefinition,
  type ChampCle,
  type PieceCode,
} from "./pieces";
import { REGLES_COMPARAISON, type ValeurComparee } from "./regles/comparaisons";
import {
  CONFIANCE_VALEUR_MIN,
  REGLES_CONTROLE,
  type PieceControlee,
  type StatutControle,
} from "./regles/controles";
import { forme, presenter, rapprocher } from "./valeurs";

/**
 * Évalue un dossier à partir des seuls faits enregistrés : fichiers, lectures,
 * réponses reçues. Rien n'est stocké ni supposé. Une pièce d'une étape
 * future est « à venir » : ni anomalie, ni demande au client.
 */

/** Au-delà, une lecture restée « en cours » a été interrompue et peut être relancée. */
export const LECTURE_INTERROMPUE_MS = 6 * 60 * 1000;

export type DossierBrut = {
  formality_type: string;
  client_full_name: string;
  company_name: string | null;
  informations?: readonly Information[];
  depots?: Instruction["depots"];
};

export type DocumentBrut = {
  id: string;
  original_filename: string;
  manual_type: string | null;
  analyse: {
    status: "en_cours" | "terminee" | "echouee";
    started_at: string;
    result: unknown;
    error_human: string | null;
    retryable: boolean;
  } | null;
};

/** Réponse d'une personne à un doute. `empreinte` : ce qu'elle a vu en répondant. */
export type Verification = {
  document_id: string | null;
  cible: string;
  empreinte: string | null;
  valeur: string | null;
};

type ChampEvalue = {
  cle: ChampCle;
  label: string;
  valeur: string | null;
  lu: ChampLu | null;
  /** Saisi ou confirmé par une personne. */
  corrige: boolean;
  doute: string | null;
  indispensable: boolean;
};

export type ControleEvalue = {
  regle: { id: string; version: number };
  titre: string;
  statut: StatutControle;
  explication: string;
  /** Vérifié par une personne : le doute est levé. */
  leve: boolean;
  cible: string;
  empreinte: string;
  /** Question à laquelle on répond par oui ou non ; null tant qu'elle est ouverte. */
  ouiNon?: "oui" | "non" | null;
};

export type ComparaisonEvaluee = ControleEvalue & {
  /** `code` : l'information déclarée qui porte cette valeur, quand ce n'est pas un document. */
  elements: {
    documentId: string | null;
    origine: string;
    valeur: string;
    code: string | null;
    /** L'information lue dans le document, quand une seule porte cette valeur : elle peut être corrigée. */
    champ: { piece: string; cle: ChampCle } | null;
  }[];
};

export type PieceEvaluee = {
  /** Identifie la pièce dans son fichier. */
  cle: string;
  type: PieceCode;
  label: string;
  lue: PieceLue | null;
  signature: PieceControlee["signature"] | null;
  champs: ChampEvalue[];
  controles: ControleEvalue[];
  /** Doutes qui attendent une réponse, contrôles et comparaisons confondus. */
  aVerifier: string[];
};

export type DocumentEvalue = {
  id: string;
  nom: string;
  lecture: "a_lire" | "en_cours" | "lue" | "echouee";
  erreur: string | null;
  relancable: boolean;
  /** Aucune lecture n'a encore été demandée. */
  jamaisLu: boolean;
  /** Type choisi par une personne : il l'emporte sur la lecture. */
  corrige: boolean;
  /** Ce que la lecture a reconnu seule, quel que soit le type choisi ensuite. */
  reconnus: PieceCode[];
  /** Une personne a jugé que ce document ne concerne pas la formalité. */
  ecarte: boolean;
  analyse: Analyse | null;
  pieces: PieceEvaluee[];
};

export type StatutAttente =
  | "trouvee"
  | "a_verifier"
  | "a_remplacer"
  | "a_fournir"
  | "a_determiner"
  | "a_signer"
  | "possible"
  | "a_venir"
  | "sans_objet";

export type AttenteEvaluee = {
  code: string;
  label: string;
  categorie: Categorie;
  statut: StatutAttente;
  quand: string;
  qui: string;
  description: string;
  question: string | null;
  /** Réponse d'une personne à la condition, à distinguer d'une déduction. */
  reponse: "oui" | "non" | null;
  /** Son étape est atteinte : tout ce qui doit la précéder est satisfait. */
  ouverte: boolean;
  /** À demander au client s'il manque ou ne convient pas. */
  duClient: boolean;
  regle: { id: string; version: number; provisoire: boolean };
  /** Le document retenu, le plus récent s'il y en a plusieurs. */
  documentId: string | null;
  /** Accepté par les contrôles, mais une personne doit encore dire que c'est bien le texte validé. */
  aComparer: string | null;
};

type DossierStateCode =
  | "nouveau"
  | "documents_recus"
  | "lecture_en_cours"
  | "a_completer"
  | "a_verifier"
  | "a_jour";

export type EvaluationDossier = {
  state: { code: DossierStateCode; label: string; description: string };
  attentes: AttenteEvaluee[];
  documents: DocumentEvalue[];
  comparaisons: ComparaisonEvaluee[];
  nonIdentifies: number;
  /** Ce que les pièces et les réponses établissent. */
  faits: Faits;
};

const ORDRE_CONTROLES: Record<StatutControle, number> = { ecart: 0, a_verifier: 1, conforme: 2 };

export const cibleChamp = (piece: string, champ: ChampCle) => `champ:${piece}:${champ}`;
export const cibleSignature = (piece: string) => `signature:${piece}`;
/** Un document sans rapport avec la formalité, écarté par une personne. */
export const CIBLE_HORS_SUJET = "controle:document:HORS-SUJET";
/** Une réponse à une question libre, lue par une personne. Empreinte : la date de cette réponse. */
export const cibleReponseLue = (code: string) => `controle:reponse:${code}`;
export const cibleCondition = (code: string) => `condition:${code}`;

export function lireCible(cible: string): { genre: string; champ: ChampCle | null } {
  const [genre, , champ] = cible.split(":");
  return { genre: genre ?? "", champ: isChampCle(champ) ? champ : null };
}

function plural(count: number, one: string, many: string): string {
  return count > 1 ? `${count} ${many}` : `${count} ${one}`;
}

class Reponses {
  private readonly parCible = new Map<string, Verification>();
  constructor(verifications: readonly Verification[]) {
    for (const v of verifications) this.parCible.set(`${v.document_id ?? ""}|${v.cible}`, v);
  }
  lire(documentId: string | null, cible: string): Verification | undefined {
    return this.parCible.get(`${documentId ?? ""}|${cible}`);
  }
  /** Une confirmation ne vaut que pour ce qui était affiché quand elle a été donnée. */
  leve(documentId: string | null, cible: string, empreinte: string): boolean {
    return this.lire(documentId, cible)?.empreinte === empreinte;
  }
}

function ouiNon(valeur: string | null | undefined): "oui" | "non" | null {
  return valeur === "oui" || valeur === "non" ? valeur : null;
}

function douteDuChamp(lu: ChampLu): string | null {
  if (lu.autres.length > 0) return `lu « ${lu.valeur} », mais aussi « ${lu.autres.join(" », « ")} »`;
  if (lu.methode === "ia") return `« ${lu.valeur} » proposé par une IA`;
  if (lu.fragile && !lu.certifiee) return `« ${lu.valeur} » retenu, mais un autre nombre du document est mal lu`;
  if (!lu.certifiee && lu.confiance !== null && lu.confiance < CONFIANCE_VALEUR_MIN) {
    return `« ${lu.valeur} » lu avec ${lu.confiance} % de confiance`;
  }
  return null;
}

function evaluerPiece(
  documentId: string,
  cle: string,
  type: PieceCode,
  lue: PieceLue | null,
  analyse: Analyse | null,
  manuelle: boolean,
  reponses: Reponses,
  aujourdhui: string
): PieceEvaluee {
  const definition = pieceDefinition(type);

  const champs = definition.champs.flatMap((champ): ChampEvalue[] => {
    const lu = lue?.champs.find((c) => c.cle === champ) ?? null;
    const reponse = reponses.lire(documentId, cibleChamp(cle, champ));
    const indispensable = definition.indispensables.includes(champ);
    if (!lu && !reponse?.valeur && !indispensable) return [];
    return [
      {
        cle: champ,
        label: champDefinition(champ).label,
        valeur: reponse?.valeur ? presenter(champDefinition(champ).type, reponse.valeur) : (lu?.valeur ?? null),
        lu,
        corrige: Boolean(reponse?.valeur),
        doute: lu && !reponse?.valeur ? douteDuChamp(lu) : null,
        indispensable,
      },
    ];
  });

  const valeurs = new Map(champs.map((champ) => [champ.cle, champ.valeur]));
  const reponseSignature = ouiNon(reponses.lire(documentId, cibleSignature(cle))?.valeur);
  const signature: PieceControlee["signature"] | null = !definition.signature
    ? null
    : reponseSignature
      ? reponseSignature
      : analyse?.source.signatureElectronique
        ? "electronique"
        : valeurs.get("projet") === "oui"
          ? "non"
          : "inconnue";

  const pages = analyse?.source.pages.filter(
    ({ numero }) => !lue || (numero >= lue.pages[0] && numero <= lue.pages[1])
  );
  const controlee: PieceControlee = {
    type,
    certitude: lue?.certitude ?? "moyenne",
    origine: manuelle ? "cabinet" : (analyse?.origine ?? "cabinet"),
    confiancePages: pages?.map(({ confiance }) => confiance) ?? [],
    mrzValide: lue?.mrzValide ?? null,
    signature: signature ?? "inconnue",
    valeur: (champ) => valeurs.get(champ) ?? null,
    douteux: champs.flatMap(({ cle: champ, doute }) => (doute ? [{ cle: champ, motif: doute }] : [])),
  };

  const controles = REGLES_CONTROLE.flatMap((regle): ControleEvalue[] => {
    if (regle.pieces !== "toutes" && !regle.pieces.includes(type)) return [];
    // Le type choisi par une personne dispense de confirmer le type, pas de vérifier ce qui a été lu.
    const vue = regle.id === "CTL-TYPE" ? controlee : { ...controlee, origine: lue ? analyse!.origine : controlee.origine };
    const resultat = regle.verifier(vue, aujourdhui);
    if (!resultat) return [];
    const cible =
      regle.id === "CTL-SIGNATURE" ? cibleSignature(cle) : `controle:${cle}:${regle.id}`;
    return [
      {
        regle: { id: regle.id, version: regle.version },
        titre: regle.titre,
        ...resultat,
        cible,
        empreinte: resultat.explication,
        leve: resultat.statut !== "conforme" && reponses.leve(documentId, cible, resultat.explication),
        ...(regle.id === "CTL-SIGNATURE" && signature !== "electronique" ? { ouiNon: reponseSignature } : {}),
      },
    ];
  }).sort((a, b) => ORDRE_CONTROLES[a.statut] - ORDRE_CONTROLES[b.statut]);

  return {
    cle,
    type,
    label: definition.label,
    lue,
    signature,
    champs,
    controles,
    aVerifier: controles.filter(({ statut, leve }) => statut !== "conforme" && !leve).map(({ explication }) => explication),
  };
}

function evaluerDocument(
  document: DocumentBrut,
  reponses: Reponses,
  aujourdhui: string,
  now: Date,
  moteur: string
): DocumentEvalue {
  const brut = document.analyse;
  const lisible = brut?.status === "terminee" ? AnalyseSchema.safeParse(brut.result) : undefined;
  const analyse = lisible?.success ? lisible.data : null;
  const refuse = typeRefuse(analyse, document.manual_type);
  const manuel = isPieceCode(document.manual_type) && !refuse ? document.manual_type : null;
  const interrompue =
    brut?.status === "en_cours" && now.getTime() - Date.parse(brut.started_at) > LECTURE_INTERROMPUE_MS;
  const ancienne = lisible !== undefined && !lisible.success;

  const lues = (analyse?.pieces ?? []).filter(({ type }) => (refuse ? type !== document.manual_type : !manuel || type === manuel));
  const compte = new Map<PieceCode, number>();
  const pieces = lues.map((lue) => {
    const rang = (compte.get(lue.type) ?? 0) + 1;
    compte.set(lue.type, rang);
    const cle = rang > 1 ? `${lue.type}-${rang}` : lue.type;
    return evaluerPiece(document.id, cle, lue.type, lue, analyse, manuel !== null, reponses, aujourdhui);
  });
  if (manuel && pieces.length === 0) {
    pieces.push(evaluerPiece(document.id, manuel, manuel, null, analyse, true, reponses, aujourdhui));
  }

  return {
    id: document.id,
    nom: document.original_filename,
    lecture: !brut
      ? "a_lire"
      : analyse
        ? "lue"
        : brut.status === "en_cours" && !interrompue
          ? "en_cours"
          : ancienne
            ? "a_lire"
            : "echouee",
    erreur: interrompue ? "La lecture a été interrompue." : (brut?.error_human ?? null),
    relancable:
      !brut ||
      interrompue ||
      ancienne ||
      (brut.status === "echouee" && brut.retryable) ||
      (analyse !== null && !analyse.moteur.startsWith(moteur)),
    jamaisLu: !brut,
    corrige: manuel !== null,
    // Une pièce sans aucun indice n'a pas été reconnue : elle vient du type choisi à la main.
    reconnus: [
      ...new Set(
        (analyse?.pieces ?? [])
          .filter(({ score, indices }) => analyse?.origine === "ia" || score > 0 || indices.length > 0)
          .map(({ type }) => type)
      ),
    ],
    ecarte: reponses.lire(document.id, CIBLE_HORS_SUJET) !== undefined,
    analyse,
    pieces,
  };
}

const ORIGINES: Record<Information["origine"], string> = {
  client: "Réponse du client",
  cabinet: "Réponse du cabinet",
  equipe: "Renseigné par l'équipe",
};

function comparer(
  dossier: DossierBrut,
  documents: readonly DocumentEvalue[],
  reponses: Reponses
): ComparaisonEvaluee[] {
  type Element = ValeurComparee & { documentId: string | null; origine: string; cle: string; code?: string; champ?: { piece: string; cle: ChampCle } };

  const presidentSociete =
    dossier.informations?.some((information) => information.code === "president" && estUtilisable(information) && information.valeur === PRESIDENT.societe) ||
    documents.some(({ pieces }) => pieces.some(({ type, champs }) => type === "statuts" && champs.some(({ cle, valeur }) => cle === "president_societe" && valeur?.toLowerCase() === "oui")));

  return REGLES_COMPARAISON.flatMap((regle) => {
    const sources = regle.sources.filter(({ piece }) => !presidentSociete || !regle.saufSociete?.some((sauf) => sauf === piece));
    const elements = sources.flatMap((source): Element[] => {
      if (source.piece === "reponse") {
        const reponse = dossier.informations?.find(({ code }) => code === source.code);
        if (!reponse || !estUtilisable(reponse) || forme(regle.type, reponse.valeur) === null) return [];
        return [
          { piece: "reponse", valeur: reponse.valeur, documentId: null, cle: "reponse", origine: ORIGINES[reponse.origine], code: source.code },
        ];
      }
      const { piece, champs } = source;
      if (piece === "dossier") {
        const valeur = champs[0] === "client" ? dossier.client_full_name : dossier.company_name;
        return valeur
          ? [{ piece, valeur, documentId: null, cle: "dossier", origine: "Saisi à la création du dossier" }]
          : [];
      }
      return documents.flatMap((document) =>
        document.pieces
          .filter(({ type }) => type === piece)
          .flatMap((evaluee) => {
            const valeurs = champs.map((champ) => evaluee.champs.find(({ cle }) => cle === champ)?.valeur ?? null);
            if (valeurs.includes(null)) return [];
            const valeur = valeurs.join(" ");
            if (forme(regle.type, valeur) === null) return [];
            return [
              {
                piece, valeur, documentId: document.id, cle: `${document.id}/${evaluee.cle}`, origine: evaluee.label,
                champ: champs.length === 1 ? { piece: evaluee.cle, cle: champs[0]! } : undefined,
              },
            ];
          })
      );
    });

    // Un bail ou une domiciliation justifie le siège : le domicile n'a plus à y correspondre.
    const retenus =
      regle.id === "CMP-SIEGE" && elements.some(({ piece }) => piece === "justificatif_siege")
        ? elements.filter(({ piece }) => piece !== "justificatif_domicile")
        : elements;
    const [reference, ...autres] = retenus;
    if (!reference) return [];

    return autres.flatMap((autre): ComparaisonEvaluee[] => {
      const resultat = regle.comparer(reference, autre);
      if (!resultat) return [];
      const cible = `comparaison:${regle.id}:${reference.cle}:${autre.cle}`;
      const empreinte = `${reference.valeur} | ${autre.valeur}`;
      return [
        {
          regle: { id: regle.id, version: regle.version },
          titre: regle.titre,
          ...resultat,
          cible,
          empreinte,
          leve: resultat.statut !== "conforme" && reponses.leve(null, cible, empreinte),
          elements: [reference, autre].map(({ documentId, origine, valeur, code = null, champ = null }) => ({ documentId, origine, valeur, code, champ })),
        },
      ];
    });
  }).sort((a, b) => ORDRE_CONTROLES[a.statut] - ORDRE_CONTROLES[b.statut]);
}

function evaluerAttentes(
  definitions: readonly AttenteDefinition[],
  dossier: DossierBrut,
  documents: readonly DocumentEvalue[],
  reponses: Reponses
): { attentes: AttenteEvaluee[]; faits: Faits } {
  const pieces = documents.filter(({ ecarte }) => !ecarte).flatMap((document) => document.pieces.map((piece) => ({ ...piece, documentId: document.id })));
  const valeurDe: Faits["valeur"] = (type, champ) =>
    pieces
      .filter((piece) => piece.type === type)
      .flatMap((piece) => piece.champs.find(({ cle }) => cle === champ)?.valeur ?? [])[0] ?? null;
  const faits: Faits = {
    valeur: valeurDe,
    denomination: valeurDe("statuts", "denomination") ?? dossier.company_name,
    reponse: (code) => dossier.informations?.find((i) => i.code === code && estUtilisable(i))?.valeur ?? null,
  };

  const deLaSociete = (piece: PieceEvaluee, attendue: AttenteDefinition["societe"]): boolean => {
    if (!attendue) return true;
    const nom = piece.champs.find(({ cle }) => cle === "denomination")?.valeur;
    const creee =
      nom && faits.denomination ? rapprocher("texte", nom, faits.denomination) !== "different" : false;
    return attendue === "creee" ? creee : !creee;
  };

  const evaluees = new Map<string, AttenteEvaluee>();
  const evaluer = (definition: AttenteDefinition): AttenteEvaluee => {
    const connue = evaluees.get(definition.code);
    if (connue) return connue;

    const candidates = pieces.filter(
      (piece) =>
        definition.accepte.includes(piece.type) &&
        deLaSociete(piece, definition.societe) &&
        // Un document non signé ne tient pas lieu de version signée.
        !(definition.signee && piece.signature === "non") &&
        // La preuve d'un dépôt rejeté ne vaut pas pour le suivant.
        !dossier.depots?.some(({ etat, document_id }) => etat === "rejete" && document_id === piece.documentId)
    );
    const bonnes = candidates.filter((piece) => piece.aVerifier.length === 0);
    const comparee = definition.confirmation ? faits.reponse(definition.confirmation) : null;
    const retenue = definition.confirmation ? bonnes.find(({ documentId }) => documentId === comparee) : bonnes[0];
    // Déjà accepté comme projet, le fichier que Légalgo a préparé n'est pas signé : il n'arrive pas jusqu'ici.
    const aComparer = definition.confirmation && !retenue ? (bonnes[0]?.documentId ?? null) : null;
    const reponse = ouiNon(reponses.lire(null, cibleCondition(definition.code))?.valeur);
    const condition = definition.condition
      ? (reponse ?? definition.condition.deduire?.(faits) ?? null)
      : "oui";
    const pretes = (definition.apres ?? []).every((code) => {
      const avant = definitions.find((d) => d.code === code);
      return !avant || ["trouvee", "sans_objet"].includes(evaluer(avant).statut);
    });
    const existeNonSignee =
      definition.signee === true &&
      pieces.some((piece) => definition.accepte.includes(piece.type) && piece.signature === "non");

    const duClient = definition.categorie === "initial" || definition.qui === "Client";

    let statut: StatutAttente;
    if (retenue) statut = "trouvee";
    else if (candidates.length > 0) statut = candidates.every(enEcart) ? "a_remplacer" : "a_verifier";
    else if (condition === "non") statut = "sans_objet";
    else if (condition === null) statut = "a_determiner";
    else if (!pretes) statut = "a_venir";
    else if (definition.categorie === "initial") statut = "a_fournir";
    else if (existeNonSignee) statut = "a_signer";
    else if (definition.categorie === "conditionnel" && duClient) statut = "a_fournir";
    else statut = definition.apres ? "possible" : "a_venir";

    const evaluee: AttenteEvaluee = {
      code: definition.code,
      label: definition.label,
      categorie: definition.categorie,
      statut,
      quand: definition.quand,
      qui: definition.qui,
      description: definition.description,
      question: definition.condition?.question ?? null,
      reponse,
      ouverte: pretes,
      duClient,
      regle: { id: definition.id, version: definition.version, provisoire: definition.validation !== "validee" },
      documentId: retenue?.documentId ?? null,
      aComparer,
    };
    evaluees.set(definition.code, evaluee);
    return evaluee;
  };
  return { attentes: definitions.map(evaluer), faits };
}

export function evaluerDossier(
  dossier: DossierBrut,
  bruts: readonly DocumentBrut[],
  verifications: readonly Verification[],
  moteur: string,
  now: Date = new Date()
): EvaluationDossier {
  const aujourdhui = now.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const reponses = new Reponses(verifications);
  const documents = bruts.map((brut) => evaluerDocument(brut, reponses, aujourdhui, now, moteur));
  const comparaisons = comparer(dossier, documents.filter(({ ecarte }) => !ecarte), reponses);
  const { attentes, faits } = evaluerAttentes(
    formalite(dossier.formality_type)?.attentes ?? [],
    dossier,
    documents,
    reponses
  );
  const nonIdentifies = documents.filter(({ pieces, ecarte }) => pieces.length === 0 && !ecarte).length;
  return {
    state: deriveState(documents.filter(({ ecarte }) => !ecarte), attentes, comparaisons, nonIdentifies),
    attentes,
    documents,
    comparaisons,
    nonIdentifies,
    faits,
  };
}

/** Les documents dont on attend la fin de lecture. */
export const documentsEnLecture = ({ documents }: Pick<EvaluationDossier, "documents">): string[] =>
  documents.filter(({ lecture }) => lecture === "en_cours").map(({ id }) => id);

/** Un contrôle a établi que la pièce ne convient pas : expirée, trop ancienne… */
export function enEcart({ controles }: PieceEvaluee): boolean {
  return controles.some(({ statut, leve }) => statut === "ecart" && !leve);
}

function enAttente(controles: readonly ControleEvalue[]): number {
  return controles.filter(({ statut, leve }) => statut !== "conforme" && !leve).length;
}

function deriveState(
  documents: readonly DocumentEvalue[],
  attentes: readonly AttenteEvaluee[],
  comparaisons: readonly ComparaisonEvaluee[],
  nonIdentifies: number
): EvaluationDossier["state"] {
  const aFournir = attentes.filter(
    ({ statut, duClient }) => statut === "a_fournir" || (statut === "a_remplacer" && duClient)
  ).length;
  const enCours = documents.filter(({ lecture }) => lecture === "en_cours").length;
  const aVerifier =
    documents.flatMap(({ pieces }) => pieces).reduce((total, piece) => total + piece.aVerifier.length, 0) +
    enAttente(comparaisons);

  if (documents.length === 0) {
    return {
      code: "nouveau",
      label: "Nouveau dossier",
      description: `${plural(aFournir, "document à fournir", "documents à fournir")} pour démarrer.`,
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
  const verification = aVerifier > 0 ? ` ${plural(aVerifier, "point à vérifier", "points à vérifier")}.` : "";
  if (aFournir > 0) {
    return {
      code: "a_completer",
      label: plural(aFournir, "document à fournir", "documents à fournir"),
      description: `À demander au client.${verification}`,
    };
  }
  if (aVerifier > 0) {
    return {
      code: "a_verifier",
      label: plural(aVerifier, "point à vérifier", "points à vérifier"),
      description: "Rien à demander au client pour l'instant.",
    };
  }
  return {
    code: "a_jour",
    label: "À jour",
    description: "Rien à demander ni à vérifier pour l'instant.",
  };
}
