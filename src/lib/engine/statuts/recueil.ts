import { collecteTerminee, compterDoutes, type DossierSuivi } from "../demandes";
import type { EvaluationDossier, PieceEvaluee } from "../evaluation";
import { CIVILITES, codeEnvoi, codeLieu, formalite, PRESIDENT, REMUNERATION } from "../formalites";
import { estUtilisable, type Information, type InformationDefinition } from "../informations";
import type { ChampCle, PieceCode } from "../pieces";
import { normaliser } from "../texte";
import { enLettres, forme, presenter } from "../valeurs";
import type { Envoi } from "./signature";

/**
 * Ce que les statuts et les actes ont en commun : retrouver les valeurs du dossier, demander celles qui
 * manquent, écrire les nombres et les dates, remplir un modèle.
 */
type Groupe = "La société" | "Le capital" | "L'associé unique" | "Le président" | "Avant l'immatriculation" | "Le représentant du président" | "La formalité" | "Les statuts signés";
export type Trouvee = { valeur: string; source: string };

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

/** Ce qui empêche de rédiger, à régler ailleurs dans le dossier. */
export type Blocage = { texte: string; suite: "" | "/informations" | "/statuts"; label: string };

export type Dossier = DossierSuivi & { client_full_name: string; informations: readonly Information[] };

export const ORIGINE = { client: "Réponse du client", cabinet: "Réponse du cabinet", equipe: "Renseigné par l'équipe" } as const;
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** La place laissée pour écrire à la main. */
export const A_LA_MAIN = "……………………";

/** Garde ensemble un nombre et ce qu'il compte. */
const lie = (texte: string) => texte.replace(/(?<=\d) (?=\d)|(?<=\d) (?=€)/g, "\u00a0");
export const jourMois = (date: Date) => `${date.getUTCDate() === 1 ? "1er" : date.getUTCDate()} ${MOIS[date.getUTCMonth()]!}`;
export function enDate(valeur: string): Date | null {
  const iso = forme("date", valeur);
  return iso ? new Date(`${iso}T00:00:00Z`) : null;
}
export const dateLongue = (date: Date) => `${jourMois(date)} ${date.getUTCFullYear()}`;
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
export function piecesDe({ documents }: EvaluationDossier, type: PieceCode, ...reperes: ChampCle[]): PieceEvaluee[] {
  const pieces = documents.filter(({ ecarte }) => !ecarte).flatMap((d) => d.pieces).filter((piece) => piece.type === type);
  return pieces.length < 2 || reperes.every((cle) => lireDans(pieces, cle)) ? pieces : [];
}

/** La valeur lue, si tous les exemplaires qui la portent donnent la même. */
export function lireDans(pieces: readonly PieceEvaluee[], ...cles: ChampCle[]): Trouvee | null {
  const lues = pieces.flatMap((piece) => {
    const valeurs = cles.map((cle) => piece.champs.find((champ) => champ.cle === cle)?.valeur ?? null);
    return valeurs.includes(null) ? [] : [{ valeur: valeurs.join(" "), source: piece.label }];
  });
  return new Set(lues.map(({ valeur }) => normaliser(valeur).replace(/\s+/g, " ").trim())).size === 1 ? lues[0]! : null;
}

/** Le nom de la société, sans les signes interdits dans un nom de fichier. */
export const pourFichier = (denomination: string | null) => (denomination ?? "SASU").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80);

/** Ce que l'équipe a noté de l'envoi, comparé au texte d'aujourd'hui. */
export function lireEnvoi(informations: readonly Information[], acte: string, recu: boolean, definitif: boolean, empreinte: string): Envoi {
  const lire = (code: string) => informations.find((information) => information.code === code && estUtilisable(information));
  const envoi = lire(codeEnvoi(acte));
  return {
    etat: recu ? "signee" : !envoi ? "a_envoyer" : definitif && envoi.valeur === empreinte ? "envoyee" : "a_renvoyer",
    lieu: envoi ? (lire(codeLieu(acte))?.valeur ?? null) : null,
    envoyeeLe: envoi?.updated_at ?? null,
  };
}

/** Un document en lecture, un doute ouvert ou une première étape inachevée : rien ne se rédige avant. */
export function blocagesDuDossier(dossier: Dossier, evaluation: EvaluationDossier): Blocage[] {
  const blocages: Blocage[] = [];
  const doutes = compterDoutes(dossier, evaluation);
  const ouverts = doutes.contradictions + doutes.points + doutes.documents + doutes.reponses;
  if (evaluation.documents.some(({ lecture }) => lecture === "en_cours")) blocages.push({ texte: "Légalgo lit encore un document.", suite: "", label: "Voir le dossier" });
  if (ouverts > 0) {
    blocages.push({ texte: ouverts > 1 ? `Il reste ${ouverts} points à régler dans le dossier.` : "Il reste un point à régler dans le dossier.", suite: "", label: "Régler" });
  } else if (!collecteTerminee(dossier, evaluation)) {
    blocages.push({ texte: "Il manque encore des documents ou des réponses dans le dossier.", suite: "", label: "Voir ce qui manque" });
  }
  return blocages;
}

type Personne = Record<"civilite" | "nom" | "a" | "nationalite" | "adresse", string | null> & { le: Date | null };
const femme = (civilite: string | null) => civilite === CIVILITES.madame;

/** Les cases d'un modèle, dans l'ordre où elles sont demandées. Chaque méthode remplit aussi `valeurs`. */
export function ouvrirRecueil(dossier: Dossier, evaluation: EvaluationDossier) {
  const definitions = new Map(formalite(dossier.formality_type)?.informations.map((definition) => [definition.code, definition]));
  const cases: CaseStatuts[] = [];
  const valeurs: Record<string, string | null | undefined> = {};
  const options = new Set<string>();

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

  const siegeLu = lieu(lireDans(piecesDe(evaluation, "justificatif_siege"), "adresse") ?? lireDans(piecesDe(evaluation, "justificatif_domicile"), "adresse"));
  const siegeConnu = repondue("siege_adresse") ?? siegeLu;
  const auDomicile = repondue("siege_occupation")?.valeur === "Au domicile du président" && siegeConnu ? { valeur: siegeConnu.valeur, source: "Adresse du siège" } : null;
  valeurs.sigle = repondue("sigle")?.valeur;
  const qualite = repondue("president")?.valeur ?? null;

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
  const etatCivil = (groupe: Groupe, code: string, sure: boolean, probable: boolean, nomProbable: Trouvee | null, adresse: Trouvee | null): Personne => {
    const champ = (cle: keyof Identite, autre: Trouvee | null = null) =>
      demander(groupe, `${code}_${cle}`, sure ? surIdentite[cle] : null, (probable ? surIdentite[cle] : null) ?? autre);
    const civilite = demander(groupe, `${code}_civilite`);
    const nom = champ("nom", nomProbable);
    const naissance = champ("naissance");
    const ne = { civilite, nom, le: naissance ? enDate(naissance) : null, a: champ("lieu") };
    return { ...ne, nationalite: champ("nationalite"), adresse: demander(groupe, `${code}_adresse`, null, adresse) };
  };
  /** Remplit `prefixe_nom_complet`, `prefixe_naissance`, `prefixe_nationalite` et `prefixe_adresse`. */
  const ecrirePersonne = (prefixe: string, { civilite, nom, le, a, ...reste }: Personne, lieuDAbord = false) => {
    const ne = femme(civilite) ? "née" : "né";
    Object.assign(valeurs, {
      [`${prefixe}_nom_complet`]: civilite && nom ? `${civilite} ${nom}` : null,
      [`${prefixe}_naissance`]: !civilite || !le || !a ? null : lieuDAbord ? `${ne} à ${a}, le ${dateLongue(le)}` : `${ne} le ${dateLongue(le)} à ${a}`,
      [`${prefixe}_nationalite`]: reste.nationalite,
      [`${prefixe}_adresse`]: reste.adresse,
      [`${prefixe}_soussigne`]: civilite && (femme(civilite) ? "soussignée" : "soussigné"),
    });
  };
  let associe: Personne | null = null;

  return {
    cases, valeurs, options, repondue, demander,
    denomination: () =>
      (valeurs.denomination = demander("La société", "denomination", evaluation.faits.denomination ? { valeur: evaluation.faits.denomination, source: "Nom du dossier" } : null)),
    objet: () => (valeurs.activite = demander("La société", "objet_social", null, repondue("activite"))),
    siege: () => (valeurs.siege_adresse = demander("La société", "siege_adresse", siegeLu)),
    tribunal() {
      const ville = demander("La société", "tribunal_ville");
      valeurs.du_tribunal = ville && deVille(ville);
    },
    /** Le capital, la somme versée et la valeur d'une action, en centimes. */
    capital() {
      const [capital, verse, actions] = ["capital", "capital_verse", "nombre_actions"].map((code) => demander("Le capital", code));
      const c = capital ? centimes(capital) : null;
      const v = verse ? centimes(verse) : null;
      const n = actions ? Number(forme("entier", actions)) : null;
      const unitaire = c && n && c % n === 0 ? c / n : null;
      Object.assign(valeurs, {
        capital: c && euros(c),
        capital_en_lettres: c && eurosEnLettres(c),
        montant_verse: v && euros(v),
        nombre_actions: n && lie(presenter("entier", String(n)).replace(/\s/g, " ")),
        valeur_action: unitaire && euros(unitaire),
        valeur_action_en_lettres: unitaire && eurosEnLettres(unitaire),
      });
      return { c, v, n, unitaire };
    },
    qualite: () => demander("Le président", "president"),
    associe(lieuDAbord = false) {
      const moi = qualite === PRESIDENT.moi;
      associe = etatCivil("L'associé unique", "associe", moi, qualite === PRESIDENT.societe,
        { valeur: dossier.client_full_name, source: "Client du dossier" }, moi ? auDomicile : null
      );
      ecrirePersonne("associe", associe, lieuDAbord);
      valeurs.soussigne = associe.civilite && (femme(associe.civilite) ? "La soussignée" : "Le soussigné");
      valeurs.le_soussigne = associe.civilite && (femme(associe.civilite) ? "la soussignée" : "le soussigné");
    },
    /** Personne ou société, selon la réponse : ajoute l'option `personne` ou `societe`. */
    president() {
      const g = "Le président";
      if (qualite === PRESIDENT.moi) {
        options.add("personne");
        if (!associe) this.associe();
        ecrirePersonne("president", associe!);
      } else if (qualite === PRESIDENT.autre) {
        options.add("personne");
        ecrirePersonne("president", etatCivil(g, "president", false, true, null, auDomicile));
      } else if (qualite === PRESIDENT.societe) {
        options.add("societe");
        const kbis = piecesDe(evaluation, "extrait_kbis", "siren");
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
    },
    /** La personne qui déclare : le président, ou celle qui représente la société présidente. */
    declarant() {
      if (qualite !== PRESIDENT.societe) {
        this.president();
        for (const cle of ["nom_complet", "naissance", "nationalite", "adresse", "soussigne"]) valeurs[`declarant_${cle}`] = valeurs[`president_${cle}`];
        valeurs.pere = demander("Le président", "pere");
        valeurs.mere = demander("Le président", "mere");
        return;
      }
      options.add("societe");
      const g = "Le représentant du président";
      const kbis = piecesDe(evaluation, "extrait_kbis", "siren");
      valeurs.presidente_nom = demander("Le président", "presidente_nom", lireDans(kbis, "denomination"));
      const nom = demander(g, "presidente_representant", null, lireDans(kbis, "president"));
      valeurs.presidente_qualite = demander(g, "presidente_qualite");
      ecrirePersonne("declarant", { ...etatCivil(g, "representant", false, true, null, null), nom });
      // Le client a répondu pour « le président » : c'est peut-être cette personne, à confirmer.
      valeurs.pere = demander(g, "representant_pere", null, repondue("pere"));
      valeurs.mere = demander(g, "representant_mere", null, repondue("mere"));
    },
    mandat() {
      const mandat = demander("Le président", "mandat_president");
      const annees = mandat ? Number(forme("entier", mandat)) : null;
      valeurs.duree_mandat = annees ? `${enLettres(annees)} an${annees > 1 ? "s" : ""}` : null;
      return annees;
    },
    remuneration(selon = "à l'article 17") {
      const reponse = demander("Le président", "remuneration");
      valeurs.remuneration_president =
        reponse === REMUNERATION.non
          ? "ne percevra pas de rémunération"
          : reponse && `${reponse === REMUNERATION.oui ? "percevra" : "pourra percevoir"} une rémunération, fixée dans les conditions prévues ${selon}`;
    },
  };
}

const GENRES: Record<string, Paragraphe["genre"]> = {
  "!": "titre", "=": "centre", "~": "avertissement", "#": "article", "##": "sous_titre", "-": "liste",
};

/** Applique les cases et les options au modèle. */
export function rediger(modele: string, valeurs: Record<string, string | null | undefined>, options: ReadonlySet<string>): Paragraphe[] {
  return modele.split("\n").flatMap((ligne): Paragraphe[] => {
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
