import assert from "node:assert/strict";
import { test } from "node:test";
import { suivre } from "../src/lib/engine/demandes";
import { evaluerDossier } from "../src/lib/engine/evaluation";
import { aRevoirLe } from "../src/lib/engine/revision";
import type { TexteDocument } from "../src/lib/engine/texte";
import { CLIENT, monter } from "./dossier-type";
import { enTexte } from "./outils";

const cni = (expiration: string) => enTexte(`RÉPUBLIQUE FRANÇAISE\nCARTE NATIONALE D'IDENTITÉ\nNom : FABREGUETTES\nPrénoms : Marius\nNationalité : FRA\nDate de naissance : 02 03 1979\nLieu de naissance : NANTES\nDate d'expiration : ${expiration}`);
const facture = (date: string) => enTexte(`EAU DU RHÔNE\nFacture d'eau\nDate de facture : ${date}\nM. Marius FABREGUETTES\n14 avenue Jean Jaurès\n69007 Lyon\nAdresse de consommation : 14 avenue Jean Jaurès 69007 Lyon`);

/** Compare, jour après jour pendant 400 jours, le résumé gardé et celui qu'un calcul neuf donnerait. */
function verifier(plus: Record<string, TexteDocument>, lien?: string) {
  const { dossier: base } = monter(CLIENT, "non", plus);
  const dossier = {
    ...base,
    liens_client: lien ? [{ id: "l", revoque_le: null, expire_le: lien, premier_acces: null }] : [],
  } as unknown as Parameters<typeof suivre>[0] & typeof base;
  const calculer = (jour: string) => {
    const midi = new Date(`${jour}T11:00:00Z`);
    const evaluation = evaluerDossier(dossier, dossier.documents, dossier.verifications, "test", midi);
    const { depuis: _, ...suivi } = suivre(dossier, evaluation, midi) as ReturnType<typeof suivre> & { depuis?: unknown };
    const etats = evaluation.documents.map(({ pieces }) => pieces.map(({ controles }) => controles.map(({ statut }) => statut)));
    return { texte: JSON.stringify([suivi, etats, evaluation.attentes.map(({ statut }) => statut)]), evaluation };
  };
  let garde = "";
  let revoir = "";
  let calculs = 0;
  let changements = 0;
  for (let i = 0; i < 400; i += 1) {
    const jour = new Date(Date.UTC(2027, 0, 20 + i)).toISOString().slice(0, 10);
    const { texte, evaluation } = calculer(jour);
    if (!revoir || jour >= revoir) {
      if (garde && garde !== texte) changements += 1;
      garde = texte;
      revoir = aRevoirLe(dossier, evaluation, jour);
      calculs += 1;
    }
    assert.equal(garde, texte, `Résumé dépassé le ${jour}`);
  }
  return { calculs, changements };
}

test("sans réponse : seule une demande vraiment envoyée fait courir le délai", () => {
  const { dossier, evaluation } = monter({ ...CLIENT, capital: "" });
  const element = (id: string, code: string, created_at: string) => ({
    id, genre: "question" as const, code: `question:${code}`, libelle: "Question ?", aide: null, provisoire: false, rang: 0, created_at,
  });
  const demande = (destinataire: "client" | "cabinet", created_at: string, id = "a") => ({
    id, destinataire, message: null, created_at, annulee_le: null as string | null, demande_elements: [element(id, id, created_at)],
  });
  const lien = { created_at: "2027-01-10T08:00:00Z", expire_le: "2027-02-10T08:00:00Z", revoque_le: null, premier_acces: null };
  const depuis = (plus: object) => suivre({ ...dossier, ...plus } as unknown as Parameters<typeof suivre>[0], evaluation).demande_le;
  const jour = "2027-01-05T08:00:00Z";
  assert.equal(depuis({}), null, "rien de demandé");
  assert.equal(depuis({ demandes: [demande("cabinet", jour)] }), "2027-01-05T08:00:00.000Z");
  assert.equal(depuis({ demandes: [demande("client", jour)] }), null, "aucun lien : le client n'a rien reçu");
  assert.equal(depuis({ demandes: [demande("client", jour)], liens_client: [lien] }), "2027-01-10T08:00:00.000Z", "à partir du lien");
  assert.equal(depuis({ demandes: [demande("client", jour)], liens_client: [lien], contact_autorise: false }), null, "contact non autorisé");
  assert.equal(depuis({ demandes: [{ ...demande("cabinet", jour), annulee_le: jour }] }), null, "demande annulée");
  const repondue = [{ code: "question:a", valeur: "Oui", origine: "cabinet", updated_at: "2027-01-06T08:00:00Z" }];
  assert.equal(depuis({ demandes: [demande("cabinet", jour)], informations: repondue }), null, "réponse reçue");
  assert.equal(depuis({ demandes: [demande("cabinet", jour), demande("cabinet", "2027-01-08T08:00:00Z", "b")], informations: repondue }), "2027-01-08T08:00:00.000Z", "la seconde seule attend");
});

test("un résumé gardé reste exact jusqu'au jour prévu, et se refait rarement", () => {
  const { calculs, changements } = verifier({});
  assert.ok(changements >= 1, "La facture finit par être trop ancienne.");
  assert.ok(calculs < 30, `${calculs} calculs en 400 jours`);
});

test("expiration, fins de mois, prolongation de la carte et fin du lien sont prévues", () => {
  for (const date of ["29/11/2026", "30/11/2026", "28/02/2027", "31/01/2027", "15/12/2026", "31/12/2026", "30/06/2027", "31/08/2027"]) verifier({ eau: facture(date) });
  for (const date of ["10 02 2027", "20 03 2022", "28 02 2023"]) assert.ok(verifier({ cni: cni(date) }).changements >= 1, date);
  verifier({}, "2027-02-19T15:30:00Z");
});
