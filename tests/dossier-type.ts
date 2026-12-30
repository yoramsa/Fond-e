import { suivre } from "../src/lib/engine/parcours";
import { analyserTexte } from "../src/lib/engine/analyse";
import type { Instruction } from "../src/lib/engine/depot";
import { type DossierSuivi } from "../src/lib/engine/demandes";
import { cibleCondition, evaluerDossier, type DocumentBrut } from "../src/lib/engine/evaluation";
import { APPORTS, PRESIDENT, REMUNERATION } from "../src/lib/engine/formalites";
import { preparerStatuts, type ProjetStatuts } from "../src/lib/engine/statuts/preparer";
import type { TexteDocument } from "../src/lib/engine/texte";
import { enTexte } from "./outils";

/** Un dossier fictif complet, évalué comme en ligne. */
export const MAINTENANT = new Date("2027-01-20T10:00:00Z");
export const CNI = enTexte("RÉPUBLIQUE FRANÇAISE\nCARTE NATIONALE D'IDENTITÉ\nNom : FABREGUETTES\nPrénoms : Marius\nNationalité : FRA\nDate de naissance : 02 03 1979\nLieu de naissance : NANTES\nDate d'expiration : 01 03 2031");
const FACTURE = enTexte("EAU DU RHÔNE\nFacture d'eau\nDate de facture : 05/01/2027\nM. Marius FABREGUETTES\n14 avenue Jean Jaurès\n69007 Lyon\nAdresse de consommation : 14 avenue Jean Jaurès 69007 Lyon");

export const CLIENT: Record<string, string> = {
  denomination: "Atelier Boréal", activite: "Fabrication de meubles", siege_occupation: "Au domicile du président",
  siege_adresse: "14 avenue Jean Jaurès 69007 Lyon", capital: "2 500 €", capital_verse: "1 250 €", nombre_actions: "250",
  apports: APPORTS.argent, president: PRESIDENT.moi, pere: "Jean Fabreguettes", mere: "Anne Roux", situation_matrimoniale: "Célibataire",
  cloture: "31/12/2027", regime_fiscal: "Impôt sur les sociétés", tva: "Réel normal", remuneration: REMUNERATION.non,
};
export const EQUIPE: Record<string, string> = {
  objet_social: "La fabrication et la vente de meubles", tribunal_ville: "Lyon", associe_civilite: "Monsieur",
  associe_lieu: "Nantes", associe_nationalite: "française", associe_adresse: "14 avenue Jean Jaurès 69007 Lyon",
  mandat_president: "3", mandataire: "Marius Fabreguettes", actes_accomplis: "Néant",
};
export const KBIS = enTexte("Greffe du Tribunal de commerce de Nantes\nExtrait Kbis\nEXTRAIT D'IMMATRICULATION PRINCIPALE AU REGISTRE DU COMMERCE ET DES SOCIÉTÉS\nImmatriculation au RCS, numéro : 732 829 320 R.C.S. Nantes\nDénomination ou raison sociale : HOLDING DU PORT\nForme juridique : Société à responsabilité limitée\nCapital social : 10 000 €\nAdresse du siège : 3 quai de la Fosse 44000 Nantes");
export const PRESIDENTE = {
  president: PRESIDENT.societe, associe_nom: "Marius Fabreguettes", associe_naissance: "02/03/1979",
  presidente_nom: "HOLDING DU PORT", presidente_forme: "société à responsabilité limitée", presidente_capital: "10 000 €",
  presidente_siege: "3 quai de la Fosse 44000 Nantes", presidente_rcs: "Nantes", presidente_siren: "732 829 320",
  presidente_representant: "Claire Vasseur", presidente_qualite: "gérante",
};
export const AUTRE = {
  president: PRESIDENT.autre, associe_civilite: "Madame", associe_nom: "Lucie Marchand", associe_naissance: "14/07/1985",
  president_civilite: "Monsieur", president_nom: "Marius Fabreguettes", president_naissance: "02/03/1979",
  president_lieu: "Nantes", president_nationalite: "française", president_adresse: "14 avenue Jean Jaurès 69007 Lyon",
};

const MAIN: Record<string, string> = { lettre: "lettre_mission", preuve: "preuve_depot", enregistres: "statuts_enregistres" };
/** Une pièce sans règle de lecture : une personne a dit ce que c'est. */
const LETTRE: TexteDocument = { ...enTexte("LETTRE DE MISSION\nEntre le cabinet Exemple et M. Marius Fabreguettes"), signatureElectronique: true };

export function monter(reponses: Record<string, string>, nomination: "oui" | "non" | null = "non", plus: Record<string, TexteDocument> = {}, instruction: Instruction = {}) {
  const documents = Object.entries({ cni: CNI, eau: FACTURE, lettre: LETTRE, ...plus }).map(([id, texte]): DocumentBrut & { element_id: null } => ({
    id, original_filename: `${id}.pdf`, manual_type: MAIN[id] ?? null, element_id: null,
    analyse: { status: "terminee", started_at: MAINTENANT.toISOString(), result: analyserTexte(texte, "test"), error_human: null, retryable: false },
  }));
  const dossier = {
    formality_type: "creation_sasu", client_full_name: "Marius Fabreguettes", company_name: "Atelier Boréal", contact_autorise: true,
    informations: Object.entries(reponses).map(([code, valeur]) => ({ code, valeur, origine: "equipe" as const, updated_at: MAINTENANT.toISOString() })),
    demandes: [], liens_client: [], documents, ...instruction,
    verifications: Object.entries({ nomination, activite: "non", beneficiaires: "non", justificatif_beneficiaires: "non" }).flatMap(([code, valeur]) =>
      valeur ? [{ document_id: null, cible: cibleCondition(code), empreinte: null, valeur }] : []
    ),
  } satisfies DossierSuivi & Record<string, unknown>;
  const evaluation = evaluerDossier(dossier, documents, dossier.verifications, "test", MAINTENANT);
  return { dossier, evaluation, projet: preparerStatuts(dossier, evaluation), suivi: suivre(dossier, evaluation, MAINTENANT) };
}
export const lignes = (projet: Pick<ProjetStatuts, "paragraphes">) => projet.paragraphes.map(({ fragments }) => fragments.map(({ texte }) => texte).join(""));
export const manque = (projet: Pick<ProjetStatuts, "manquantes">) => projet.manquantes.map(({ saisie }) => ("code" in saisie ? saisie.code : saisie.cible));
