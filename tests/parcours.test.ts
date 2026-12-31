import assert from "node:assert/strict";
import { test } from "node:test";
import { situation } from "../src/app/cabinet/situation";
import { identiteSociete, SOURCE_KBIS } from "../src/lib/engine/classement";
import { depotActif, type Cloture, type Depot } from "../src/lib/engine/depot";
import { codeEnvoi } from "../src/lib/engine/formalites";
import { etapeActuelle, suivre } from "../src/lib/engine/parcours";
import { preparerActe } from "../src/lib/engine/statuts/actes";
import { livraison } from "../src/lib/livraison";
import type { TexteDocument } from "../src/lib/engine/texte";
import { CLIENT, EQUIPE, lignes, MAINTENANT, monter } from "./dossier-type";
import { enTexte } from "./outils";

/* Le parcours d'une SASU, du texte accepté à la remise. Chaque étape ne s'ouvre que par un fait. */

const signe = (texte: string): TexteDocument => ({ ...enTexte(texte), signatureElectronique: true });
const COMPLET: Record<string, string> = {
  ...CLIENT, ...EQUIPE, formaliste_nom: "Cabinet Démarches SAS", formaliste_adresse: "8 rue Exemple 69002 Lyon", signature_ville: "Lyon", signature_date: "01/02/2027",
};
const BANQUE = enTexte("ATTESTATION DE DÉPÔT DES FONDS\nLa banque atteste avoir reçu en dépôt la somme de 1 250 euros, capital de la société en formation Atelier Boréal.\nFait à Lyon, le 15 janvier 2027");
const JOURNAL = enTexte("LE COURRIER FICTIF, support habilité\nATTESTATION DE PARUTION\nL'annonce légale suivante paraîtra le 3 février 2027.\nDénomination : Atelier Boréal\nCapital : 2 500 €");
const KBIS_CREE = enTexte("Greffe du Tribunal de commerce de Lyon\nExtrait Kbis\nEXTRAIT D'IMMATRICULATION PRINCIPALE AU REGISTRE DU COMMERCE ET DES SOCIÉTÉS\nImmatriculation au RCS, numéro : 732 829 320 R.C.S. Lyon\nDénomination ou raison sociale : ATELIER BORÉAL\nForme juridique : Société par actions simplifiée à associé unique\nCapital social : 2 500 €\nAdresse du siège : 14 avenue Jean Jaurès 69007 Lyon");

const ACCORD = monter(COMPLET).projet.aValider;
const VALIDE = { ...COMPLET, statuts_valides: ACCORD };
const FINAL = lignes(monter(VALIDE).projet).join("\n");
const provisoire = enTexte(lignes(monter(COMPLET).projet).join("\n"));
const acte = (code: "souscripteurs" | "non_condamnation" | "procuration") => {
  const { dossier, evaluation } = monter(VALIDE, "non", { projet: provisoire });
  return signe(lignes(preparerActe(code, dossier, evaluation)).join("\n"));
};
const SIGNATURES = { projet: provisoire, depot: BANQUE, liste: acte("souscripteurs"), declaration: acte("non_condamnation"), pouvoir: acte("procuration") };
const TOUT = { ...SIGNATURES, signes: signe(FINAL), avis: JOURNAL };
const CONFORME = { ...VALIDE, statuts_conformes: "signes" };

const depot = (plus: Partial<Depot> = {}): Depot => ({
  id: "d1", reference: "J00123", depose_le: "2027-02-05", etat: "en_cours", decide_le: null, motif: null, document_id: "preuve", created_at: "2027-02-05T10:00:00Z", regularisations: [], ...plus,
});
const cloture = (plus: Partial<Cloture> = {}): Cloture => ({ id: "c1", documents: ["kbis"], cloture_le: "2027-02-20T10:00:00Z", rouverte_le: null, motif: null, ...plus });
/** Le même dossier, avec ce que l'équipe a noté du dépôt et de la remise. */
function etat(reponses: Record<string, string>, pieces: Record<string, TexteDocument>, instruction: { depots?: Depot[]; clotures?: Cloture[] } = {}) {
  const charge = monter(reponses, "non", pieces, instruction);
  return { ...charge, resume: [charge.suivi.etape, charge.suivi.attendu, charge.suivi.action] };
}
const PREUVE = enTexte("Récépissé");

test("des statuts signés ne comptent qu'une fois comparés, et seulement si le texte a été accepté", () => {
  const recu = etat(VALIDE, { ...SIGNATURES, signes: signe(FINAL) });
  const attente = recu.evaluation.attentes.find(({ code }) => code === "statuts_signes")!;
  assert.deepEqual([attente.statut === "trouvee", attente.aComparer], [false, "signes"]);
  assert.match(recu.suivi.libelle, /^À comparer/);
  // Les déposer ne remet pas l'accord en cause.
  assert.deepEqual([recu.projet.aValider, recu.projet.accord], [ACCORD, true]);
  assert.equal(etat(CONFORME, { ...SIGNATURES, signes: signe(FINAL) }).suivi.etape, "Publicité et dépôt");
  // Une comparaison faite sur un autre fichier ne vaut rien.
  assert.notEqual(etat({ ...VALIDE, statuts_conformes: "autre" }, TOUT).suivi.etape, "Publicité et dépôt");
  // Sans accord, le fichier signé ne fait pas avancer le dossier.
  assert.equal(etat(COMPLET, { ...SIGNATURES, signes: signe(FINAL) }).suivi.etape, "Dépôt du capital");
});

test("l'accord tombe dès que le texte change : il faut le redemander", () => {
  const change = etat({ ...VALIDE, objet_social: "La vente de meubles" }, SIGNATURES);
  assert.equal(change.projet.accord, false);
  assert.deepEqual(change.resume, ["Dépôt du capital", "equipe", "avancer"]);
});

test("annonce : envoyée, le journal a la main ; le texte change, elle est à renvoyer", () => {
  const { avis: _avis, ...sansAvis } = TOUT;
  const base = etat(CONFORME, sansAvis);
  const annonce = preparerActe("annonce_legale", base.dossier, base.evaluation);
  const validee = { ...CONFORME, valide_annonce_legale: annonce.aValider };
  const prete = etat(validee, sansAvis);
  const definitive = preparerActe("annonce_legale", prete.dossier, prete.evaluation);
  assert.equal(definitive.version, "definitif");
  const envoyee = { ...validee, annonce_support: "Le Courrier fictif", [codeEnvoi("annonce_legale")]: definitive.empreinte };
  assert.deepEqual(etat(envoyee, sansAvis).resume, ["Publicité et dépôt", "organisme", "attendre_organisme"]);
  assert.match(etat({ ...envoyee, tribunal_ville: "Villeurbanne" }, sansAvis).suivi.libelle, /^À renvoyer/);
});

test("dépôt : il s'ouvre quand toutes les pièces sont là, et le greffe prend la main une fois la preuve ajoutée", () => {
  assert.deepEqual(etat(CONFORME, TOUT).resume, ["Publicité et dépôt", "equipe", "deposer"]);
  const { liste: _liste, ...incomplet } = TOUT;
  assert.notEqual(etat(CONFORME, incomplet).suivi.action, "deposer");
  // Une preuve sans dépôt noté, ou l'inverse, ne suffit pas.
  assert.equal(etat(CONFORME, { ...TOUT, preuve: PREUVE }).suivi.action, "deposer");
  assert.equal(etat(CONFORME, TOUT, { depots: [depot({ document_id: null })] }).suivi.action, "deposer");
  assert.deepEqual(etat(CONFORME, { ...TOUT, preuve: PREUVE }, { depots: [depot()] }).resume, ["Instruction du greffe", "organisme", "attendre_organisme"]);
});

test("une demande du greffe passe avant tout, puis il reprend la main", () => {
  const demande = { id: "r1", recue_le: "2027-02-08T09:00:00Z", objectif_le: "2027-02-10T09:00:00Z", motif: "Adresse incomplète", repondue_le: null, reponse: null };
  const pieces = { ...TOUT, preuve: PREUVE };
  const ouverte = etat(CONFORME, pieces, { depots: [depot({ regularisations: [demande] })] });
  assert.deepEqual([ouverte.suivi.priorite, ouverte.suivi.action], [1, "regulariser"]);
  const repondue = { ...demande, repondue_le: "2027-02-09T09:00:00Z", reponse: "Adresse corrigée" };
  assert.equal(etat(CONFORME, pieces, { depots: [depot({ regularisations: [repondue] })] }).suivi.action, "attendre_organisme");
});

test("un rejet oblige à déposer de nouveau, avec une nouvelle preuve", () => {
  const rejete = depot({ etat: "rejete", decide_le: "2027-02-12", motif: "Pièce illisible" });
  const { suivi, evaluation, dossier } = etat(CONFORME, { ...TOUT, preuve: PREUVE }, { depots: [rejete] });
  assert.equal(depotActif(dossier), null);
  assert.deepEqual([suivi.etape, suivi.action], ["Publicité et dépôt", "deposer"]);
  assert.notEqual(evaluation.attentes.find(({ code }) => code === "preuve_depot")?.statut, "trouvee");
});

test("livraison : le Kbis est montré au cabinet, la remise attend tout le reste", () => {
  const accepte = { depots: [depot({ etat: "accepte", decide_le: "2027-02-15" })] };
  const pieces = { ...TOUT, preuve: PREUVE };
  assert.match(etat(CONFORME, pieces, accepte).suivi.libelle, /kbis/i);
  const kbis = etat(CONFORME, { ...pieces, kbis: KBIS_CREE }, accepte);
  assert.equal(kbis.suivi.etape, "Livraison");
  assert.notEqual(kbis.suivi.action, "cloturer");
  assert.deepEqual(livraison(kbis.evaluation)?.fichiers.map(({ id }) => id), ["kbis", "signes"]);
  // La liste du cabinet reconnaît la société créée au SIREN lu sur ce Kbis : elle doit dire la même chose que la fiche.
  assert.equal(identiteSociete(kbis.dossier, kbis.evaluation).siren?.source, SOURCE_KBIS);
  const complet = { ...pieces, kbis: KBIS_CREE, enregistres: signe("Copie des statuts, greffe de Lyon") };
  const pret = etat(CONFORME, complet, accepte);
  assert.deepEqual(pret.resume, ["Livraison", "equipe", "cloturer"]);
  assert.deepEqual(livraison(pret.evaluation)?.fichiers.map(({ id }) => id), ["kbis", "enregistres", "signes"]);

  const clos = etat(CONFORME, complet, { ...accepte, clotures: [cloture()] });
  assert.deepEqual(clos.resume, ["Terminé", "personne", "termine"]);
  assert.equal(etapeActuelle(clos.dossier, clos.evaluation).terminee, true);
  assert.equal(suivre(clos.dossier, clos.evaluation, MAINTENANT).demande_le, null);
  // Rouvert, il se remet au travail.
  assert.equal(etat(CONFORME, complet, { ...accepte, clotures: [cloture({ rouverte_le: "2027-02-21T10:00:00Z", motif: "Erreur de fichier" })] }).suivi.action, "cloturer");
});

test("Kbis reçu alors qu'une pièce du début manque : la société est créée, l'étape de l'équipe ne ment pas", () => {
  const sansLettre = etat(VALIDE, { lettre: enTexte("LETTRE DE MISSION\nNon signée"), kbis: KBIS_CREE });
  assert.equal(sansLettre.suivi.etape, "Ouverture et collecte");
  assert.notEqual(livraison(sansLettre.evaluation), null);
  assert.equal(identiteSociete(sansLettre.dossier, sansLettre.evaluation).siren?.source, SOURCE_KBIS);
  assert.equal(situation({ ...sansLettre.suivi, attendu: "equipe", demandes_cabinet: 0, creee: true }).motif, "Société créée, dernières vérifications");
  // Sans Kbis accepté, rien ne l'annonce.
  const avant = etat(VALIDE, { lettre: enTexte("LETTRE DE MISSION\nNon signée") });
  assert.equal(livraison(avant.evaluation), null);
  assert.notEqual(identiteSociete(avant.dossier, avant.evaluation).siren?.source, SOURCE_KBIS);
});
