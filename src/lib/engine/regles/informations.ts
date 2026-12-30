import { CHAMPS, PIECES, RECONNUES_A_LA_MAIN, type ChampCle, type PieceCode } from "../pieces";
import { SOURCES, type RegleExtraction } from "./types";

/*
 * Extraction des informations. Les motifs s'appliquent au texte en minuscules,
 * sans accents ; la valeur est le groupe `v`, restituée telle qu'écrite dans le
 * document. Rien n'est complété ni deviné : sans motif trouvé, pas de valeur.
 */

/** Assemble des morceaux de motifs réutilisables. */
function m(morceaux: TemplateStringsArray, ...valeurs: string[]): RegExp {
  return new RegExp(String.raw(morceaux, ...valeurs), "m");
}

const DATE = String.raw`(?:\d{1,2} ?[/.-] ?\d{1,2} ?[/.-] ?\d{4}|\d{1,2} \d{1,2} \d{4}|\d{1,2}(?:er)?\s+(?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\s+\d{4})`;
const NOMBRE = String.raw`(?:[1-9]\d{0,2}(?:[ .]\d{3})+|[1-9]\d*)`;
/** « 1 000 euros », « mille euros (1 000 €) », « mille (1.000) euros ». */
const LETTRES = String.raw`(?:[a-z][a-z -]{2,60}\(\s?)?`;
/** Jamais la fin d'un nombre plus long : « 500 » dans « 1 500 » serait une erreur grave. */
const DEBUT_NOMBRE = String.raw`(?<![\d.,]\s{0,2})`;
/** Entre deux colonnes : « 1 500 € » n'est pas « 1 » puis « 500 € ». */
const COLONNE = String.raw`(?:\s?\|\s?|\s(?!\d{3}(?!\d)))`;
const MONTANT = String.raw`${LETTRES}${DEBUT_NOMBRE}(?<v>${NOMBRE}(?:,\d{1,2})?)\s?\)?\s?(?:euros?|eur\b|€)`;
const CIVILITE = String.raw`(?:monsieur|madame|mademoiselle|mme\.?|mlle\.?|mr\.?|m\.)`;
const MOT_NOM = String.raw`[a-z][a-z'-]*`;
const NOM = String.raw`${MOT_NOM}(?:,?[ ]${MOT_NOM}){1,5}?`;
/** Un nom s'arrête à la fin d'un mot : jamais « Hélè » dans « Hélène ». */
const FIN_NOM = String.raw`(?=\s*(?:[,;.:()|\n"]|$)|\s+(?:nee?\b|demeurant|de nationalite|domicilie|en (?:sa )?qualite|agissant|est\b|et\b|qui\b|pour\b|president|titulaire|a \d))`;
const VOIE = String.raw`(?<![a-z])(?:rue|avenue|av\.?|boulevard|bd\.?|place|pl\.?|chemin|allees?|impasse|route|quai|cours|square|passage|faubourg|esplanade|villa|cite|residence|zone|za|zi|lieu[ -]dit|hameau|sentier|ruelle|rond[ -]point)`;
const VILLE = String.raw`[a-z][a-z'-]+(?:[ -][a-z0-9'-]+){0,4}?`;
const ADRESSE = String.raw`(?<v>(?:\d{1,4} ?(?:bis|ter|quater|[a-d])?,? )?${VOIE}\b[^;:|]{2,90}?\b\d{5} ${VILLE})(?=\s*(?:[,.;:()|\n"]|\d|$))`;
const LIBELLE = String.raw`[a-z0-9][^\n,;."|(]{1,70}?`;
const FIN_LIBELLE = String.raw`(?=\s*(?:[,;."|(\n]|$|au capital|, (?:societe|sas)|dont le siege|societe par actions|sasu?\b|en (?:cours de )?formation|en cours de constitution))`;

const SANS_VALEUR = /^(?:la |le |les |une? |de la |de |cette |notre )?(?:societe|presente|denomination|sociale?|suivante?|statuts?|dit|dite|domiciliataire|agreee?|immatriculee?|representee?|doit|peut|pourra|sera|est|soussignee?s?|en |au capital|constituee?|siege|article)\b|[_.…]{3,}|\[|x{3,}|\b(?:decide|constituer|registre du commerce)\b/;
/** Un morceau de phrase n'est pas un nom de personne. */
const PAS_UN_NOM = new RegExp(`${SANS_VALEUR.source}|\\b(?:les|entre|mains|apporte|numeraire|actions?|proprietaire|creees|acte|par|sera|sont|dans|ci)\\b`);

type Options = Partial<Pick<RegleExtraction, "rejet" | "valeur" | "choix" | "unique" | "version" | "source">>;

/** Numéro de version des règles modifiées depuis leur première publication. */
const VERSION: Record<string, number> = {
  "DENOMINATION-STATUTS": 2, SIEGE: 2, ASSOCIE: 2, PRESIDENT: 3, "PRESIDENT-NOMME": 3, "PRESIDENT-SOCIETE": 2,
  "DENOMINATION-DEPOT": 2, SOUSCRIPTEUR: 2, "ADRESSE-SIEGE": 2, "TITULAIRE-SIEGE": 2,
  "DENOMINATION-SIEGE": 2, "ADRESSE-DOMICILE": 2, "TITULAIRE-DOMICILE": 2, DECLARANT: 2, PERE: 2, MERE: 2,
  "DENOMINATION-ANNONCE": 2, "PRESIDENT-ANNONCE": 3, MANDANT: 2, BENEFICIAIRE: 2, "TITULAIRE-ACTIVITE": 2,
  COMMISSAIRE: 2,
};

function regle(
  id: string,
  pieces: PieceCode | readonly PieceCode[],
  champ: ChampCle,
  motifs: RegExp[],
  options: Options = {}
): RegleExtraction {
  const liste = typeof pieces === "string" ? [pieces] : pieces;
  return {
    id: `INF-${id}`,
    version: VERSION[id] ?? 1,
    pieces: liste,
    champ,
    motifs,
    titre: `Lire : ${CHAMPS[champ].label.toLowerCase()}`,
    description: options.valeur
      ? `Répond « ${options.valeur} » si l'une des formulations prévues est trouvée.`
      : "Relève la valeur qui suit l'une des formulations prévues, dans l'ordre, et la rejette si elle est mal formée.",
    source: SOURCES.usage,
    validation: "a_valider",
    ...options,
  };
}

const DENOMINATION = [
  m`(?:denomination(?: sociale)?|raison sociale)(?: ou raison sociale)?(?: de la societe)?(?: est| sera)?\s?[:=]\s?"?\s?(?<v>${LIBELLE})${FIN_LIBELLE}`,
  m`(?:prend|a|adopte)\s(?:pour|la)\s(?:la )?denomination(?: sociale)?\s(?:de )?"?\s?(?<v>${LIBELLE})${FIN_LIBELLE}`,
  m`denomination(?: sociale)?(?: de la societe)? est\s(?:la suivante\s?:?\s?)?"?\s?(?<v>${LIBELLE})${FIN_LIBELLE}`,
  m`(?:denommee?|ayant pour denomination|sous la denomination)\s?:?\s(?:sociale )?"?\s?(?<v>${LIBELLE})${FIN_LIBELLE}`,
];

const SOUSSIGNE = [
  m`soussignee?s?\)?\s?[:,]?\s*(?:${CIVILITE}\s)?(?<v>${NOM})${FIN_NOM}`,
];
const PRESIDENT = [
  m`(?:premiere?r? )?presidente?(?: de la societe)?(?: est| sera)?\s?:\s?(?!la societe est representee\b)(?:${CIVILITE}\s)?(?<v>${NOM})${FIN_NOM}`,
  m`${CIVILITE}\s(?<v>${NOM})(?:,[^.]{0,200}?)? est (?:nommee?|designee?)[^.]{0,60}?president`,
  m`(?:nomm|design)\w+\s(?:en qualite de |comme |aux fonctions de )?(?:premiere?r? )?presidente?[^.\n]{0,80}?\s?[:,]?\s${CIVILITE}\s(?<v>${NOM})${FIN_NOM}`,
  m`(?:nomm|design)\w+\s${CIVILITE}\s(?<v>${NOM})(?:,[^.]{0,200}?)?\s(?:en qualite de |comme |aux fonctions de )?(?:premiere?r? )?president`,
];
PRESIDENT.push(m`presidee? par\s(?!le president\b)(?:${CIVILITE}\s)?(?<v>${NOM})${FIN_NOM}`);
const DATE_ACTE = [
  m`fait(?: et signe)?\s?(?:a|en)[^\n]{0,70}?\ble\s?:?\s?(?<v>${DATE})`,
  m`\bsigne\w*[^\n]{0,60}?\ble\s(?<v>${DATE})`,
  m`(?:^|[.] )(?:a )?[a-z][a-z' -]{1,40}, le (?<v>${DATE})`,
  m`(?:en date du|date\s?:|date du)\s?(?<v>${DATE})`,
  m`\b(?:emis|etabli|delivre|edite)e?\s(?:[^\n.]{0,40}\s)?le\s?:?\s?(?<v>${DATE})`,
];

export const REGLES_EXTRACTION: readonly RegleExtraction[] = [
  // Statuts
  regle("DENOMINATION-STATUTS", "statuts", "denomination", [
    ...DENOMINATION,
    m`article [a-z0-9]+[ .:-]*denomination(?: sociale)?[ .:-]*\n?\s?"?\s?(?<v>${LIBELLE})${FIN_LIBELLE}`,
    m`^"?(?<v>${LIBELLE})"?(?:\n|,? ?-? ?)(?:societe par actions simplifiee|sasu?\b)`,
  ], { rejet: SANS_VALEUR, unique: true }),
  regle("CAPITAL", ["statuts", "attestation_annonce_legale", "extrait_kbis"], "capital", [
    m`capital(?: social)?[^.\d(]{0,60}?(?:de|a|:)\s?${MONTANT}`,
    m`capital(?: social)?\b[^\d]{0,80}?${MONTANT}`,
  ], { unique: true }),
  regle("NOMBRE-ACTIONS", "statuts", "nombre_actions", [
    m`(?:compren\w*|compte|(?:divise|compose|represente|reparti)\w*\s(?:en|de|par))\s${LETTRES}${DEBUT_NOMBRE}(?<v>${NOMBRE})\s?\)?\s(?:actions|titres)`,
  ], { unique: true }),
  regle("VALEUR-NOMINALE", "statuts", "valeur_nominale", [
    m`(?:valeur nominale|nominal)\s?(?:de|:)?\s?${MONTANT}`,
    m`actions? (?:ordinaires? )?(?:de|d'une valeur de)\s${MONTANT}`,
  ]),
  regle("SIEGE", ["statuts", "attestation_annonce_legale", "extrait_kbis"], "siege", [
    m`(?:siege(?: social)?|adresse du siege)\b(?:[^.;]|\.(?= ?\d)|\.\s){0,80}?${ADRESSE}`,
  ], { unique: true }),
  regle("OBJET", "statuts", "objet", [
    m`a pour objet[^:.]{0,80}?\s?:\s*(?:- ?)?(?<v>[^.;]{8,240}?)(?=[.;]|\n\n|$)`,
    m`a pour objet\s(?<v>[^.;]{8,240}?)(?=[.;]|$)`,
    m`article [a-z0-9]+[ .:-]*objet(?: social)?[ .:-]*\n?\s?(?<v>[^.;]{8,240}?)(?=[.;]|$)`,
  ]),
  regle("DUREE", "statuts", "duree", [
    m`duree[^.]{0,120}?(?<v>\d{1,3})\s?\)?\s(?:annees|ans)`,
    m`article [a-z0-9]+[ .:-]*duree[ .:-]*\n?[^.]{0,120}?(?<v>\d{1,3})\s?\)?\s(?:annees|ans)`,
  ]),
  regle("ASSOCIE", "statuts", "associe", [
    ...SOUSSIGNE,
    m`${CIVILITE}\s(?<v>${NOM}),[^]{0,300}?(?:ci-apres|denommee?|designee?)[^.\n]{0,40}associee? unique`,
    m`associee? unique\s?:?\s(?:${CIVILITE}\s)?(?<v>${NOM})${FIN_NOM}`,
  ], { rejet: PAS_UN_NOM }),
  regle("PRESIDENT", ["statuts", "acte_nomination"], "president", PRESIDENT, { rejet: PAS_UN_NOM }),
  regle("PRESIDENT-NOMME", "statuts", "president_nomme", PRESIDENT, { valeur: "oui" }),
  regle("PRESIDENT-A-NOMMER", "statuts", "president_nomme", [
    m`president[^.]{0,80}(?:sera|est)\s(?:nomme|designe)\w*[^.]{0,60}(?:acte separe|decision (?:separee|ulterieure|de l'associe|collective)|ulterieurement)`,
  ], { valeur: "non" }),
  regle("PRESIDENT-SOCIETE", "statuts", "president_societe", [
    m`la societe\s[^.]{3,160}?(?:rcs|immatriculee)[^.]{0,200}?est (?:nommee|designee)[^.]{0,40}president`,
    m`president(?: de la societe)?(?: est)?\s?:\s?la societe\s(?!est representee\b)`,
  ], { valeur: "oui" }),
  regle("APPORT-NATURE", "statuts", "apport_nature", [
    m`(?:fait|font) apport[^.]{0,120}(?:en nature|du fonds|des biens|du materiel|du vehicule)`,
    m`apports? en nature[^.]{0,80}(?:evalue|estime|d'une valeur|s'eleve)`,
    m`apporte[^.]{0,60}(?:en nature|le fonds|les biens|le materiel|un vehicule)`,
  ], { valeur: "oui" }),
  regle("PROJET", "statuts", "projet", [
    m`^projet(?: de)? statuts|statuts[ -]+projet\b|^projet$`,
    m`\[(?:a completer|nom|date|denomination|adresse|montant)[^\]]*\]|[_.…]{8,}`,
  ], { valeur: "oui" }),

  // Banque, souscripteurs
  regle("DENOMINATION-DEPOT", ["attestation_depot_fonds", "liste_souscripteurs", "procuration", "liste_beneficiaires_effectifs", "rapport_commissaire_apports", "acte_nomination"], "denomination", [
    ...DENOMINATION,
    m`^"?(?<v>${LIBELLE})"?(?:\n|,? ?-? ?)(?:societe par actions simplifiee|sasu?\b)`,
    m`(?:societe|sasu?)\s(?:par actions simplifiee\s(?:unipersonnelle\s)?)?(?:en (?:cours de )?(?:formation|constitution)\s)?:?\s?"?\s?(?<v>${LIBELLE})${FIN_LIBELLE}`,
  ], { rejet: SANS_VALEUR }),
  regle("MONTANT", ["attestation_depot_fonds", "liste_souscripteurs", "rapport_commissaire_apports"], "montant", [
    m`(?:une|la) somme (?:totale )?de ${MONTANT}`,
    m`(?:somme|montant|total|valeur)\b[^\d(]{0,70}?${MONTANT}`,
    m`^[a-z][^\n\d|]{4,80}[ |]+\d+(?: actions)?${COLONNE}(?<v>${NOMBRE}(?:,\d{1,2})?) ?(?:euros?|€)`,
    m`${MONTANT}`,
  ], { unique: true }),
  regle("DEPOSITAIRE", "attestation_depot_fonds", "depositaire", [
    m`^(?<v>(?:la )?(?:banque|credit|caisse|bnp|societe generale|cic\b|lcl\b|qonto|office notarial|etude|maitre|scp)[^\n,.;]{0,60})`,
    m`(?<v>(?:banque|credit|caisse|bnp|cic\b|lcl\b|qonto|office notarial|maitre)[^\n,.;]{2,60}?)(?=,|\.|;|\n| atteste| certifie|$)`,
  ]),
  regle("ACTIONS-SOUSCRITES", "liste_souscripteurs", "nombre_actions", [
    m`${DEBUT_NOMBRE}(?<v>${NOMBRE})\sactions`,
    m`^[a-z][^\n]{3,120}?[ |]${DEBUT_NOMBRE}(?<v>${NOMBRE})${COLONNE}${NOMBRE}(?:,\d{1,2})?\s?(?:euros?|€)`,
    m`nombre d'actions[^\n\d]{0,30}(?<v>${NOMBRE})`,
  ]),
  regle("SOUSCRIPTEUR", "liste_souscripteurs", "associe", [
    m`^(?:${CIVILITE}\s)?(?<v>${NOM})(?:,[^|\n]{0,120})?[ |]+${NOMBRE}(?:\sactions)?[ |]+`,
    m`(?:souscripteur|associee? unique|nom(?: et prenoms?)?)\s?:\s?(?:${CIVILITE}\s)?(?<v>${NOM})${FIN_NOM}`,
    m`${CIVILITE}\s(?<v>${NOM})${FIN_NOM}`,
    ...SOUSSIGNE,
  ], { rejet: PAS_UN_NOM }),

  // Siège et domicile
  regle("NATURE-SIEGE", "justificatif_siege", "nature", [
    m`(?<v>bail (?:commercial|professionnel|derogatoire|d'habitation|mixte)|(?:contrat|attestation|convention) de (?:domiciliation|location|bail)|(?:attestation|convention) de mise a disposition|attestation d'hebergement)`,
    m`(?<v>mise a disposition|domiciliation|location)`,
  ]),
  regle("ADRESSE-SIEGE", "justificatif_siege", "adresse", [
    m`(?:locaux|local|bureaux?|siege social|domicilie\w*|domiciliation|biens?|bien immobilier)\b[^.]{0,100}?(?:sise?s?|situee?s?|adresse|au|a|:)\s*:?\s?${ADRESSE}`,
    m`${ADRESSE}`,
  ], { unique: true }),
  regle("TITULAIRE-SIEGE", "justificatif_siege", "titulaire", [
    m`(?:preneur|locataire|representee? par|domiciliee?)\s?:?\s(?:${CIVILITE}\s)?(?<v>${NOM})${FIN_NOM}`,
    ...SOUSSIGNE,
  ], { rejet: PAS_UN_NOM }),
  regle("DENOMINATION-SIEGE", "justificatif_siege", "denomination", [
    ...DENOMINATION,
    m`(?:societe|sasu?)\s"?\s?(?<v>${LIBELLE})"?,?\s(?:une\s)?(?:sasu?\b|societe par actions simplifiee|en (?:cours de )?(?:formation|constitution))`,
    m`societe\s(?:en (?:cours de )?(?:formation|constitution)\s)?:?\s?"?\s?(?<v>${LIBELLE})${FIN_LIBELLE}`,
  ], { rejet: SANS_VALEUR }),
  regle("NATURE-DOMICILE", "justificatif_domicile", "nature", [
    m`(?<v>facture (?:mobile|de telephonie mobile|de telephone mobile)|forfait mobile|telephonie mobile)`,
    m`(?<v>quittance de loyer|avis d'imposition|avis d'impot|taxe (?:fonciere|d'habitation))`,
    m`(?<v>facture d'(?:electricite|eau|energie|internet)|facture de gaz|facture (?:internet|fibre))`,
    m`\b(?<v>electricite|gaz naturel|eau potable|fibre|internet|assurance habitation)\b`,
  ]),
  regle("ADRESSE-DOMICILE", "justificatif_domicile", "adresse", [
    m`(?:lieu de consommation|adresse (?:de livraison|du logement|desservie|d'installation|de consommation|du bien)|logement (?:situe|sis)|point de livraison|livraison)\b[^\d]{0,60}?${ADRESSE}`,
    m`^(?:${CIVILITE}\s)[^\n]{3,60}\n${ADRESSE}`,
    m`${ADRESSE}`,
  ], { unique: true }),
  regle("TITULAIRE-DOMICILE", "justificatif_domicile", "titulaire", [
    m`(?:titulaire(?: du contrat)?|client|locataire|abonnee?|souscripteur|nom)\s?:\s*(?:${CIVILITE}\s)?(?<v>${NOM})${FIN_NOM}`,
    m`^${CIVILITE}\s(?<v>${NOM})$`,
    m`(?:recu de|regue de)\s(?:${CIVILITE}\s)?(?<v>${NOM})${FIN_NOM}`,
    m`${CIVILITE}\s(?<v>${NOM})${FIN_NOM}`,
  ], { rejet: PAS_UN_NOM }),
  regle("DATE-DOMICILE", "justificatif_domicile", "date_document", [
    m`(?:date (?:de (?:la )?)?facture|date d'(?:emission|edition|etablissement)|facture (?:[^\n]{0,30} )?du|emise? le|editee? le|etablie? le|date)\s?:?\s?(?:le )?(?<v>${DATE})`,
    ...DATE_ACTE,
  ]),

  // Identité. La bande de lecture optique, quand elle est lisible, passe avant ces règles.
  regle("NATURE-IDENTITE", "piece_identite", "nature", [
    m`(?<v>carte nationale d.?identite|passeport|titre de sejour)`,
    m`(?<v>national identity card|passport|residence permit)`,
  ]),
  regle("NOM-IDENTITE", "piece_identite", "nom", [
    m`(?:^|\s)nom(?: de naissance)?(?:\s?[/|]\s?(?:surname|name))?\s?(?:\(\d\))?\s?[:;.]\s?(?<v>[a-z][a-z' -]{1,40}?)(?=\s{2,}|\n|\s?prenom|$)`,
    m`(?:^|\s)nom\s?[/|]\s?surname[^\n]*\n(?<v>[a-z][a-z' -]{1,40})$`,
  ]),
  regle("PRENOMS-IDENTITE", "piece_identite", "prenoms", [
    m`prenoms?(?:\s?[(/|]\s?(?:s\)|given names?))?\s?(?:\(\d\))?\s?[:;.]\s?(?<v>[a-z][a-z', -]{1,60}?)(?=\n|$)`,
    m`prenoms?\s?[/|]\s?given names?[^\n]*\n(?<v>[a-z][a-z', -]{1,60})$`,
  ]),
  regle("NAISSANCE-IDENTITE", "piece_identite", "date_naissance", [
    m`(?:date de naissance|date of birth|date de naiss\w*)[^\d]{0,60}?(?<v>${DATE})`,
    m`\bnee?(?:\s?\(e\))?(?:\sa\s[^\n,;]{2,50}?)? le\s?:?\s?(?<v>${DATE})`,
  ]),
  regle("LIEU-NAISSANCE", "piece_identite", "lieu_naissance", [
    m`lieu de naissance(?:\s?[/|]\s?place of birth)?\s?[:;.]?\s?\n?(?<v>[a-z][a-z' ()0-9-]{1,40}?)(?=\n|$)`,
    m`\bnee?(?:\s?\(e\))? le\s?:?\s?${DATE}\s?a\s?:?\s?(?<v>[a-z][a-z' ()0-9-]{1,40}?)(?=\n|$)`,
  ]),
  regle("NATIONALITE", "piece_identite", "nationalite", [
    m`nationalite(?:\s?[/|]\s?nationality)?\s?[:;.]?\s?(?<v>fra\w*|[a-z]{4,20})\b`,
  ], { rejet: /^nationality/ }),
  regle("EXPIRATION-IDENTITE", "piece_identite", "date_expiration", [
    m`(?:date d.?expir\w*|expiry date|date of expiry|valable jusqu.?au|expire le|carte valable)[^\d]{0,60}?(?<v>${DATE})`,
  ]),

  // Déclaration de non-condamnation
  regle("DECLARANT", "declaration_non_condamnation", "nom", [
    ...SOUSSIGNE,
    m`^(?:nom(?: et prenoms?)?|nom de naissance)\s?:\s?(?:${CIVILITE}\s)?(?<v>${NOM})${FIN_NOM}`,
    m`^nom(?: de naissance)?\s?:\s?(?<v>${MOT_NOM})$`,
  ], { rejet: PAS_UN_NOM }),
  regle("NAISSANCE", ["statuts", "declaration_non_condamnation"], "date_naissance", [
    m`\bnee?(?:\s?\(e\))?(?:\sa\s[^\n,;]{2,50}?)? le\s?:?\s?(?<v>${DATE})`,
    m`date de naissance\s?:?\s?(?<v>${DATE})`,
  ]),
  regle("PERE", "declaration_non_condamnation", "pere", [
    m`(?:fils|fille|fils/fille|fils ou fille)\sde\s?:?\s(?:${CIVILITE}\s)?(?<v>${NOM})(?=\s*(?:,|\(|\net\b|et\b|\n))`,
    m`pere\s?:?\s(?:${CIVILITE}\s)?(?<v>${NOM})${FIN_NOM}`,
  ], { rejet: PAS_UN_NOM }),
  regle("MERE", "declaration_non_condamnation", "mere", [
    m`(?:fils|fille)\sde\s[^.]{3,90}?\bet\s(?:de\s)?(?:${CIVILITE}\s)?(?<v>${NOM})${FIN_NOM}`,
    m`mere\s?:?\s(?:${CIVILITE}\s)?(?<v>${NOM})${FIN_NOM}`,
  ], { rejet: PAS_UN_NOM }),

  // Annonce légale
  regle("DENOMINATION-ANNONCE", ["attestation_annonce_legale", "extrait_kbis"], "denomination", DENOMINATION, { rejet: SANS_VALEUR, unique: true }),
  regle("SUPPORT", "attestation_annonce_legale", "support", [
    m`(?:journal|support(?: habilite)?|publiee? (?:dans|sur)|paraitra (?:dans|sur)|parue? (?:dans|sur))\s?:?\s"?\s?(?<v>${LIBELLE})(?=\s*(?:[,;."(\n]|le \d|$))`,
    m`^(?<v>[^\n]{3,60})\n[^\n]{0,10}attestation de (?:parution|publication)`,
  ], { rejet: /^(?:d'annonces|habilite|d'une|de |un |une )/ }),
  regle("PRESIDENT-ANNONCE", ["attestation_annonce_legale", "extrait_kbis"], "president", PRESIDENT, { rejet: PAS_UN_NOM }),
  regle("DATE-ANNONCE", "attestation_annonce_legale", "date_document", [
    m`(?:paraitra|parue?|publiee?|parution|publication|mise? en ligne)[^\n\d]{0,60}?(?<v>${DATE})`,
    ...DATE_ACTE,
  ]),

  // Procuration, bénéficiaires, autres
  regle("MANDANT", "procuration", "mandant", [
    m`mandant\s?:\s?(?:${CIVILITE}\s)?(?<v>${NOM})${FIN_NOM}`,
    ...SOUSSIGNE,
  ], { rejet: PAS_UN_NOM }),
  regle("MANDATAIRE", "procuration", "mandataire", [
    m`mandataire\s?:\s?(?<v>[^\n,;.]{3,70})`,
    m`(?:pouvoirs?|procuration|mandat)\s(?:a|au)\s(?:la societe |${CIVILITE}\s)?(?<v>[^\n,;.]{3,70}?)(?=\s*(?:[,;.\n]|pour\b|d'accomplir|d'effectuer|afin|a l'effet|aux fins|$))`,
  ], { rejet: /^(?:l'effet|titre|cet effet)/ }),
  regle("BENEFICIAIRE", "liste_beneficiaires_effectifs", "beneficiaire", [
    m`(?:beneficiaire effectif|nom(?: et prenoms?)?)\s?:\s?(?:${CIVILITE}\s)?(?<v>${NOM})${FIN_NOM}`,
    m`${CIVILITE}\s(?<v>${NOM})${FIN_NOM}`,
  ], { rejet: PAS_UN_NOM }),
  regle("ACTIVITE", "autorisation_activite", "activite", [
    m`(?:specialite|mention|activite|profession)\s?:?\s(?<v>[^\n,;.]{3,70})`,
  ]),
  regle("AUTORITE", "autorisation_activite", "autorite", [
    m`(?<v>(?:ministere|academie|prefecture|chambre|universite|agence regionale|ordre)[^\n,;.]{3,70})`,
  ]),
  regle("TITULAIRE-ACTIVITE", "autorisation_activite", "titulaire", [
    m`(?:delivre|decerne|confere|accorde)\w*\sa\s(?:${CIVILITE}\s)?(?<v>${NOM})${FIN_NOM}`,
  ], { rejet: PAS_UN_NOM }),
  regle("COMMISSAIRE", "rapport_commissaire_apports", "commissaire", [
    m`${CIVILITE}\s(?<v>${NOM}),? commissaire aux apports`,
    m`commissaire aux apports\s?:\s?(?:${CIVILITE}\s)?(?<v>${NOM})${FIN_NOM}`,
    ...SOUSSIGNE,
  ], { rejet: PAS_UN_NOM }),
  regle("SIREN", "extrait_kbis", "siren", [
    m`(?:immatriculation|numero|siren|rcs|r\.c\.s\.)[^\d]{0,60}?(?<v>\d{3} ?\d{3} ?\d{3})\b`,
    m`(?<v>\d{3} ?\d{3} ?\d{3})\s?r\.?c\.?s`,
  ]),
  regle("DATE-KBIS", "extrait_kbis", "date_document", [
    m`(?:a jour au|en date du|delivre le)\s?:?\s?(?<v>${DATE})`,
  ]),
  regle(
    "DATE-ACTE",
    (Object.keys(PIECES) as PieceCode[]).filter(
      (code) => !["justificatif_domicile", "piece_identite", "attestation_annonce_legale", "texte_annonce_legale", "extrait_kbis"].includes(code) && !RECONNUES_A_LA_MAIN.has(code)
    ),
    "date_document",
    DATE_ACTE,
    { choix: "derniere" }
  ),
];
