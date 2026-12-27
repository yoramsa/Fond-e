import type { PieceCode } from "../pieces";
import { SOURCES, type Indice, type RegleReconnaissance } from "./types";

/*
 * Reconnaissance des pièces : chaque indice trouvé apporte ses points, sur 100.
 * Les motifs s'appliquent au texte en minuscules, sans accents.
 */

/** Points à partir desquels le type est retenu sans demander confirmation. */
export const SEUIL_CERTAIN = 70;
/** En dessous, la pièce n'est pas reconnue. Entre les deux, une personne confirme. */
export const SEUIL_POSSIBLE = 45;
/** Avance minimale sur le deuxième type le plus probable. */
export const ECART_MINIMAL = 15;

const titre = (libelle: string, motif: RegExp, poids: number): Indice => ({
  libelle,
  motif,
  poids,
  zone: "titre",
});
const texte = (libelle: string, motif: RegExp, poids: number): Indice => ({ libelle, motif, poids });

/** Un titre d'article : « Article 3 - Dénomination », « 3. Nom », « III) Siège ». */
const article = (libelle: string, objet: string, poids: number): Indice =>
  texte(
    libelle,
    new RegExp(String.raw`(?:article [a-z0-9]+|^(?:\d{1,2}|[ivx]{1,4}) ?[.):-])[ .:\n-]*(?:de la |le |la |l')?(?:${objet})\b`, "m"),
    poids
  );

const COURRIEL = texte(
  "Courriel ou lettre d'accompagnement",
  /^(?:de|from|expediteur) ?:[^\n]*@|^objet ?: |\b(?:ci-joint|piece jointe|je vous (?:envoie|transmets|adresse))\b/m,
  -45
);
/** Un avis de constitution donne l'objet de la société sur sa propre ligne : ce n'est pas un courriel. */
const COURRIEL_SANS_OBJET = texte(COURRIEL.libelle, new RegExp(COURRIEL.motif.source.replace("^objet ?: |", ""), "m"), COURRIEL.poids);
const CV = texte(
  "Curriculum vitae",
  /curriculum vitae|^(?:experiences?|parcours|competences)(?: professionnell?e?s?)?$/m,
  -45
);
const EXPLICATIF = texte(
  "Texte explicatif et non une pièce",
  /\b(?:comment (?:rediger|creer|obtenir|remplir)|nos conseils|cliquez|telecharge[rz]|notre guide|foire aux questions|en savoir plus)\b/,
  -45
);

function regle(
  id: string,
  piece: PieceCode,
  nom: string,
  indices: Indice[],
  exemple: string,
  version = 1,
  courriel = COURRIEL
): RegleReconnaissance {
  return {
    id: `REC-${id}`,
    version,
    piece,
    titre: `Reconnaître : ${nom}`,
    description: `Additionne les points des indices trouvés. À partir de ${SEUIL_CERTAIN} points le type est retenu, à partir de ${SEUIL_POSSIBLE} il est proposé et doit être confirmé.`,
    source: SOURCES.usage,
    validation: "a_valider",
    indices: [...indices, EXPLICATIF, courriel, CV],
    exemple,
  };
}

export const REGLES_RECONNAISSANCE: readonly RegleReconnaissance[] = [
  regle(
    "STATUTS",
    "statuts",
    "statuts",
    [
      titre("Titre « Statuts »", /^(?:(?:projet de )?statuts(?: constitutifs| (?:de|d'une) (?:la )?(?:societe|sasu?)[^\n]*| signes| mis a jour)?|s ?t ?a ?t ?u ?t ?s)[ .:]*$/m, 40),
      texte("Mention de la forme sociale", /societe par actions simplifiee|\bsasu?\b/, 10),
      texte("Établissement des statuts", /(?:etabli|arrete|adopte|dresse|redige)\w*[^.]{0,60}(?:les )?statuts|(?:presents|dits) statuts/, 15),
      article("Article sur la forme", "forme", 15),
      article("Article sur l'objet", "objet", 10),
      article("Article sur la dénomination", "denomination|nom|raison sociale", 10),
      article("Article sur le siège", "siege", 10),
      article("Article sur le capital", "capital|apports?", 10),
      article("Article sur la durée", "duree", 5),
    ],
    "STATUTS\nLe soussigné a établi ainsi qu'il suit les statuts d'une société par actions simplifiée unipersonnelle.\nArticle 1 - Forme\nArticle 2 - Objet\nArticle 3 - Dénomination\nArticle 4 - Siège social\nArticle 6 - Capital social"
  ),
  regle(
    "DEPOT",
    "attestation_depot_fonds",
    "attestation de dépôt des fonds",
    [
      titre("Titre de l'attestation", /(?:attestation|certificat)(?: du depositaire| de la banque)?(?: de| du)? depot (?:des fonds|de fonds|du capital|de capital|des sommes)|certificat du depositaire|^recu (?:de|du) (?:fonds|depot|capital|versement)/m, 45),
      texte("Dépôt d'une somme", /(?:avoir recu(?: en depot)?|a ete depose|ont ete depose|a depose|recu en depot|certif\w+[^.]{0,120}(?:depot|detenir)|(?:detenir|detenons)[^.]{0,80}compte|(?:remis|verse)[^.]{0,120}capital)/, 20),
      texte("Capital d'une société en formation", /capital(?:[^.]|\.\d){0,120}(?:en (?:cours de )?formation|en cours de constitution)|(?:en (?:cours de )?formation|en cours de constitution)(?:[^.]|\.\d){0,160}capital/, 20),
      texte("Fonds bloqués jusqu'à l'immatriculation", /(?:bloque|indisponible|compte special|deblo\w+|retrait)[^.]{0,140}(?:kbis|immatricul|registre du commerce)?/, 10),
      texte("Dépositaire", /\b(?:banque|credit|caisse|notaire|etablissement de (?:credit|paiement)|agence)\b/, 10),
    ],
    "ATTESTATION DE DÉPÔT DES FONDS\nLa banque atteste avoir reçu en dépôt la somme de 1 000 euros représentant le capital de la société en formation EXEMPLE.\nFonds bloqués jusqu'à présentation du Kbis."
  ),
  regle(
    "SOUSCRIPTEURS",
    "liste_souscripteurs",
    "liste des souscripteurs",
    [
      titre("Titre « Liste des souscripteurs »", /(?:liste|etat) des (?:souscripteurs|souscriptions)/, 55),
      texte("Souscripteur", /souscripteurs?\b/, 10),
      texte("Nombre d'actions", /nombre d'actions|actions souscrites|\d+ actions/, 15),
      texte("Sommes versées", /(?:sommes?|montants?) (?:versee?s?|liberee?s?)|versements?/, 15),
      texte("Certification", /certifi\w+ (?:exact|sincere|conforme|veritable)/, 5),
    ],
    "LISTE DES SOUSCRIPTEURS\nSouscripteur | Nombre d'actions | Somme versée\nCamille EXEMPLE | 100 | 1 000 euros"
  ),
  regle(
    "SIEGE",
    "justificatif_siege",
    "bail, domiciliation ou mise à disposition",
    [
      titre("Titre du bail", /^[^\n]{0,30}\b(?:bail (?:commercial|professionnel|derogatoire|d'habitation|mixte)|contrat de (?:bail|location))/m, 50),
      titre("Titre de la domiciliation", /(?:contrat|attestation|convention|autorisation) de domiciliation/, 55),
      titre("Titre de la mise à disposition", /(?:attestation|convention|autorisation)[^\n]{0,30}(?:mise a disposition|domicilier|hebergement|occupation)/, 50),
      texte("Bailleur ou preneur", /\b(?:bailleur|preneur|locataire|domiciliataire|domicilie[e]?)\b|proprietaire (?:du|des|d'un) /, 15),
      texte("Usage comme siège", /siege (?:social)?/, 15),
      texte("Locaux", /\b(?:locaux|local|loyer|bureaux?)\b/, 10),
      texte("Mise à disposition de locaux", /(?:met|mettre|mets|mise) a (?:la )?disposition|autorise[^.]{0,60}(?:siege|domicili)/, 15),
    ],
    "CONTRAT DE DOMICILIATION\nLe domiciliataire met à disposition de la société des locaux situés 3 rue de l'Exemple, 75002 Paris, pour y fixer son siège social."
  ),
  regle(
    "DOMICILE",
    "justificatif_domicile",
    "justificatif de domicile",
    [
      titre("Titre de facture ou de quittance", /\b(?:facture|quittance de loyer|avis d'(?:imposition|impot|echeance)|echeancier|attestation (?:de titulaire|d'abonnement|de contrat))/, 25),
      texte("Énergie, eau ou internet", /\b(?:electricite|kwh|gaz naturel|(?:facture|consommation) d'(?:eau|energie)|facture de gaz|eau potable|m3|fibre|internet|box|abonnement|ligne fixe)\b/, 25),
      texte("Logement ou lieu de livraison", /(?:lieu de consommation|adresse (?:de livraison|du logement|desservie|d'installation|de consommation|du bien)|point de livraison|\bpdl\b|logement)/, 20),
      texte("Titulaire du contrat", /titulaire(?: du contrat)?|(?:reference|numero|compte|code) (?:de )?(?:client|contrat|abonnee?)|n[°o] ?(?:de )?(?:client|contrat|abonnee?)/, 15),
      texte("Montant à payer", /(?:montant|total|net a payer|loyer)[^\n]{0,40}(?:€|euros?|ttc)/, 10),
      texte("Quittance ou avis d'imposition", /quittance|locataire|revenu fiscal|direction generale des finances publiques/, 20),
    ],
    "Facture d'électricité\nTitulaire du contrat : Camille EXEMPLE\nLieu de consommation : 3 rue de l'Exemple, 69003 Lyon\nMontant TTC : 48,20 euros. Consommation 212 kWh"
  ),
  regle(
    "IDENTITE",
    "piece_identite",
    "pièce d'identité",
    [
      texte("Bande de lecture optique", /^(?:id|i<|p<|ac|ar|tj|ir)[a-z0-9<]{8,}<{2,}[a-z0-9< ]*$/m, 60),
      texte("Intitulé du titre", /carte nationale d.?identite|national identity card|passeport|passport|titre de sejour|residence permit/, 40),
      texte("République française", /republique francaise|french republic|union europeenne/, 10),
      texte("Naissance", /(?:date de naissance|date of birth|nee? le|lieu de naissance|place of birth)/, 20),
      texte("Nationalité ou sexe", /\b(?:nationalite|nationality|sexe|sex)\b/, 10),
      texte("Validité", /(?:date d.expiration|expiry date|date of expiry|valable jusqu|date d.expir)/, 15),
      texte("Nom et prénoms", /\bnom\b[^]{0,120}\bprenoms?\b/, 10),
      texte("Facture", /\bfacture\b/, -30),
      texte("Déclaration sur l'honneur", /sur l'honneur/, -40),
    ],
    "RÉPUBLIQUE FRANÇAISE\nCARTE NATIONALE D'IDENTITÉ\nNom : EXEMPLE\nPrénoms : Camille\nNationalité : FRA\nDate de naissance : 04 05 1988\nDate d'expiration : 01 03 2030"
  ),
  regle(
    "NON-CONDAMNATION",
    "declaration_non_condamnation",
    "déclaration de non-condamnation et de filiation",
    [
      titre("Titre de la déclaration", /(?:declaration|attestation)[^\n]{0,40}\n?[^\n]{0,20}non[ -]condamnation/, 50),
      texte("Sur l'honneur", /sur l'honneur/, 15),
      texte("Absence de condamnation", /(?:aucune|absence de|pas (?:fait|ete)[^.]{0,30}) (?:l'objet d'(?:une|aucune) )?condamnation|n'avoir (?:fait|jamais|pas)[^.]{0,60}condamn/, 20),
      texte("Interdiction de gérer", /interdi\w+[^.]{0,60}(?:gerer|administrer|diriger|exercer)/, 10),
      texte("Filiation", /\b(?:fils|fille) de\b|filiation|nom (?:et prenoms? )?(?:du|de la|de mon|de ma) (?:pere|mere)/, 15),
    ],
    "DÉCLARATION DE NON-CONDAMNATION ET DE FILIATION\nJe soussignée Camille EXEMPLE, fille de Paul EXEMPLE et de Hélène MODÈLE, déclare sur l'honneur n'avoir fait l'objet d'aucune condamnation pénale de nature à m'interdire de gérer une société."
  ),
  regle(
    "ANNONCE",
    "attestation_annonce_legale",
    "attestation de parution de l'annonce légale",
    [
      titre("Titre de l'attestation", /attestation (?:de|d'une) (?:parution|publication|insertion)|(?:certificat|justificatif) (?:de|d'une) (?:parution|publication)/, 50),
      texte("Avis de constitution", /avis de constitution|constitution d'une (?:societe|sas)|il a ete constitue/, 25),
      texte("Annonce légale", /annonces? legales?|support habilite|\bjal\b|\bshal\b/, 20),
      texte("Parution", /(?:paraitra|para[iî]t|parue?|publiee?|parution|publication)[^\n]{0,60}\b(?:19|20)\d\d\b/, 10),
      texte("Mentions de l'avis", /immatriculation (?:au|de la societe)|\brcs\b/, 5),
    ],
    "ATTESTATION DE PARUTION\nL'annonce légale suivante paraîtra le 16 décembre 2026.\nAvis de constitution. Il a été constitué une SASU dénommée EXEMPLE. Immatriculation au RCS de Lyon.",
    2,
    COURRIEL_SANS_OBJET
  ),
  regle(
    "TEXTE-ANNONCE",
    "texte_annonce_legale",
    "texte de l'annonce légale, avant parution",
    [
      titre("Titre de l'avis", /^avis de constitution$/m, 45),
      texte("Contenu de l'avis", /il a ete constitue/, 30),
      texte("Mentions de l'avis", /immatricul[^\n]{0,40}(?:registre du commerce|rcs)/, 10),
      // Un seul de ces mots suffit : le document vient peut-être du journal, une personne le regarde.
      texte("Preuve ou date de parution", /\b(?:attestation|attest(?:e|ons)|certificat|certifi(?:e|ons)|paraitra|parution|publiee? (?:le|sur|dans)|(?:date|justificatif) de publication|support habilite|annonces? legales?)\b/, -75),
    ],
    "AVIS DE CONSTITUTION\nPar acte sous seing privé en date du 14 décembre 2026, il a été constitué une société dénommée EXEMPLE. La société sera immatriculée au Registre du commerce et des sociétés de Lyon.",
    1,
    COURRIEL_SANS_OBJET
  ),
  regle(
    "NOMINATION",
    "acte_nomination",
    "acte de nomination du président",
    [
      titre("Titre de la nomination", /(?:acte|decision|proces[ -]verbal|pv)[^\n]{0,50}(?:nomination|nommant)[^\n]{0,30}president|nomination d[ue] (?:premier |la )?president/, 50),
      titre("Décision de l'associé unique", /decisions? de l'associee? unique/, 30),
      texte("Nomination du président", /(?:nomm|design)\w+[^.]{0,120}president/, 30),
      texte("Acceptation des fonctions", /accept\w+[^.]{0,60}(?:fonctions?|mandat)|bon pour acceptation/, 10),
      texte("Associé unique", /associee? unique/, 5),
      article("Articles de statuts", "forme|objet|denomination|siege", -35),
    ],
    "ACTE DE NOMINATION DU PRÉSIDENT\nL'associé unique de la société EXEMPLE nomme Madame Camille MODÈLE présidente, qui accepte ces fonctions."
  ),
  regle(
    "PROCURATION",
    "procuration",
    "procuration",
    [
      titre("Titre de la procuration", /^[^\n]{0,20}\b(?:procuration|pouvoir|mandat)\b[^\n]{0,60}$/m, 45),
      texte("Pouvoir donné", /donn\w+[^.]{0,40}(?:tous )?(?:pouvoirs?|procuration|mandat)|(?:constitue|designe)[^.]{0,40}mandataire/, 25),
      texte("Formalités visées", /(?:formalites?|immatriculation|guichet unique|registre)/, 15),
      texte("Mandant ou mandataire", /\b(?:mandant|mandataire|en mon nom|pour mon compte)\b/, 10),
    ],
    "PROCURATION\nJe soussignée Camille EXEMPLE donne pouvoir au Cabinet MODÈLE d'accomplir en mon nom toutes les formalités d'immatriculation."
  ),
  regle(
    "BENEFICIAIRES",
    "liste_beneficiaires_effectifs",
    "liste des bénéficiaires effectifs",
    [
      titre("Titre", /beneficiaires? effectifs?/, 50),
      texte("Détention du capital ou des droits de vote", /(?:25 ?%|detention|detient)[^.]{0,120}(?:capital|droits? de vote)|(?:capital|droits? de vote)[^.]{0,80}(?:25 ?%|100 ?%)/, 25),
      texte("Modalités du contrôle", /modalites? (?:du|de) controle|controle (?:exerce|effectif)/, 10),
      texte("Bénéficiaire effectif", /beneficiaires? effectifs?/, 10),
    ],
    "DÉCLARATION DES BÉNÉFICIAIRES EFFECTIFS\nBénéficiaire effectif : Camille EXEMPLE, détention de 100 % du capital et des droits de vote."
  ),
  regle(
    "ACTIVITE",
    "autorisation_activite",
    "autorisation, diplôme ou titre",
    [
      titre("Titre", /^(?:diplome|brevet professionnel|certificat d'aptitude|carte professionnelle|autorisation d'exercice|agrement|licence|habilitation|attestation de qualification)\b/m, 45),
      texte("Délivrance", /(?:delivre|decerne|confere|accorde)\w*/, 15),
      texte("Autorité", /\b(?:ministere|academie|prefecture|chambre de|universite|recteur|cnaps|agence regionale|ordre des)\b/, 20),
    ],
    "CERTIFICAT D'APTITUDE PROFESSIONNELLE\nMinistère de l'Éducation nationale, académie de Lyon. Diplôme décerné à Camille EXEMPLE."
  ),
  regle(
    "APPORTS",
    "rapport_commissaire_apports",
    "rapport du commissaire aux apports",
    [
      titre("Titre", /rapport[^\n]{0,30}commissaire aux apports|rapport sur la valeur des apports/, 55),
      texte("Commissaire aux apports", /commissaire aux apports/, 15),
      texte("Évaluation", /(?:valeur|evaluation) des apports|apports? en nature|surevalue/, 20),
      texte("Conclusion", /en conclusion|nous sommes d'avis|je suis d'avis/, 10),
    ],
    "RAPPORT DU COMMISSAIRE AUX APPORTS\nEn conclusion, je suis d'avis que la valeur des apports s'élevant à 20 000 euros n'est pas surévaluée."
  ),
  regle(
    "KBIS",
    "extrait_kbis",
    "extrait Kbis",
    [
      titre("Titre", /extrait (?:k ?-?bis|k\b|d'immatriculation)|^k ?bis\b/m, 50),
      texte("Identification de la personne morale", /identification de la personne morale|immatriculation principale/, 20),
      texte("Greffe", /greffe du tribunal/, 15),
      texte("Numéro au registre", /immatriculation au (?:rcs|registre)|\brcs\b[^\n]{0,20}\d{3} ?\d{3} ?\d{3}|numero[^\n]{0,30}\d{3} ?\d{3} ?\d{3}/, 15),
    ],
    "EXTRAIT KBIS\nGreffe du tribunal de commerce de Lyon\nIdentification de la personne morale\nImmatriculation au RCS, numéro 732 829 320 R.C.S. Lyon"
  ),
];
