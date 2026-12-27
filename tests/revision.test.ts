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
