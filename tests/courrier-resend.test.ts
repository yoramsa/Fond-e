import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, test } from "node:test";
import { composer, composerCode, type Envoi } from "../supabase/functions/courrier/message";
import { resend } from "../supabase/functions/courrier/resend";

const SECRET = `whsec_${Buffer.from("un-secret-invente-pour-les-essais").toString("base64")}`;
const ID = "0b6f3f2e-6a0a-4b52-9d2c-0f3f8f1f2a11";
const COURRIEL = {
  id: ID, destinataire: "test@exemple.fr", expediteur: { nom: 'Légalgo, pour le compte de "Dupont" <x>', adresse: "notification@exemple.fr" },
  repondreA: null, sujet: "Objet", texte: "Texte", html: "<p>Texte</p>",
};
const prestataire = resend({ cle: "cle-inventee", secretEvenements: SECRET });
const vraiFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = vraiFetch;
});

let demande: { adresse: string; options: RequestInit } | null = null;
const repondre = (statut: number, corps: unknown) => {
  globalThis.fetch = (async (adresse: string, options: RequestInit) => {
    demande = { adresse, options };
    return new Response(typeof corps === "string" ? corps : JSON.stringify(corps), { status: statut });
  }) as typeof fetch;
};
const envoyer = () => prestataire.envoyer(COURRIEL, AbortSignal.timeout(1000));

test("Resend : la demande porte la clé d'idempotence, un seul expéditeur, aucune pièce jointe", async () => {
  repondre(200, { id: "re-1" });
  assert.deepEqual(await envoyer(), { issue: "acceptee", reference: "re-1" });
  assert.equal(demande!.adresse, "https://api.resend.com/emails");
  assert.equal((demande!.options.headers as Record<string, string>)["Idempotency-Key"], ID);
  const corps = JSON.parse(demande!.options.body as string);
  assert.equal(corps.from, '"Légalgo, pour le compte de Dupont x" <notification@exemple.fr>');
  assert.deepEqual(Object.keys(corps).sort(), ["from", "html", "subject", "tags", "text", "to"]);
});

test("Resend : chaque réponse a une seule suite, et le doute n'est jamais pris pour un refus", async () => {
  const cas: [number, unknown, unknown][] = [
    [409, { name: "concurrent_idempotent_requests" }, { issue: "inconnue" }],
    [409, { name: "invalid_idempotent_request" }, { issue: "inconnue" }],
    [500, { name: "internal_server_error" }, { issue: "inconnue" }],
    [503, "<html>", { issue: "inconnue" }],
    [429, { name: "rate_limit_exceeded" }, { issue: "reportee", motif: "trop_d_envois" }],
    [429, { name: "daily_quota_exceeded" }, { issue: "reportee", motif: "quota_epuise" }],
    [429, { name: "monthly_quota_exceeded" }, { issue: "reportee", motif: "quota_epuise" }],
    [401, { name: "missing_api_key" }, { issue: "reportee", motif: "acces_refuse" }],
    [403, { name: "validation_error" }, { issue: "reportee", motif: "acces_refuse" }],
    [422, { name: "validation_error", message: "Invalid `to` field. secret@exemple.fr" }, { issue: "refusee", motif: "adresse_invalide" }],
    [422, { name: "invalid_from_address", message: "Invalid `from` field." }, { issue: "refusee", motif: "refus_prestataire" }],
  ];
  for (const [statut, corps, attendu] of cas) {
    repondre(statut, corps);
    assert.deepEqual(await envoyer(), attendu, `${statut} ${JSON.stringify(corps)}`);
  }
  globalThis.fetch = (() => Promise.reject(new Error("coupure"))) as typeof fetch;
  assert.deepEqual(await envoyer(), { issue: "inconnue" });
});

const signer = (corps: string, { id = "msg_1", heure = Math.floor(Date.now() / 1000), secret = SECRET, avant = "" } = {}) => {
  const signature = createHmac("sha256", Buffer.from(secret.slice(6), "base64")).update(`${id}.${heure}.${corps}`).digest("base64");
  return new Headers({ "svix-id": id, "svix-timestamp": String(heure), "svix-signature": `${avant}v1,${signature}` });
};
const evenement = (type: string, data = {}) => JSON.stringify({ type, created_at: "2027-01-05T10:00:00.000Z", data: { email_id: "re-1", tags: { communication: ID }, ...data } });

test("Resend : seuls les appels bien signés et récents sont lus", async () => {
  const corps = evenement("email.delivered");
  const lire = (entetes: Headers, texte = corps) => prestataire.lireEvenements(entetes, texte);
  assert.deepEqual(await lire(signer(corps)), [
    { evenement_id: "msg_1", communication_id: ID, reference: "re-1", type: "remise", motif: null, survenu_le: "2027-01-05T10:00:00.000Z" },
  ]);
  assert.equal((await lire(signer(corps, { avant: "v1,AAAA v1,pas*du*base64 v2,xx " })))?.length, 1, "changement de secret : une bonne signature suffit");
  assert.equal(await lire(signer(corps), corps.replace("delivered", "bounced")), null, "corps modifié");
  assert.equal(await lire(signer(corps, { heure: Math.floor(Date.now() / 1000) - 900 })), null, "trop ancien");
  assert.equal(await lire(signer(corps, { secret: `whsec_${Buffer.from("autre").toString("base64")}` })), null, "autre secret");
  assert.equal(await lire(new Headers()), null, "sans signature");
});

test("Resend : événements traduits, ceux d'un autre projet ignorés", async () => {
  const lire = async (corps: string) => (await prestataire.lireEvenements(signer(corps), corps))!.map(({ type, motif }) => [type, motif]);
  assert.deepEqual(await lire(evenement("email.sent")), [["acceptee", null]]);
  assert.deepEqual(await lire(evenement("email.bounced", { bounce: { type: "Permanent" } })), [["refusee", "adresse_refusee"]]);
  assert.deepEqual(await lire(evenement("email.bounced", { bounce: { type: "Transient" } })), [["refusee", "boite_indisponible"]]);
  assert.deepEqual(await lire(evenement("email.suppressed")), [["refusee", "adresse_refusee"]]);
  assert.deepEqual(await lire(evenement("email.failed")), [["refusee", "refus_prestataire"]]);
  assert.deepEqual(await lire(evenement("email.complained")), [["plainte", null]]);
  assert.deepEqual(await lire(evenement("email.delivery_delayed")), [["retardee", null]]);
  assert.deepEqual(await lire(evenement("email.opened")), []);
  assert.deepEqual(await lire(evenement("domain.updated")), []);
  assert.deepEqual(await lire(evenement("email.delivered", { tags: undefined })), []);
});

test("Resend : aucune adresse de service inattendue", () => {
  assert.throws(() => resend({ cle: "x", secretEvenements: SECRET, adresse: "https://exemple.fr" }));
});

test("Mode essai : le message le dit dans l'objet et en tête, jamais autrement", () => {
  const envoi: Envoi = {
    id: ID, essai: 1, test: true, genre: "demande", destinataire: "client", adresse: "test@exemple.fr", prenom: "Nour", cabinet: "Cabinet", jeton: "a".repeat(64),
    dossiers: [{ id: ID, ref: "LG-1", nom: "Essai", formalite: "SASU", elements: ["Pièce d'identité"] }],
  };
  const essai = composer(envoi, "https://exemple.fr");
  assert.match(essai.sujet, /^\[ESSAI\] /);
  assert.match(essai.texte, /^Message d'essai/);
  assert.match(essai.html, /Message d'essai/);
  const normal = composer({ ...envoi, test: false }, "https://exemple.fr");
  assert.doesNotMatch(normal.sujet + normal.texte + normal.html, /essai de Légalgo|\[ESSAI\]/);
});

test("Code du client : ni dans l'objet, ni lien, et les noms ne deviennent jamais du HTML", () => {
  const { sujet, texte, html } = composerCode({ id: ID, test: true, adresse: "test@exemple.fr", prenom: "<b>Inès", cabinet: "Dupont\r\nBcc: x", code: "012345" });
  assert.equal(sujet, "[ESSAI] Votre code pour ouvrir votre formalité");
  assert.match(texte, /^012 345$/m);
  assert.match(html, />012 345</);
  assert.doesNotMatch(texte + html, /https?:|href|<b>Inès<|\nBcc/);
});
