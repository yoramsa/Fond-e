import { suivre } from "../src/lib/engine/parcours";
import assert from "node:assert/strict";
import { test } from "node:test";
import { analyserTexte } from "../src/lib/engine/analyse";
import { proposerDemande, suivreElements, type Demande, type DossierSuivi, type ElementDemande } from "../src/lib/engine/demandes";
import {
  CIBLE_HORS_SUJET,
  cibleCondition,
  cibleReponseLue,
  cibleSignature,
  evaluerDossier,
  type Verification,
} from "../src/lib/engine/evaluation";
import { FORMALITES, formalite } from "../src/lib/engine/formalites";
import { lireReponse, NE_SAIT_PAS, type Information } from "../src/lib/engine/informations";
import type { TexteDocument } from "../src/lib/engine/texte";
import { CORPUS } from "./corpus";
import { enTexte, htmlEnTexte } from "./outils";

const JOUR = (n: number) => `2027-01-${String(n).padStart(2, "0")}T10:00:00Z`;
const MAINTENANT = new Date(JOUR(20));
const SASU = formalite("creation_sasu")!;

type Piece = { id: string; texte: TexteDocument | null; element?: string; type?: string };
const LETTRE: Piece = { id: "lettre", texte: { ...enTexte("Lettre de mission du cabinet Exemple"), signatureElectronique: true }, type: "lettre_mission" };
type Etat = {
  documents?: Piece[];
  informations?: Information[];
  demandes?: Demande[];
  verifications?: Partial<Verification>[];
  contact?: boolean | null;
  lien?: string | null;
  societe?: string | null;
  alertes?: DossierSuivi["alertes_courrier"];
};

function dossier(etat: Etat) {
  const verifications = (etat.verifications ?? []).map((v) => ({ document_id: null, cible: "", empreinte: null, valeur: null, ...v }));
  const suivi: DossierSuivi & { client_full_name: string } = {
    client_full_name: "Marius Fabreguettes",
    formality_type: "creation_sasu",
    contact_autorise: etat.contact === undefined ? true : etat.contact,
    informations: etat.informations ?? [],
    demandes: etat.demandes ?? [],
    liens_client: etat.lien === null ? [] : [{ created_at: JOUR(1), premier_acces: null, revoque_le: null, expire_le: etat.lien ?? JOUR(30) }],
    documents: (etat.documents ?? []).map(({ id, element }) => ({ id, element_id: element ?? null })),
    verifications,
    alertes_courrier: etat.alertes,
  };
  const evaluation = evaluerDossier(
    { formality_type: "creation_sasu", client_full_name: "Marius Fabreguettes", company_name: etat.societe ?? null, informations: suivi.informations },
    (etat.documents ?? []).map(({ id, texte, type }) => ({
      id,
      original_filename: `${id}.pdf`,
      manual_type: type ?? null,
      analyse: {
        status: texte ? "terminee" : "en_cours",
        started_at: MAINTENANT.toISOString(),
        result: texte && analyserTexte(texte, "test"),
        error_human: null,
        retryable: false,
      },
    })),
    verifications,
    "test",
    MAINTENANT
  );
  return {
    evaluation,
    proposes: proposerDemande(suivi, evaluation),
    elements: suivreElements(suivi, evaluation),
    suivi: suivre(suivi, evaluation, MAINTENANT),
  };
}

const element = (code: string, genre: ElementDemande["genre"] = "information", jour = 5): ElementDemande => ({
  id: `el-${code}-${jour}`, genre, code, libelle: code, aide: null, provisoire: true, rang: 1, created_at: JOUR(jour),
});
const demande = (elements: ElementDemande[], destinataire: Demande["destinataire"] = "client", annulee: string | null = null): Demande => ({
  id: `d-${destinataire}-${elements[0]?.id}`, destinataire, message: null, created_at: elements[0]!.created_at, annulee_le: annulee, demande_elements: elements,
});
const reponse = (code: string, valeur: string, jour = 6): Information => ({ code, valeur, origine: "client", updated_at: JOUR(jour) });
const TOUTES = SASU.informations.map(({ code, choix }) => reponse(code, choix?.[0] ?? { capital: "1000", capital_verse: "1000", siege_adresse: "3 impasse du Moulin, 13100 Aix-en-Provence", nombre_actions: "100" }[code] ?? "Exemple"));

const CNI = (expiration: string) =>
  enTexte(`RÉPUBLIQUE FRANÇAISE\nCARTE NATIONALE D'IDENTITÉ\nNom : FABREGUETTES\nPrénoms : Marius\nNationalité : FRA\nDate de naissance : 02 03 1979\nDate d'expiration : ${expiration}`);
const fictif = (nom: string) => htmlEnTexte(CORPUS.find((d) => d.nom === nom)!.html);

test("chaque étape et chaque source renvoie à un élément qui existe", () => {
  for (const { etapes, attentes, informations, informationsPour } of FORMALITES) {
    const codes = new Set(attentes.map(({ code }) => code));
    for (const code of [informationsPour, ...etapes.flatMap((e) => e.attentes)]) assert.ok(codes.has(code), code);
    const sujets = [...codes, ...informations.map(({ code }) => `info:${code}`)];
    assert.equal(new Set(sujets).size, sujets.length);
    for (const { type, choix, code } of informations) assert.equal(type === "choix", Boolean(choix), code);
  }
});

test("dossier vide : une seule demande, limitée à la première étape", () => {
  const { proposes, suivi } = dossier({});
  assert.deepEqual(proposes.filter(({ genre }) => genre === "document").map(({ code }) => code), ["lettre_mission", "identite", "siege"]);
  assert.equal(proposes.find(({ code }) => code === "lettre_mission")?.destinataire, "cabinet");
  assert.ok(proposes.every(({ provisoire }) => provisoire), "aucune règle n'est encore validée");
  assert.ok(proposes.every(({ enPlus }) => !enPlus));
  assert.equal(proposes.find(({ code }) => code === "tva")?.destinataire, "cabinet");
  assert.equal(proposes.find(({ code }) => code === "capital")?.destinataire, "client");
  assert.deepEqual([suivi.attendu, suivi.action, suivi.etape], ["equipe", "demander", "Ouverture et collecte"]);
});

test("sans autorisation du cabinet, tout passe par lui", () => {
  for (const contact of [false, null]) {
    assert.ok(dossier({ contact }).proposes.every(({ destinataire }) => destinataire === "cabinet"));
  }
});

test("rien n'est demandé si une pièce ou l'ouverture du dossier donne déjà la réponse", () => {
  const codes = dossier({ societe: "Atelier", documents: [{ id: "f", texte: fictif("C-eau") }] }).proposes.map(({ code }) => code);
  for (const connu of ["denomination", "siege_adresse", "siege"]) assert.ok(!codes.includes(connu), connu);
  const redige = dossier({ documents: [{ id: "s", texte: fictif("C-statuts") }] });
  assert.ok(!redige.proposes.some(({ genre }) => genre === "information"), "statuts déjà rédigés");
});

test("demande en cours : rien n'est demandé deux fois, et le lien doit exister", () => {
  const tous = dossier({}).proposes;
  const demandes = (["client", "cabinet"] as const).map((d) =>
    demande(tous.filter(({ destinataire }) => destinataire === d).map(({ code, genre }) => element(code, genre)), d)
  );
  const sansLien = dossier({ demandes, lien: null });
  assert.deepEqual(sansLien.proposes, []);
  assert.equal(sansLien.suivi.action, "transmettre");
  assert.equal(dossier({ demandes, lien: JOUR(10) }).suivi.action, "transmettre", "lien expiré");
  const avecLien = dossier({ demandes });
  assert.deepEqual([avecLien.suivi.attendu, avecLien.suivi.demandes_cabinet], ["client", 5]);
  // Autorisation retirée : la demande revient au cabinet.
  const retiree = dossier({ demandes, contact: false });
  assert.equal(retiree.suivi.action, "demander");
  assert.ok(retiree.proposes.length > 0 && retiree.proposes.every(({ destinataire }) => destinataire === "cabinet"));
  // Demande annulée : tout est de nouveau à demander.
  assert.equal(dossier({ demandes: demandes.map((d) => ({ ...d, annulee_le: JOUR(6) })) }).proposes.length, tous.length);
});

test("pièce reçue : l'élément passe de reçu à accepté ; une pièce expirée revient à l'équipe", () => {
  const demandes = [demande([element("identite", "document")])];
  const etat = (texte: TexteDocument | null) => dossier({ demandes, documents: [{ id: "cni", texte, element: "el-identite-5" }] });
  assert.equal(etat(null).elements[0]!.etat, "recu");
  assert.equal(etat(null).suivi.action, "lire");
  assert.equal(etat(CNI("01 03 2030")).elements[0]!.etat, "accepte");
  const expiree = etat(CNI("01 03 2026"));
  assert.equal(expiree.elements[0]!.etat, "recu", "le client n'est pas relancé automatiquement");
  assert.match(expiree.proposes.find(({ code }) => code === "identite")?.motif ?? "", /Expirée/);
  // Redemandée puis remplacée : l'ancienne pièce ne réclame plus rien.
  const remplacee = dossier({
    informations: TOUTES.filter(({ code }) => code !== "siege_adresse"),
    demandes: [...demandes, demande([element("identite", "document", 8)])],
    documents: [
      { id: "cni", texte: CNI("01 03 2026"), element: "el-identite-5" },
      { id: "cni2", texte: CNI("01 03 2030"), element: "el-identite-8" },
      { id: "eau", texte: fictif("C-eau") },
    ],
  });
  assert.equal(remplacee.elements.length, 1);
  assert.equal(remplacee.elements[0]!.etat, "accepte");
  assert.notEqual(remplacee.suivi.action, "verifier");
});

test("une réponse contredite par une pièce est la priorité de l'équipe", () => {
  const { suivi, evaluation } = dossier({
    documents: [{ id: "s", texte: fictif("C-statuts") }],
    informations: [reponse("capital", "77 000 €")],
  });
  assert.equal(evaluation.comparaisons.find(({ regle, statut }) => regle.id === "CMP-CAPITAL" && statut === "ecart")?.elements[1]!.origine, "Réponse du client");
  assert.deepEqual([suivi.attendu, suivi.priorite, suivi.action], ["equipe", 1, "trancher"]);
});

test("les réponses incertaines et les questions libres remontent à l'équipe", () => {
  const base = { documents: [LETTRE, { id: "cni", texte: CNI("01 03 2030") }, { id: "eau", texte: fictif("C-eau") }] };
  const connues = TOUTES.map((i) => (i.code === "president" ? reponse("president", "L'associé unique lui-même") : i.code === "siege_adresse" ? null : i)).filter((i) => i !== null);
  const incertain = dossier({ ...base, informations: connues.map((i) => (i.code === "capital" ? reponse("capital", NE_SAIT_PAS) : i)) });
  assert.deepEqual([incertain.suivi.action, incertain.suivi.nombre], ["verifier", 1]);
  const reposee = incertain.proposes.find(({ code }) => code === "capital");
  assert.deepEqual([reposee?.destinataire, reposee?.enPlus], ["cabinet", true]);
  const libre = { ...base, informations: [...connues, reponse("question:1", "Oui, en mars")] };
  assert.equal(dossier(libre).suivi.action, "verifier");
  const lue = [{ cible: cibleReponseLue("question:1"), empreinte: JOUR(6) }];
  const suite = dossier({ ...libre, verifications: lue });
  assert.deepEqual([suite.suivi.action, suite.suivi.nombre], ["decider", 1], "reste : l'activité est-elle réglementée ?");
  const tranche = dossier({ ...libre, verifications: [...lue, { cible: cibleCondition("activite"), valeur: "non" }] });
  assert.deepEqual([tranche.suivi.action, tranche.suivi.etape], ["avancer", "Audit et rédaction"]);
  assert.match(tranche.suivi.libelle, /projet de statuts/);
});

test("une réponse règle une condition sans la deviner", () => {
  const statut = (informations: Information[], code: string) => dossier({ informations }).evaluation.attentes.find((a) => a.code === code)?.statut;
  assert.equal(statut([reponse("president", "Une société")], "president_societe"), "a_fournir");
  assert.equal(statut([reponse("president", NE_SAIT_PAS)], "president_societe"), "a_determiner");
  assert.equal(statut([reponse("apports", "De l'argent seulement")], "apports"), "sans_objet");
  assert.equal(statut([reponse("apports", "Des biens, avec ou sans argent")], "apports"), "a_determiner");
});

test("document hors sujet : signalé à l'équipe, puis écarté par une personne", () => {
  const documents = [{ id: "x", texte: enTexte("Recette de la tarte aux pommes") }];
  assert.equal(dossier({ documents }).suivi.action, "verifier");
  assert.equal(dossier({ documents, verifications: [{ document_id: "x", cible: CIBLE_HORS_SUJET }] }).suivi.action, "demander");
});

test("après les statuts, la suite avance sans réclamer un document trop tôt", () => {
  const { proposes, suivi } = dossier({
    documents: [LETTRE, { id: "s", texte: fictif("C-statuts") }, { id: "cni", texte: CNI("01 03 2030") }, { id: "eau", texte: fictif("C-eau") }],
    verifications: [{ document_id: "s", cible: cibleSignature("statuts"), valeur: "non" }, { cible: cibleCondition("activite"), valeur: "non" }, { cible: cibleCondition("apports"), valeur: "non" }],
  });
  assert.equal(suivi.etape, "Dépôt du capital");
  assert.deepEqual(proposes.map(({ code, enPlus }) => [code, enPlus]), [["depot_fonds", true]]);
});

test("une réponse mal formée est refusée, jamais devinée", () => {
  const de = (code: string) => SASU.informations.find((i) => i.code === code)!;
  assert.deepEqual(lireReponse(de("capital"), "beaucoup"), { erreur: "Indiquez un montant en euros, par exemple 1 000." });
  assert.ok("valeur" in lireReponse(de("capital"), "1500"));
  assert.ok("erreur" in lireReponse(de("cloture"), "31/02/2027"));
  assert.ok("erreur" in lireReponse(de("president"), "Mon voisin"));
  assert.deepEqual(lireReponse(de("capital"), NE_SAIT_PAS), { valeur: NE_SAIT_PAS });
  assert.ok("erreur" in lireReponse(null, "  "));
});

test("un e-mail refusé remonte à l'équipe, et disparaît une fois réglé", () => {
  const alerte = { id: "a", destinataire: "client" as const, genre: "adresse_refusee" as const, reglee_le: null };
  const { suivi } = dossier({ alertes: [alerte] });
  assert.deepEqual([suivi.attendu, suivi.action, suivi.libelle], ["equipe", "joindre", "Adresse e-mail du client refusée"]);
  assert.notEqual(dossier({ alertes: [{ ...alerte, reglee_le: JOUR(2) }] }).suivi.action, "joindre");
});
