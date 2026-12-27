import { compterDoutes, etapeActuelle, suivreElements, type DossierSuivi, type ElementSuivi, type Suivi } from "../demandes";
import { cibleCondition, type EvaluationDossier, type PieceEvaluee } from "../evaluation";
import { APPORTS, CIVILITES, formalite, PRESIDENT, REMUNERATION } from "../formalites";
import { estUtilisable, type Information, type InformationDefinition } from "../informations";
import type { ChampCle, PieceCode } from "../pieces";
import { sha } from "../regles";
import { normaliser } from "../texte";
import { enLettres, forme, presenter } from "../valeurs";
import { MODELE, VERSION_MODELE } from "./modele";
import type { Signature } from "./signature";

/**
 * Prépare le projet de statuts : remplit les cases du modèle avec ce que le dossier contient.
 * Rien n'est deviné. Une case vide est demandée à l'équipe ; une valeur seulement probable lui est
 * proposée, et ne compte qu'une fois enregistrée. Aucune rédaction par IA, aucune clause ajoutée.
 */
type Groupe = "La société" | "Le capital" | "L'associé unique" | "Le président" | "Avant l'immatriculation";
type Trouvee = { valeur: string; source: string };

export type CaseStatuts = Pick<InformationDefinition, "question" | "type" | "choix" | "aide"> & {
  /** Où la réponse est enregistrée : une information du dossier, ou la condition d'une pièce attendue. */
  saisie: { genre: "information"; code: string } | { genre: "condition"; cible: string };
  groupe: Groupe;
  /** Ce que contient le dossier, et d'où cela vient. */
  connue: Trouvee | null;
  /** Probable, à confirmer par une personne. */
  proposition: Trouvee | null;
};

/** Un morceau de texte. `cas` : valeur du dossier, ou case encore vide. */
type Fragment = { texte: string; cas?: "valeur" | "manque" };
export type Paragraphe = {
  genre: "titre" | "centre" | "avertissement" | "article" | "sous_titre" | "liste" | "texte";
  fragments: Fragment[];
};

/** Où en est la validation : l'empreinte du texte validé, ou la correction demandée par le cabinet. */
type ValidationStatuts = { empreinte: string | null; remarque: string | null; par: "equipe" | "cabinet"; le: string } | null;

export type ProjetStatuts = {
  cases: CaseStatuts[];
  manquantes: CaseStatuts[];
  /** Ce qui empêche de rédiger, à régler ailleurs dans le dossier. */
  blocages: { texte: string; suite: "" | "/informations"; label: string }[];
  paragraphes: Paragraphe[];
  /** Change dès que le texte change : ce qui est déposé est exactement ce qui a été relu. */
  empreinte: string;
  nomFichier: string;
  pret: boolean;
  /** `definitif` : une personne a confirmé que l'expert-comptable a validé ce texte exact. `perimee` : le texte a changé depuis. */
  version: "provisoire" | "perimee" | "definitif";
  /** Empreinte du texte provisoire : c'est lui qu'on valide, la ville et la date viennent ensuite. */
  aValider: string;
  validation: ValidationStatuts;
  signature: Signature;
};

const CORRECTION = "À corriger : ";
export const demanderCorrection = (texte: string) => `${CORRECTION}${texte.trim()}`;

export function validationStatuts(informations: readonly Information[]): ValidationStatuts {
  const reponse = informations.find(({ code }) => code === "statuts_valides");
  if (!reponse || !estUtilisable(reponse) || reponse.origine === "client") return null;
  const remarque = reponse.valeur.startsWith(CORRECTION) ? reponse.valeur.slice(CORRECTION.length) : null;
  return { empreinte: remarque === null ? reponse.valeur : null, remarque, par: reponse.origine, le: reponse.updated_at };
}

/** La relecture demandée au cabinet, tant que la demande existe. */
export const relectureDemandee = (dossier: DossierSuivi, evaluation: EvaluationDossier): ElementSuivi | undefined =>
  suivreElements(dossier, evaluation).find(({ code, destinataire }) => code === "statuts_valides" && destinataire === "cabinet");

type Dossier = DossierSuivi & { client_full_name: string; informations: readonly Information[] };

const ORIGINE = { client: "Réponse du client", cabinet: "Réponse du cabinet", equipe: "Renseigné par l'équipe" } as const;
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** La place laissée pour écrire à la main. */
const A_LA_MAIN = "……………………";

/** Garde ensemble un nombre et ce qu'il compte. */
const lie = (texte: string) => texte.replace(/(?<=\d) (?=\d)|(?<=\d) (?=€)/g, "\u00a0");
const jourMois = (date: Date) => `${date.getUTCDate() === 1 ? "1er" : date.getUTCDate()} ${MOIS[date.getUTCMonth()]!}`;
function enDate(valeur: string): Date | null {
  const iso = forme("date", valeur);
  return iso ? new Date(`${iso}T00:00:00Z`) : null;
}
const dateLongue = (date: Date) => `${jourMois(date)} ${date.getUTCFullYear()}`;
const centimes = (valeur: string) => Number(forme("montant", valeur));

/** « 1 000 euros », « 0,50 euro ». */
function euros(c: number): string {
  const nombre = (c / 100).toLocaleString("fr-FR", { minimumFractionDigits: c % 100 === 0 ? 0 : 2 }).replace(/\s/g, "\u00a0");
  return `${nombre}\u00a0euro${c >= 200 ? "s" : ""}`;
}
/** « mille euros », « un million d'euros », « un euro et cinquante centimes ». */
function eurosEnLettres(c: number): string {
  const [entiers, reste] = [Math.floor(c / 100), c % 100];
  const parties: string[] = [];
  if (entiers > 0) parties.push(`${enLettres(entiers)} ${entiers % 1_000_000 === 0 ? "d'" : ""}euro${entiers > 1 ? "s" : ""}`);
  if (reste > 0) parties.push(`${enLettres(reste)} centime${reste > 1 ? "s" : ""}`);
  return parties.join(" et ");
}
/** « de Lyon », « d'Angers », « du Mans ». */
function deVille(ville: string): string {
  if (/^le /i.test(ville)) return `du ${ville.slice(3)}`;
  if (/^les /i.test(ville)) return `des ${ville.slice(4)}`;
  return /^[aeiouy]/.test(normaliser(ville)) ? `d'${ville}` : `de ${ville}`;
}
/** Une pièce d'identité donne un code ou un masculin ; hors du cas français, une personne l'écrit. */
const nationalite = (lue: string) => (/^(?:fra|fr|francaise?)$/.test(normaliser(lue).trim()) ? "française" : null);

/**
 * Les pièces de ce type, exemplaires en double compris. `reperes` : ce qui dit qu'il s'agit de la même personne ou
 * de la même société. Si les exemplaires s'y contredisent, le moteur ne choisit pas.
 */
function piecesDe({ documents }: EvaluationDossier, type: PieceCode, ...reperes: ChampCle[]): PieceEvaluee[] {
  const pieces = documents.filter(({ ecarte }) => !ecarte).flatMap((d) => d.pieces).filter((piece) => piece.type === type);
  return pieces.length < 2 || reperes.every((cle) => lireDans(pieces, cle)) ? pieces : [];
}

/** La valeur lue, si tous les exemplaires qui la portent donnent la même. */
function lireDans(pieces: readonly PieceEvaluee[], ...cles: ChampCle[]): Trouvee | null {
  const lues = pieces.flatMap((piece) => {
    const valeurs = cles.map((cle) => piece.champs.find((champ) => champ.cle === cle)?.valeur ?? null);
    return valeurs.includes(null) ? [] : [{ valeur: valeurs.join(" "), source: piece.label }];
  });
  return new Set(lues.map(({ valeur }) => normaliser(valeur).replace(/\s+/g, " ").trim())).size === 1 ? lues[0]! : null;
}

export function preparerStatuts(dossier: Dossier, evaluation: EvaluationDossier): ProjetStatuts {
  const definitions = new Map(formalite(dossier.formality_type)?.informations.map((definition) => [definition.code, definition]));
  const cases: CaseStatuts[] = [];
  const valeurs: Record<string, string | null | undefined> = {};

  const repondue = (code: string): Trouvee | null => {
    const reponse = dossier.informations.find((information) => information.code === code);
    return reponse && estUtilisable(reponse) ? { valeur: reponse.valeur, source: ORIGINE[reponse.origine] } : null;
  };
  /** Une case du modèle : la réponse enregistrée, sinon la pièce qui fait foi, sinon une proposition. */
  const demander = (groupe: Groupe, code: string, lue: Trouvee | null = null, proposition: Trouvee | null = null): string | null => {
    const definition = definitions.get(code);
    if (!definition) return null;
    const connue = repondue(code) ?? lue;
    const { question, type, choix, facultative } = definition;
    // Facultative pour le client, indispensable ici : son aide dit qu'on peut la laisser vide.
    const aide = facultative ? undefined : definition.aide;
    cases.push({ saisie: { genre: "information", code }, groupe, question, type, choix, aide, connue, proposition: connue ? null : proposition });
    return connue?.valeur ?? null;
  };
  const lieu = (piece: Trouvee | null) => piece && { ...piece, valeur: piece.valeur.replace(/\s+/g, " ") };

  // La société
  const siegeLu = lireDans(piecesDe(evaluation, "justificatif_siege"), "adresse") ?? lireDans(piecesDe(evaluation, "justificatif_domicile"), "adresse");
  const denomination = demander("La société", "denomination", evaluation.faits.denomination ? { valeur: evaluation.faits.denomination, source: "Nom du dossier" } : null);
  const sigle = repondue("sigle")?.valeur;
  const objet = demander("La société", "objet_social", null, repondue("activite"));
  const siege = demander("La société", "siege_adresse", lieu(siegeLu));
  const tribunal = demander("La société", "tribunal_ville");
  const cloture = demander("La société", "cloture");

  // Le capital
  const apports = demander("Le capital", "apports");
  const capital = demander("Le capital", "capital");
  const verse = demander("Le capital", "capital_verse");
  const actions = demander("Le capital", "nombre_actions");

  // L'associé et le président
  const qualite = demander("Le président", "president");
  const nomination = evaluation.attentes.find(({ code }) => code === "nomination");
  const separe = nomination?.reponse ?? null;
  cases.push({
    saisie: { genre: "condition", cible: cibleCondition("nomination") },
    groupe: "Le président",
    question: nomination?.question ?? "",
    type: "oui_non",
    connue: separe ? { valeur: separe === "oui" ? "Oui" : "Non", source: ORIGINE.equipe } : null,
    proposition: null,
  });

  const identite = piecesDe(evaluation, "piece_identite", "nom", "prenoms", "date_naissance");
  type Identite = Record<"nom" | "naissance" | "lieu" | "nationalite", Trouvee | null>;
  const surIdentite: Identite = {
    nom: lireDans(identite, "prenoms", "nom"),
    naissance: lireDans(identite, "date_naissance"),
    lieu: lieu(lireDans(identite, "lieu_naissance")),
    nationalite: null,
  };
  const nationaliteLue = lireDans(identite, "nationalite");
  const nationaliteEcrite = nationaliteLue && nationalite(nationaliteLue.valeur);
  if (nationaliteLue && nationaliteEcrite) surIdentite.nationalite = { ...nationaliteLue, valeur: nationaliteEcrite };

  /** `sure` : la pièce d'identité du dossier est bien celle de cette personne. */
  const personne = (groupe: Groupe, code: string, sure: boolean, probable: boolean, nomProbable: Trouvee | null, adresse: Trouvee | null) => {
    const champ = (cle: keyof Identite, autre: Trouvee | null = null) =>
      demander(groupe, `${code}_${cle}`, sure ? surIdentite[cle] : null, (probable ? surIdentite[cle] : null) ?? autre);
    const civilite = demander(groupe, `${code}_civilite`);
    const nom = champ("nom", nomProbable);
    const naissance = champ("naissance");
    const ne = { civilite, nom, le: naissance ? enDate(naissance) : null, a: champ("lieu") };
    return { ...ne, nationalite: champ("nationalite"), adresse: demander(groupe, `${code}_adresse`, null, adresse) };
  };
  const auDomicile = repondue("siege_occupation")?.valeur === "Au domicile du président" && siege ? { valeur: siege, source: "Adresse du siège" } : null;
  const associe = personne(
    "L'associé unique", "associe", qualite === PRESIDENT.moi, qualite === PRESIDENT.societe,
    { valeur: dossier.client_full_name, source: "Client du dossier" }, qualite === PRESIDENT.moi ? auDomicile : null
  );
  const femme = (civilite: string | null) => civilite === CIVILITES.madame;
  const nomComplet = ({ civilite, nom }: typeof associe) => (civilite && nom ? `${civilite} ${nom}` : undefined);

  const options = new Set<string>();
  if (sigle) options.add("sigle");
  if (separe === "oui") options.add("separe");
  if (separe === "non" && qualite) {
    options.add("nomme");
    options.add(qualite === PRESIDENT.societe ? "societe" : "personne");
  }

  let president: typeof associe | null = null;
  if (options.has("personne")) {
    president = qualite === PRESIDENT.moi ? associe : personne("Le président", "president", false, true, null, auDomicile);
  } else if (options.has("societe")) {
    const kbis = piecesDe(evaluation, "extrait_kbis", "siren");
    const g = "Le président";
    valeurs.presidente_nom = demander(g, "presidente_nom", lireDans(kbis, "denomination"));
    valeurs.presidente_forme = demander(g, "presidente_forme");
    const somme = demander(g, "presidente_capital", lireDans(kbis, "capital"));
    valeurs.presidente_capital = somme && eurosEnLettres(centimes(somme));
    valeurs.presidente_siege = demander(g, "presidente_siege", lieu(lireDans(kbis, "siege")));
    const rcs = demander(g, "presidente_rcs");
    valeurs.du_rcs = rcs && deVille(rcs);
    const siren = demander(g, "presidente_siren", lireDans(kbis, "siren"));
    valeurs.presidente_siren = siren && lie(presenter("siren", siren));
    valeurs.presidente_representant = demander(g, "presidente_representant", null, lireDans(kbis, "president"));
    valeurs.presidente_qualite = demander(g, "presidente_qualite");
  }
  const mandat = demander("Le président", "mandat_president");
  const remuneration = options.has("nomme") ? demander("Le président", "remuneration") : null;

  const mandataire = demander("Avant l'immatriculation", "mandataire");
  const actes = demander("Avant l'immatriculation", "actes_accomplis", null, { valeur: "Néant", source: "S'il n'y en a aucun" });

  // Calculs
  const c = capital ? centimes(capital) : null;
  const v = verse ? centimes(verse) : null;
  const n = actions ? Number(forme("entier", actions)) : null;
  const unitaire = c && n && c % n === 0 ? c / n : null;
  const fin = cloture ? enDate(cloture) : null;
  const lendemain = fin && new Date(fin.getTime() + 86_400_000);
  const finFevrier = lendemain?.getUTCMonth() === 2 && lendemain.getUTCDate() === 1;
  const annees = mandat ? Number(forme("entier", mandat)) : null;
  const naissance = ({ civilite, le, a }: typeof associe, aussi: boolean) => {
    if (!civilite || !le || !a) return undefined;
    const ne = femme(civilite) ? "née" : "né";
    // Quand le président est quelqu'un d'autre, sa date de naissance est celle que le moteur compare à la pièce d'identité.
    return aussi ? `${ne} à ${a}, le ${dateLongue(le)}` : `${ne} le ${dateLongue(le)} à ${a}`;
  };

  Object.assign(valeurs, {
    denomination, sigle,
    siege_adresse: siege,
    activite: objet,
    du_tribunal: tribunal && deVille(tribunal),
    capital: c && euros(c),
    capital_en_lettres: c && eurosEnLettres(c),
    montant_verse: v && euros(v),
    nombre_actions: n && lie(presenter("entier", String(n)).replace(/\s/g, " ")),
    valeur_action: unitaire && euros(unitaire),
    valeur_action_en_lettres: unitaire && eurosEnLettres(unitaire),
    soussigne: associe.civilite && (femme(associe.civilite) ? "La soussignée" : "Le soussigné"),
    le_soussigne: associe.civilite && (femme(associe.civilite) ? "la soussignée" : "le soussigné"),
    associe_nom_complet: nomComplet(associe),
    associe_naissance: naissance(associe, president !== null && president !== associe),
    associe_nationalite: associe.nationalite,
    associe_adresse: associe.adresse,
    president_nom_complet: president && nomComplet(president),
    president_naissance: president && naissance(president, false),
    president_nationalite: president?.nationalite,
    president_adresse: president?.adresse,
    duree_mandat: annees && `${enLettres(annees)} an${annees > 1 ? "s" : ""}`,
    exercice_fin: fin && (finFevrier ? "dernier jour de février" : jourMois(fin)),
    exercice_debut: lendemain && jourMois(lendemain),
    premier_exercice_cloture: fin && dateLongue(fin),
    remuneration_president:
      remuneration === REMUNERATION.non
        ? "ne percevra pas de rémunération"
        : remuneration && `${remuneration === REMUNERATION.oui ? "percevra" : "pourra percevoir"} une rémunération, fixée dans les conditions prévues à l'article 17`,
    mandataire_nom_complet: mandataire,
    actes_accomplis: actes,
  });

  // Blocages
  const blocages: ProjetStatuts["blocages"] = [];
  const informations = (texte: string) => blocages.push({ texte, suite: "/informations", label: "Corriger" });
  const doutes = compterDoutes(dossier, evaluation);
  const ouverts = doutes.contradictions + doutes.points + doutes.documents + doutes.reponses;
  if (evaluation.documents.some(({ lecture }) => lecture === "en_cours")) blocages.push({ texte: "Légalgo lit encore un document.", suite: "", label: "Voir le dossier" });
  if (ouverts > 0) {
    blocages.push({ texte: ouverts > 1 ? `Il reste ${ouverts} points à régler dans le dossier.` : "Il reste un point à régler dans le dossier.", suite: "", label: "Régler" });
  } else if (etapeActuelle(dossier, evaluation).rang === 1) {
    blocages.push({ texte: "Il manque encore des documents ou des réponses dans le dossier.", suite: "", label: "Voir ce qui manque" });
  }
  if (apports === APPORTS.biens) blocages.push({ texte: "Ce modèle ne prévoit que des apports en argent. Avec des biens, les statuts sont à rédiger à part.", suite: "/informations", label: "Voir la réponse" });
  if (c !== null && (c === 0 || c % 100 !== 0)) informations("Ce modèle demande un capital en euros entiers.");
  if (c && v !== null && (v > c || v * 2 < c)) informations(v > c ? "La somme à verser dépasse le capital." : "La somme à verser est inférieure à la moitié du capital.");
  if (n !== null && n < 2) informations("Ce modèle est écrit pour au moins deux actions.");
  else if (c && n && !unitaire) informations(`Le capital ne se divise pas en ${presenter("entier", String(n))} actions de même valeur.`);
  if (annees === 0) informations("La durée du mandat du président doit être d'au moins un an.");

  const manquantes = cases.filter(({ connue }) => connue === null);
  const pret = blocages.length === 0 && manquantes.length === 0;
  const projet = rediger(valeurs, new Set([...options, "provisoire"]));
  const aValider = sha(JSON.stringify([VERSION_MODELE, projet]));

  // La version à signer : le même texte, sans ses mentions provisoires.
  const validation = validationStatuts(dossier.informations);
  const valide = validation?.empreinte ?? null;
  const version: ProjetStatuts["version"] = !valide ? "provisoire" : valide === aValider && pret ? "definitif" : "perimee";
  const [ville, date] = [repondue("signature_ville")?.valeur ?? "", repondue("signature_date")?.valeur ?? ""];
  const jour = enDate(date);
  valeurs.signature_ville = ville || A_LA_MAIN;
  valeurs.signature_date = jour ? dateLongue(jour) : A_LA_MAIN;
  const paragraphes = version === "definitif" ? rediger(valeurs, new Set([...options, "definitif"])) : projet;
  const empreinte = sha(JSON.stringify([VERSION_MODELE, paragraphes]));
  const envoi = dossier.informations.find((information) => information.code === "signature_envoi" && estUtilisable(information));
  const signes = evaluation.attentes.some(({ code, statut }) => code === "statuts_signes" && statut === "trouvee");
  const signature: Signature = {
    ville,
    date,
    etat: signes ? "signee" : !envoi ? "a_envoyer" : version === "definitif" && envoi.valeur === empreinte ? "envoyee" : "a_renvoyer",
    lieu: envoi ? (repondue("signature_lieu")?.valeur ?? null) : null,
    envoyeeLe: envoi?.updated_at ?? null,
  };
  const societe = (denomination ?? "SASU").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80);
  return {
    cases,
    manquantes,
    blocages,
    paragraphes,
    empreinte,
    nomFichier: `${version === "definitif" ? "Statuts à signer" : "Projet de statuts"} - ${societe}.docx`,
    pret,
    version,
    aValider,
    validation,
    signature,
  };
}

const GENRES: Record<string, Paragraphe["genre"]> = {
  "!": "titre", "=": "centre", "~": "avertissement", "#": "article", "##": "sous_titre", "-": "liste",
};

/** Applique les cases et les options au modèle. */
function rediger(valeurs: Record<string, string | null | undefined>, options: ReadonlySet<string>): Paragraphe[] {
  return MODELE.split("\n").flatMap((ligne): Paragraphe[] => {
    const option = /^\[(\w+)\] /.exec(ligne);
    if (!ligne || (option && !options.has(option[1]!))) return [];
    const [, signe, texte] = /^(?:(!|=|~|##?|-) )?(.*)$/.exec(option ? ligne.slice(option[0].length) : ligne)!;
    const genre = signe ? GENRES[signe]! : "texte";
    // Une case seule sur sa ligne peut contenir plusieurs lignes.
    const seule = /^\{\{(\w+)\}\}$/.exec(texte!);
    const lignes = seule ? valeurs[seule[1]!]?.split(/\n+/).map((l) => l.trim()).filter(Boolean) : undefined;
    if (lignes?.length) return lignes.map((l) => ({ genre, fragments: [{ texte: l, cas: "valeur" }] }));
    const fragments = texte!.split(/(\{\{\w+\}\})/).filter(Boolean).map((morceau): Fragment => {
      const cle = /^\{\{(\w+)\}\}$/.exec(morceau)?.[1];
      if (!cle) return { texte: morceau };
      const valeur = valeurs[cle];
      return valeur ? { texte: valeur, cas: "valeur" } : { texte: "à compléter", cas: "manque" };
    });
    return [{ genre, fragments }];
  });
}

export const SIGNATURE_ATTENDUE = "Statuts envoyés, signature attendue";

/** Une fois les statuts envoyés à la signature, l'équipe n'a plus rien à faire sur eux : elle attend, ou passe au reste de l'étape. */
export function suivreSignature(dossier: Dossier, evaluation: EvaluationDossier, suivi: Suivi): Suivi {
  if (suivi.action !== "avancer" || suivi.etape !== "Signatures") return suivi;
  // Le texte n'est recomposé que si un envoi a été noté.
  if (!dossier.informations.some(({ code }) => code === "signature_envoi")) return suivi;
  if (preparerStatuts(dossier, evaluation).signature.etat !== "envoyee") return suivi;
  const codes = formalite(dossier.formality_type)!.etapes.find(({ label }) => label === suivi.etape)!.attentes;
  const reste = evaluation.attentes.find(
    ({ code, statut }) => code !== "statuts_signes" && codes.includes(code) && !["trouvee", "sans_objet", "a_determiner"].includes(statut)
  );
  return reste
    ? { ...suivi, libelle: `À préparer : ${reste.label.toLowerCase()}` }
    : { ...suivi, attendu: "client", priorite: 5, action: "attendre_client", libelle: SIGNATURE_ATTENDUE, nombre: 1 };
}
