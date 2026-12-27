import assert from "node:assert/strict";
import { test } from "node:test";
import { analyserTexte } from "../src/lib/engine/analyse";
import type { DossierSuivi } from "../src/lib/engine/demandes";
import { suivre } from "../src/lib/engine/demandes";
import { planifierCorrection } from "../src/lib/engine/correction";
import { cibleCondition, evaluerDossier, type DocumentBrut } from "../src/lib/engine/evaluation";
import { APPORTS, formalite, PRESIDENT, REMUNERATION } from "../src/lib/engine/formalites";
import { lireReponse } from "../src/lib/engine/informations";
import { enLettres, nombreEnLettres } from "../src/lib/engine/valeurs";
import { normaliser, type TexteDocument } from "../src/lib/engine/texte";
import { demanderCorrection, preparerStatuts, SIGNATURE_ATTENDUE, suivreSignature, validationStatuts, type ProjetStatuts } from "../src/lib/engine/statuts/preparer";
import { signaturePossible } from "../src/lib/engine/statuts/signature";
import { prochainPas } from "../src/lib/points";
import { enTexte } from "./outils";

const MAINTENANT = new Date("2027-01-20T10:00:00Z");
const CNI = enTexte("RÉPUBLIQUE FRANÇAISE\nCARTE NATIONALE D'IDENTITÉ\nNom : FABREGUETTES\nPrénoms : Marius\nNationalité : FRA\nDate de naissance : 02 03 1979\nLieu de naissance : NANTES\nDate d'expiration : 01 03 2031");
const FACTURE = enTexte("EAU DU RHÔNE\nFacture d'eau\nDate de facture : 05/01/2027\nM. Marius FABREGUETTES\n14 avenue Jean Jaurès\n69007 Lyon\nAdresse de consommation : 14 avenue Jean Jaurès 69007 Lyon");

const CLIENT: Record<string, string> = {
  denomination: "Atelier Boréal", activite: "Fabrication de meubles", siege_occupation: "Au domicile du président",
  siege_adresse: "14 avenue Jean Jaurès 69007 Lyon", capital: "2 500 €", capital_verse: "1 250 €", nombre_actions: "250",
  apports: APPORTS.argent, president: PRESIDENT.moi, pere: "Jean Fabreguettes", mere: "Anne Roux", situation_matrimoniale: "Célibataire",
  cloture: "31/12/2027", regime_fiscal: "Impôt sur les sociétés", tva: "Réel normal", remuneration: REMUNERATION.non,
};
const EQUIPE: Record<string, string> = {
  objet_social: "La fabrication et la vente de meubles", tribunal_ville: "Lyon", associe_civilite: "Monsieur",
  associe_lieu: "Nantes", associe_nationalite: "française", associe_adresse: "14 avenue Jean Jaurès 69007 Lyon",
  mandat_president: "3", mandataire: "Marius Fabreguettes", actes_accomplis: "Néant",
};
const KBIS = enTexte("Greffe du Tribunal de commerce de Nantes\nExtrait Kbis\nEXTRAIT D'IMMATRICULATION PRINCIPALE AU REGISTRE DU COMMERCE ET DES SOCIÉTÉS\nImmatriculation au RCS, numéro : 732 829 320 R.C.S. Nantes\nDénomination ou raison sociale : HOLDING DU PORT\nForme juridique : Société à responsabilité limitée\nCapital social : 10 000 €\nAdresse du siège : 3 quai de la Fosse 44000 Nantes");
const PRESIDENTE = {
  president: PRESIDENT.societe, associe_nom: "Marius Fabreguettes", associe_naissance: "02/03/1979",
  presidente_nom: "HOLDING DU PORT", presidente_forme: "société à responsabilité limitée", presidente_capital: "10 000 €",
  presidente_siege: "3 quai de la Fosse 44000 Nantes", presidente_rcs: "Nantes", presidente_siren: "732 829 320",
  presidente_representant: "Claire Vasseur", presidente_qualite: "gérante",
};
const AUTRE = {
  president: PRESIDENT.autre, associe_civilite: "Madame", associe_nom: "Lucie Marchand", associe_naissance: "14/07/1985",
  president_civilite: "Monsieur", president_nom: "Marius Fabreguettes", president_naissance: "02/03/1979",
  president_lieu: "Nantes", president_nationalite: "française", president_adresse: "14 avenue Jean Jaurès 69007 Lyon",
};

function monter(reponses: Record<string, string>, nomination: "oui" | "non" | null = "non", plus: Record<string, TexteDocument> = {}) {
  const documents = Object.entries({ cni: CNI, eau: FACTURE, ...plus }).map(([id, texte]): DocumentBrut & { element_id: null } => ({
    id, original_filename: `${id}.pdf`, manual_type: null, element_id: null,
    analyse: { status: "terminee", started_at: MAINTENANT.toISOString(), result: analyserTexte(texte, "test"), error_human: null, retryable: false },
  }));
  const dossier = {
    formality_type: "creation_sasu", client_full_name: "Marius Fabreguettes", company_name: "Atelier Boréal", contact_autorise: true,
    informations: Object.entries(reponses).map(([code, valeur]) => ({ code, valeur, origine: "equipe" as const, updated_at: MAINTENANT.toISOString() })),
    demandes: [], liens_client: [], documents,
    verifications: Object.entries({ nomination, activite: "non", procuration: "non", beneficiaires: "non" }).flatMap(([code, valeur]) =>
      valeur ? [{ document_id: null, cible: cibleCondition(code), empreinte: null, valeur }] : []
    ),
  } satisfies DossierSuivi & Record<string, unknown>;
  const evaluation = evaluerDossier(dossier, documents, dossier.verifications, "test", MAINTENANT);
  return { dossier, evaluation, projet: preparerStatuts(dossier, evaluation), suivi: suivre(dossier, evaluation, MAINTENANT) };
}
const lignes = (projet: ProjetStatuts) => projet.paragraphes.map(({ fragments }) => fragments.map(({ texte }) => texte).join(""));
const manque = (projet: ProjetStatuts) => projet.manquantes.map(({ saisie }) => ("code" in saisie ? saisie.code : saisie.cible));

test("nombres en lettres : relus à l'identique par le moteur", () => {
  for (const [n, attendu] of Object.entries({
    1: "un", 21: "vingt et un", 71: "soixante et onze", 80: "quatre-vingts", 81: "quatre-vingt-un", 97: "quatre-vingt-dix-sept",
    100: "cent", 200: "deux cents", 201: "deux cent un", 1000: "mille", 80000: "quatre-vingt mille", 200000: "deux cent mille", 1000000: "un million",
  })) assert.equal(enLettres(Number(n)), attendu);
  for (let n = 1; n < 2_000_000; n += n < 2100 ? 1 : 997) assert.equal(nombreEnLettres(normaliser(enLettres(n))), n, enLettres(n));
});

test("dossier complet : le projet est prêt, sans aucune case vide", () => {
  const { projet, suivi } = monter({ ...CLIENT, ...EQUIPE });
  assert.deepEqual(manque(projet), []);
  assert.deepEqual(projet.blocages, []);
  assert.ok(projet.pret);
  assert.equal(suivi.libelle, "À préparer : projet de statuts");
  const texte = lignes(projet).join("\n").replaceAll("\u00a0", " ");
  assert.doesNotMatch(texte, /\{\{|\}\}|à compléter|undefined|null|NaN|\[\w+\]/);
  assert.match(texte, /Monsieur Marius FABREGUETTES, né le 2 mars 1979 à NANTES, demeurant 14 avenue/i);
  assert.match(texte, /de deux mille cinq cents euros \(2 500 euros\), correspondant au montant du capital social et à 250 actions de dix euros \(10 euros\)/);
  assert.match(texte, /libérées à hauteur de 1 250 euros/);
  assert.match(texte, /commence le 1er janvier et finit le 31 décembre\./);
  assert.match(texte, /mandat du président est fixée à trois ans,/);
  assert.match(texte, /le président ne percevra pas de rémunération\./);
  assert.equal(texte.match(/^ARTICLE \d+/gm)?.length, 34);
});

test("rien n'est deviné : ce qui manque est demandé, le probable est seulement proposé", () => {
  const { projet } = monter(CLIENT, null);
  assert.equal(projet.pret, false);
  assert.deepEqual(manque(projet), [
    "objet_social", "tribunal_ville", "condition:nomination", "associe_civilite", "associe_adresse", "mandat_president", "mandataire", "actes_accomplis",
  ]);
  const propositions = Object.fromEntries(projet.manquantes.map(({ question, proposition }) => [question, proposition?.valeur]));
  assert.equal(propositions["Objet social, tel qu'il sera écrit dans les statuts"], "Fabrication de meubles");
  assert.equal(propositions["Ville du tribunal de commerce dont dépend le siège"], undefined);
  assert.ok(lignes(projet).some((ligne) => ligne.includes("à compléter")));
});

test("président différent de l'associé : la pièce d'identité n'est attribuée à personne sans accord", () => {
  const { objet_social, tribunal_ville } = EQUIPE as Record<string, string>;
  const { projet } = monter({ ...CLIENT, president: PRESIDENT.autre, objet_social: objet_social!, tribunal_ville: tribunal_ville! });
  assert.ok(["associe_nom", "associe_naissance", "president_nom", "president_naissance"].every((code) => manque(projet).includes(code)));
  const nom = projet.manquantes.find(({ saisie }) => "code" in saisie && saisie.code === "president_nom");
  assert.match(nom?.proposition?.valeur ?? "", /Marius/);
});

test("les questions de l'équipe ne partent jamais vers le client ni le cabinet", () => {
  const { suivi } = monter(CLIENT);
  assert.equal(suivi.action, "avancer");
});

test("capital incohérent : signalé avant toute rédaction", () => {
  for (const [verse, mots] of [["5 000 €", /dépasse le capital/], ["1 000 €", /moitié du capital/]] as const) {
    const { projet, suivi, evaluation } = monter({ ...CLIENT, ...EQUIPE, capital_verse: verse });
    assert.equal(suivi.action, "trancher");
    assert.match(evaluation.comparaisons[0]!.explication, mots);
    assert.equal(projet.pret, false);
    assert.ok(projet.blocages.some(({ texte }) => mots.test(texte)));
  }
  const refuse = (plus: Record<string, string>) => monter({ ...CLIENT, ...EQUIPE, ...plus }).projet.blocages.map(({ texte }) => texte).join(" ");
  assert.match(refuse({ nombre_actions: "7" }), /ne se divise pas/);
  assert.match(refuse({ apports: APPORTS.biens }), /apports en argent/);
});

const cas: [string, Record<string, string>, "oui" | "non"][] = [
  ["l'associé est président", {}, "non"],
  ["une autre personne est présidente", AUTRE, "non"],
  ["une société est présidente", PRESIDENTE, "non"],
  ["le président est nommé à part", PRESIDENTE, "oui"],
  ["petites valeurs, sigle et objet sur plusieurs lignes", { sigle: "AB", capital: "100 €", capital_verse: "100 €", nombre_actions: "200", objet_social: "La fabrication de meubles ;\nLeur vente en ligne.", cloture: "28/02/2028" }, "non"],
];
for (const [nom, plus, nomination] of cas) {
  test(`projet relu par le moteur, sans doute ni contradiction : ${nom}`, () => {
    const reponses = { ...CLIENT, ...EQUIPE, ...plus } as Record<string, string>;
    const pieces: Record<string, TexteDocument> = plus === PRESIDENTE ? { kbis: KBIS } : {};
    const { projet } = monter(reponses, nomination, pieces);
    assert.deepEqual([manque(projet), projet.blocages], [[], []]);
    const { evaluation, suivi } = monter(reponses, nomination, { ...pieces, projet: enTexte(lignes(projet).join("\n")) });
    const document = evaluation.documents.find(({ id }) => id === "projet")!;
    assert.deepEqual(document.pieces.map(({ type }) => type), ["statuts"]);
    const [statuts] = document.pieces;
    assert.deepEqual(statuts!.aVerifier, []);
    assert.equal(statuts!.signature, "non");
    assert.deepEqual(evaluation.comparaisons.filter(({ statut }) => statut !== "conforme").map(({ regle, elements }) => [regle.id, elements]), []);
    const lu = (cle: string) => statuts!.champs.find((champ) => champ.cle === cle)?.valeur?.replace(/\s/g, " ") ?? null;
    assert.equal(lu("denomination"), "Atelier Boréal");
    assert.equal(lu("capital"), reponses.capital);
    assert.equal(lu("nombre_actions"), reponses.nombre_actions);
    assert.equal(lu("projet"), "oui");
    assert.equal(lu("date_document"), null);
    assert.equal(lu("president_societe"), nomination === "non" && plus === PRESIDENTE ? "oui" : null);
    assert.equal(lu("president_nomme"), nomination === "oui" ? "non" : plus === PRESIDENTE ? null : "oui");
    assert.equal(suivi.etape, "Dépôt du capital");
  });
}

test("statuts existants : « présidée par le président » n'est pas un nom, « La société est représentée » n'est pas une présidente", () => {
  const { evaluation } = monter({}, null, {
    statuts: enTexte("STATUTS\nSociété par actions simplifiée unipersonnelle\nArticle 1 - Forme\nArticle 2 - Objet\nArticle 3 - Dénomination\nArticle 17 - Direction\nPrésident :\nLa société est représentée à l'égard des tiers par un président.\nL'assemblée est présidée par le président ; à défaut, elle élit son président de séance."),
  });
  const champs = evaluation.documents.find(({ id }) => id === "statuts")!.pieces[0]!.champs.map(({ cle }) => cle);
  assert.ok(!champs.some((cle) => cle.startsWith("president")), champs.join(", "));
});

test("version à signer : seulement pour le texte validé, sans mention provisoire, et relue par le moteur", () => {
  const complet = { ...CLIENT, ...EQUIPE };
  const { projet } = monter(complet);
  assert.equal(projet.version, "provisoire");
  const valide = { ...complet, statuts_valides: projet.aValider };
  const { projet: sansDate } = monter(valide);
  assert.equal(sansDate.version, "definitif");
  assert.match(lignes(sansDate).join("\n"), /à ……………………, le ……………………$/m);
  const { projet: final } = monter({ ...valide, signature_ville: "Lyon", signature_date: "01/02/2027" });
  assert.equal(final.version, "definitif");
  assert.notEqual(final.empreinte, projet.empreinte);
  assert.equal(final.nomFichier, "Statuts à signer - Atelier Boréal.docx");
  const texte = lignes(final);
  assert.match(texte.join("\n"), /à Lyon, le 1er février 2027$/m);
  assert.doesNotMatch(texte.join("\n"), /provisoire|projet de statuts|à remplir/i);
  // Hors de ces mentions, pas un mot ne change.
  const corps = (l: string[]) => l.filter((x) => !/^(PROJET DE STATUTS|Document provisoire|Fait en autant)/.test(x));
  assert.deepEqual(corps(texte), corps(lignes(projet)));
  const { evaluation } = monter(valide, "non", { final: enTexte(texte.join("\n")) });
  const piece = evaluation.documents.find(({ id }) => id === "final")!.pieces[0]!;
  assert.equal(piece.type, "statuts");
  assert.equal(piece.champs.find(({ cle }) => cle === "projet")?.valeur ?? null, null);
  assert.equal(piece.champs.find(({ cle }) => cle === "date_document")?.valeur, "01/02/2027");
  // Une information modifiée après la validation : tout redevient provisoire.
  const { projet: change } = monter({ ...valide, objet_social: "La vente de meubles" });
  assert.equal(change.version, "perimee");
  assert.match(lignes(change)[0]!, /PROJET DE STATUTS/);
});

test("capital déposé : l'équipe est menée vers la version à signer, puis vers le dépôt des statuts signés", () => {
  const complet = { ...CLIENT, ...EQUIPE };
  const { projet } = monter(complet);
  const depot = enTexte("ATTESTATION DE DÉPÔT DES FONDS\nLa banque atteste avoir reçu en dépôt la somme de 1 250 euros, capital de la société en formation Atelier Boréal.\nFait à Lyon, le 15 janvier 2027");
  const pieces = { projet: enTexte(lignes(projet).join("\n")), depot };
  const suite = (reponses: Record<string, string>) => {
    const charge = monter(reponses, "non", pieces);
    assert.equal(charge.suivi.etape, "Signatures");
    return prochainPas(charge as unknown as Parameters<typeof prochainPas>[0]).lien?.label;
  };
  assert.equal(suite(complet), "Préparer la version à signer");
  assert.equal(suite({ ...complet, statuts_valides: projet.aValider }), "Faire signer les statuts");
});

test("une pièce déposée deux fois reste utilisable, deux personnes différentes non", () => {
  const complet = { ...CLIENT, ...EQUIPE };
  const seule = monter(complet).projet;
  assert.deepEqual(manque(monter(complet, "non", { double: CNI }).projet), manque(seule));
  const sansNom: Record<string, string> = { ...complet };
  for (const cle of Object.keys(sansNom)) if (/^associe_(nom|naissance|lieu|nationalite)$/.test(cle)) delete sansNom[cle];
  assert.deepEqual(manque(monter(sansNom, "non", { double: CNI }).projet), manque(monter(sansNom).projet));
  const autre = enTexte("RÉPUBLIQUE FRANÇAISE\nCARTE NATIONALE D'IDENTITÉ\nNom : LEROUX\nPrénoms : Anne\nNationalité : FRA\nDate de naissance : 05 06 1985\nLieu de naissance : NANTES\nDate d'expiration : 01 03 2031");
  assert.ok(["associe_nom", "associe_naissance", "associe_lieu", "associe_nationalite"].every((code) => manque(monter(sansNom, "non", { autre }).projet).includes(code)));
});

test("choisir une valeur corrige toutes ses sources : pièce en double, réponse reprise dans les statuts, projet de Légalgo", () => {
  const complet = { ...CLIENT, ...EQUIPE, associe_naissance: "26/12/1980" };
  const { projet } = monter({ ...CLIENT, ...EQUIPE });
  const autreDate = enTexte(lignes(projet).join("\n").replaceAll("2 mars 1979", "26 décembre 1980"));
  const { dossier, evaluation } = monter(complet, "non", { double: CNI, projet: autreDate });
  const ecart = evaluation.comparaisons.find(({ regle, statut }) => regle.id === "CMP-NAISSANCE" && statut === "ecart")!;
  const plan = (origine: string, valeur: string) => {
    const documents = dossier.documents.map(({ id }) => ({ id, origine: id === "projet" ? origine : "client" }));
    return planifierCorrection({ ...dossier, documents }, evaluation, ecart.cible, ecart.elements[0]!.valeur === valeur ? 0 : 1)!;
  };
  // Garder la date des statuts : les deux exemplaires de la carte sont corrigés, d'un seul geste.
  const statuts = plan("equipe", "26/12/1980");
  assert.deepEqual(statuts.lectures.map(({ documentId }) => documentId), ["cni", "double"]);
  assert.deepEqual([statuts.reponses, statuts.statuts], [[], []]);
  // Garder celle de la carte : la réponse qui remplit les statuts change aussi, sinon le projet refait aurait la même erreur.
  const carte = plan("equipe", "02/03/1979");
  assert.deepEqual([carte.lectures, carte.reponses, carte.statuts], [[], ["associe_naissance"], ["projet"]]);
  // Des statuts déposés par le client se corrigent comme une lecture.
  assert.deepEqual(plan("client", "02/03/1979").lectures.map(({ documentId }) => documentId), ["projet"]);
});

test("une différence déjà acceptée n'est pas corrigée en silence", () => {
  const { dossier } = monter({ ...CLIENT, ...EQUIPE, siege_adresse: "3 rue Neuve, 69001 Lyon" });
  const evaluer = (verifications: { cible: string; empreinte: string }[]) =>
    evaluerDossier(dossier, [...dossier.documents, { ...dossier.documents[1]!, id: "eau2" }], verifications.map((v) => ({ ...v, document_id: null, valeur: null })), "test", MAINTENANT);
  const domicile = enTexte("Facture d'électricité\nDate de facture : 05/01/2027\nTitulaire du contrat : Marius FABREGUETTES\nLieu de consommation : 8 rue Ancienne, 69005 Lyon\nMontant TTC : 48 euros");
  dossier.documents.push({ ...dossier.documents[1]!, id: "ancien", analyse: { ...dossier.documents[1]!.analyse!, result: analyserTexte(domicile, "test") } });
  const siege = (e: ReturnType<typeof evaluer>) => e.comparaisons.filter(({ regle, statut }) => regle.id === "CMP-SIEGE" && statut !== "conforme");
  const acceptee = siege(evaluer([])).find(({ elements }) => elements[1]!.documentId === "ancien")!;
  const evaluation = evaluer([{ cible: acceptee.cible, empreinte: acceptee.empreinte }]);
  const ouverte = siege(evaluation).find(({ leve }) => !leve)!;
  const plan = planifierCorrection({ ...dossier, documents: evaluation.documents.map(({ id }) => ({ id, origine: "client" })) }, evaluation, ouverte.cible, 1)!;
  assert.deepEqual(plan.lectures.map(({ documentId }) => documentId), ["eau", "eau2"]);
  assert.deepEqual(plan.acceptees, ["ancien/justificatif_domicile"]);
});

test("la validation vient de l'équipe ou du cabinet, jamais du client", () => {
  const reponse = (origine: "equipe" | "cabinet" | "client", valeur: string) => [{ code: "statuts_valides", valeur, origine, updated_at: "2027-01-20T10:00:00Z" }];
  assert.equal(validationStatuts(reponse("client", "abc")), null);
  assert.equal(validationStatuts(reponse("cabinet", "Sans objet")), null);
  assert.deepEqual(validationStatuts(reponse("cabinet", "abc")), { empreinte: "abc", remarque: null, par: "cabinet", le: "2027-01-20T10:00:00Z" });
  // Une correction demandée n'est jamais un accord.
  const correction = validationStatuts(reponse("cabinet", demanderCorrection(" Le mandat. ")));
  assert.equal(correction?.empreinte, null);
  assert.equal(correction?.remarque, "Le mandat.");
});

test("statuts signés rendus en PDF : une seule pièce, où que tombent les pages", () => {
  const complet = { ...CLIENT, ...EQUIPE };
  const { projet } = monter({ ...complet, statuts_valides: monter(complet).projet.aValider, signature_ville: "Lyon", signature_date: "01/02/2027" });
  // Des lignes coupées comme sur une feuille, puis des pages de longueurs variées.
  const feuille = lignes(projet).flatMap((ligne) => ligne.match(/.{1,95}(?:\s|$)/g) ?? []);
  const paginer = (taille: number) => Array.from({ length: Math.ceil(feuille.length / taille) }, (_, i) => feuille.slice(i * taille, (i + 1) * taille).join("\n"));
  for (let taille = 22; taille <= 60; taille++) {
    const { pieces } = analyserTexte(enTexte(...paginer(taille)), "test");
    assert.deepEqual(pieces.map(({ type, certitude }) => [type, certitude]), [["statuts", "elevee"]], `${taille} lignes par page`);
  }
  // Un acte rangé à la suite dans le même fichier reste une pièce à part.
  const acte = "ACTE DE NOMINATION DU PRÉSIDENT\nDénomination : ATELIER BORÉAL\nL'associé unique de la société nomme Monsieur Marius FABREGUETTES président, qui accepte ces fonctions.\nFait à Lyon, le 1er février 2027";
  assert.deepEqual(analyserTexte(enTexte(...paginer(45), acte), "test").pieces.map(({ type }) => type), ["statuts", "acte_nomination"]);
});

test("chaque document à obtenir dit qui le donne et quoi faire", () => {
  const complet = { ...CLIENT, ...EQUIPE };
  const { projet } = monter(complet);
  const pieces: Record<string, TexteDocument> = { projet: enTexte(lignes(projet).join("\n")) };
  const texte = (nomination: "oui" | "non") => {
    const charge = monter(complet, nomination, pieces);
    return prochainPas(charge as unknown as Parameters<typeof prochainPas>[0]).texte;
  };
  assert.match(texte("non"), /sa banque ou à un notaire/);
  pieces.depot = enTexte("ATTESTATION DE DÉPÔT DES FONDS\nLa banque atteste avoir reçu en dépôt la somme de 1 250 euros, capital de la société en formation Atelier Boréal.\nFait à Lyon, le 15 janvier 2027");
  const { projet: final } = monter({ ...complet, statuts_valides: projet.aValider, signature_ville: "Lyon", signature_date: "01/02/2027" });
  pieces.signes = { ...enTexte(lignes(final).join("\n")), signatureElectronique: true };
  assert.match(texte("non"), /support d'annonces légales/);
  // Les statuts signés renvoient à un acte séparé : c'est lui qui manque.
  const separe = monter({ ...complet, statuts_valides: monter(complet, "oui").projet.aValider }, "oui").projet;
  pieces.signes = { ...enTexte(lignes(separe).join("\n")), signatureElectronique: true };
  assert.match(texte("oui"), /Légalgo ne le rédige pas encore/);
});

test("signature : à envoyer, en attente, à renvoyer si le texte change, puis signée", () => {
  const complet = { ...CLIENT, ...EQUIPE, signature_ville: "Lyon", signature_date: "01/02/2027" };
  const { projet } = monter(complet);
  const valide = { ...complet, statuts_valides: projet.aValider };
  const { projet: final } = monter(valide);
  assert.equal(final.signature.etat, "a_envoyer");
  const envoye = { ...valide, signature_lieu: "Yousign", signature_envoi: final.empreinte };
  const depot = enTexte("ATTESTATION DE DÉPÔT DES FONDS\nLa banque atteste avoir reçu en dépôt la somme de 1 250 euros, capital de la société en formation Atelier Boréal.\nFait à Lyon, le 15 janvier 2027");
  const pieces = { projet: enTexte(lignes(projet).join("\n")), depot };
  const etat = (reponses: Record<string, string>, plus: Record<string, TexteDocument> = {}, nomination: "oui" | "non" = "non") => {
    const charge = monter(reponses, nomination, { ...pieces, ...plus });
    const suivi = suivreSignature(charge.dossier, charge.evaluation, charge.suivi);
    return { signature: charge.projet.signature, suivi, pas: prochainPas({ ...charge, suivi } as unknown as Parameters<typeof prochainPas>[0]) };
  };
  assert.equal(etat(valide).suivi.attendu, "equipe");
  const attente = etat(envoye);
  assert.deepEqual([attente.signature.etat, attente.signature.lieu], ["envoyee", "Yousign"]);
  assert.deepEqual([attente.suivi.attendu, attente.suivi.libelle, attente.pas.lien?.label], ["client", SIGNATURE_ATTENDUE, "Suivre la signature"]);
  // Le texte ou la date change : deux versions circuleraient, l'équipe reprend la main.
  const changes: Record<string, string>[] = [{ objet_social: "La vente de meubles" }, { signature_date: "02/02/2027" }];
  for (const change of changes) {
    const { signature, suivi } = etat({ ...envoye, ...change });
    assert.deepEqual([signature.etat, suivi.attendu], ["a_renvoyer", "equipe"]);
  }
  assert.equal(etat({ ...envoye, signature_envoi: "Sans objet" }).signature.etat, "a_envoyer");
  const signes = { ...enTexte(lignes(final).join("\n")), signatureElectronique: true };
  assert.equal(etat(envoye, { signes }).signature.etat, "signee");
  assert.equal(signaturePossible("Yousign", { ville: "", date: "" }), false);
  assert.equal(signaturePossible("À la main, sur papier", { ville: "", date: "" }), true);
});

test("chaque question du modèle accepte la réponse proposée", () => {
  const { projet } = monter(CLIENT, null);
  const definitions = formalite("creation_sasu")!.informations;
  for (const { saisie, proposition } of projet.manquantes) {
    if (saisie.genre === "information" && proposition) {
      assert.ok("valeur" in lireReponse(definitions.find(({ code }) => code === saisie.code)!, proposition.valeur));
    }
  }
});
