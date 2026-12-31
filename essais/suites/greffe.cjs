// Dépôt, greffe et clôture : qui peut les noter, dans quel ordre, et ce qu'un dossier clos refuse. Par l'API directe.
const crypto = require("crypto");
const { donnerCode } = require("../second-code.cjs");
const { createClient } = require("@supabase/supabase-js");
const { url, key, pw, CLE } = require("../outils.cjs");
let bad = 0,
  n = 0;
const ok = (l, p, x) => {
  n++;
  if (!p) bad++;
  console.log(p ? "PASS" : "FAIL", l, p ? "" : JSON.stringify(x)?.slice(0, 400));
};
const co = async (e) => {
  const c = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signInWithPassword({ email: e + "@legalgo-test.local", password: pw });
  if (error) throw error;
  await donnerCode(c, pw);
  c.uid = data.user.id;
  return c;
};
const interdit = (r) => ["42501", "PGRST202"].includes(r.error?.code) || r.status === 401;
const dit = (r, phrase) => r.error?.code === "P0001" && r.error.message.includes(phrase);
const vide = (r) => !!r.error || (r.data ?? []).length === 0;
const TABLES = ["depots", "regularisations", "clotures", "versions_textes", "decisions_textes"];
const signer = (utilisateur, operation, contenu) => {
  const p_ordre = JSON.stringify({ ...contenu, operation, utilisateur, emis_le: Math.floor(Date.now() / 1000) });
  return { p_ordre, p_signature: crypto.createHmac("sha256", CLE).update(p_ordre).digest("hex") };
};
(async () => {
  const [cab, autre, lea, adm] = await Promise.all(
    ["test.cabinet.epsilon", "test.cabinet.gamma", "test.equipe.lea", "test.cabinet.alpha"].map(co),
  );
  const anon = createClient(url, key, { auth: { persistSession: false } });
  const { cabinet_id } = (await cab.from("cabinet_members").select("cabinet_id").eq("user_id", cab.uid).single()).data;
  const id = crypto.randomUUID();
  const cree = await cab.from("dossiers").insert({
    id, cabinet_id, formality_type: "creation_sasu", client_full_name: "Essai Greffe", client_email: "client@exemple.fr", created_by: cab.uid, contact_autorise: true,
  });
  if (cree.error) throw cree.error;
  const document = async () => {
    const chemin = `${cabinet_id}/${id}/${crypto.randomUUID()}-preuve.pdf`;
    const mis = await cab.storage.from("documents").upload(chemin, new Blob(["%PDF-1.4 x"], { type: "application/pdf" }), { contentType: "application/pdf" });
    if (mis.error) throw mis.error;
    const r = await cab.from("documents").insert({ dossier_id: id, cabinet_id, storage_path: chemin, original_filename: "preuve.pdf", uploaded_by: cab.uid }).select("id").single();
    if (r.error) throw r.error;
    return r.data.id;
  };
  const [preuve1, preuve2] = [await document(), await document()];
  const jour = (decalage = 0) => new Date(Date.now() + decalage * 86400000).toISOString().slice(0, 10);
  const depot = crypto.randomUUID();
  const leDepot = { p_id: depot, p_dossier_id: id, p_reference: "J001", p_depose_le: jour(-2), p_document_id: preuve1 };

  // Personne d'autre que l'équipe.
  for (const [qui, c] of [["cabinet", cab], ["autre cabinet", autre], ["administration", adm], ["visiteur", anon]]) {
    ok(qui + " : ne note pas un dépôt", interdit(await c.rpc("noter_depot", leDepot)));
    ok(qui + " : ne rouvre pas un dossier", interdit(await c.rpc("rouvrir_dossier", { p_dossier_id: id, p_motif: "x" })));
    ok(qui + " : même un ordre signé ne lui permet pas de clore", interdit(await c.rpc("cloturer_dossier", signer(c.uid ?? null, "cloturer", { dossier_id: id, documents: [preuve1], revision: 0 }))));
  }

  // L'équipe, dans l'ordre.
  ok("dépôt : jamais dans le futur", dit(await lea.rpc("noter_depot", { ...leDepot, p_depose_le: jour(3) }), "futur"));
  const ailleurs = (await autre.from("documents").select("id").limit(1).single()).data.id;
  ok("dépôt : la preuve d'un autre dossier est refusée", dit(await lea.rpc("noter_depot", { ...leDepot, p_document_id: ailleurs }), "preuve"));
  const note = await lea.rpc("noter_depot", leDepot);
  ok("dépôt : noté par l'équipe", !note.error, note);
  await lea.rpc("noter_depot", leDepot);
  ok("dépôt : un double clic n'en crée qu'un", (await lea.from("depots").select("id").eq("dossier_id", id)).data.length === 1);
  ok("dépôt : un seul à la fois", dit(await lea.rpc("noter_depot", { ...leDepot, p_id: crypto.randomUUID(), p_document_id: preuve2 }), "déjà en cours"));

  const demande = crypto.randomUUID();
  const laDemande = { p_id: demande, p_depot_id: depot, p_recue_le: new Date(Date.now() - 3600000).toISOString(), p_motif: "Adresse incomplète" };
  ok("cabinet : ne note pas une demande du greffe", interdit(await cab.rpc("noter_regularisation", laDemande)));
  ok("greffe : pas de demande avant le dépôt", dit(await lea.rpc("noter_regularisation", { ...laDemande, p_recue_le: "2020-01-01T00:00:00Z" }), "après le dépôt"));
  ok("greffe : sa demande est notée", !(await lea.rpc("noter_regularisation", laDemande)).error);
  const r = (await lea.from("regularisations").select("*").eq("id", demande).single()).data;
  ok("greffe : l'objectif est à 48 heures", new Date(r.objectif_le) - new Date(r.recue_le) === 48 * 3600000, r);
  ok("greffe : pas d'acceptation tant qu'une demande attend", dit(await lea.rpc("decider_depot", { p_id: depot, p_etat: "accepte", p_decide_le: jour() }), "attend encore"));
  ok("cabinet : ne répond pas au greffe", interdit(await cab.rpc("repondre_regularisation", { p_id: demande, p_reponse: "x" })));
  ok("greffe : une réponse vide est refusée", dit(await lea.rpc("repondre_regularisation", { p_id: demande, p_reponse: "  " }), "répondu"));
  ok("greffe : la réponse est notée", !(await lea.rpc("repondre_regularisation", { p_id: demande, p_reponse: "Fait" })).error);
  ok("greffe : pas de rejet sans motif", dit(await lea.rpc("decider_depot", { p_id: depot, p_etat: "rejete", p_decide_le: jour() }), "motif"));
  ok("cabinet : ne décide pas pour le greffe", interdit(await cab.rpc("decider_depot", { p_id: depot, p_etat: "accepte", p_decide_le: jour() })));
  ok("greffe : le rejet est noté", !(await lea.rpc("decider_depot", { p_id: depot, p_etat: "rejete", p_decide_le: jour(), p_motif: "Illisible" })).error);
  ok("greffe : une décision ne se change pas", dit(await lea.rpc("decider_depot", { p_id: depot, p_etat: "accepte", p_decide_le: jour() }), "déjà notée"));
  const depot2 = crypto.randomUUID();
  ok("nouveau dépôt : une ancienne preuve ne sert pas deux fois", dit(await lea.rpc("noter_depot", { ...leDepot, p_id: depot2 }), "preuve"));
  ok("nouveau dépôt : noté avec sa preuve", !(await lea.rpc("noter_depot", { ...leDepot, p_id: depot2, p_document_id: preuve2 })).error);

  // Garder une version : un texte signé par le serveur, une seule fois.
  const texte = { dossier_id: id, code: "statuts", empreinte: "a".repeat(16), texte: "Texte de l'essai" };
  ok("version : refusée au cabinet", interdit(await cab.rpc("garder_version", signer(cab.uid, "garder_version", texte))));
  const v1 = await lea.rpc("garder_version", signer(lea.uid, "garder_version", texte));
  const v2 = await lea.rpc("garder_version", signer(lea.uid, "garder_version", texte));
  ok("version : le même texte n'est gardé qu'une fois", v1.data === 1 && v2.data === 1, [v1, v2]);
  const faux = signer(lea.uid, "garder_version", { ...texte, empreinte: "b".repeat(16) });
  ok("version : un texte changé après la signature est refusé", !!(await lea.rpc("garder_version", { ...faux, p_ordre: faux.p_ordre.replace("Texte", "Autre") })).error);

  // Lecture et écriture directes.
  const lus = await Promise.all(TABLES.map((t) => cab.from(t).select("*").eq("dossier_id", id)));
  ok("cabinet : suit ses propres dépôts", lus[0].data?.length === 2, lus[0]);
  for (const [qui, c] of [["autre cabinet", autre], ["visiteur", anon]])
    ok(qui + " : ne voit rien de ce dossier", (await Promise.all(TABLES.map((t) => c.from(t).select("*").eq("dossier_id", id)))).every(vide));
  for (const [qui, c] of [["cabinet", cab], ["équipe", lea]]) {
    const essais = await Promise.all([
      c.from("depots").insert({ id: crypto.randomUUID(), dossier_id: id, cabinet_id, reference: "x", depose_le: jour(), document_id: preuve1 }),
      c.from("clotures").insert({ dossier_id: id, cabinet_id, documents: [preuve1] }),
      c.from("versions_textes").insert({ dossier_id: id, cabinet_id, code: "statuts", numero: 9, empreinte: "c".repeat(16), texte: "x" }),
      c.from("depots").update({ etat: "accepte" }).eq("id", depot2).select(),
      c.from("versions_textes").update({ texte: "x" }).eq("dossier_id", id).select(),
      c.from("depots").delete().eq("id", depot2).select(),
    ]);
    ok(qui + " : aucune écriture directe", essais.every(vide), essais.map((e) => e.data));
  }
  ok("rien n'a bougé", (await lea.from("depots").select("etat").eq("id", depot2).single()).data.etat === "en_cours");

  // La clôture.
  const revision = async () => (await lea.from("suivi_dossiers").select("revision").eq("dossier_id", id).single()).data.revision;
  const clore = async (plus) => lea.rpc("cloturer_dossier", signer(lea.uid, "cloturer", { dossier_id: id, documents: [preuve1], revision: await revision(), ...plus }));
  ok("clôture : impossible avant l'accord du greffe", dit(await clore(), "manque"));
  await lea.rpc("decider_depot", { p_id: depot2, p_etat: "accepte", p_decide_le: jour() });
  const ordre = signer(lea.uid, "cloturer", { dossier_id: id, documents: [preuve1], revision: await revision() });
  ok("clôture : une fausse signature est refusée", !!(await lea.rpc("cloturer_dossier", { ...ordre, p_signature: "0".repeat(64) })).error);
  ok("clôture : pas avec le document d'un autre dossier", dit(await clore({ documents: [ailleurs] }), "manque"));
  ok("clôture : annulée si le dossier a changé entre-temps", dit(await clore({ revision: (await revision()) - 1 }), "changé"));
  const el = [{ genre: "question", libelle: "Essai ?", provisoire: false }];
  const demander = () => lea.rpc("creer_demande", { p_id: crypto.randomUUID(), p_dossier_id: id, p_destinataire: "client", p_message: "", p_elements: el });
  ok("avant la clôture : une demande est possible", !(await demander()).error);
  const clos = await clore();
  ok("clôture : faite par l'équipe", !clos.error, clos);
  ok("cabinet : voit que c'est clos", (await cab.from("clotures").select("dossier_id").eq("dossier_id", id)).data?.length === 1);

  // Un dossier clos ne bouge plus.
  ok("clos : pas de nouvelle demande", dit(await demander(), "clos"));
  ok("clos : pas de nouvelle réponse", dit(await lea.rpc("renseigner", { p_dossier_id: id, p_reponses: { tva: "reel_simplifie" } }), "clos"));
  const deposeClos = await document().then(() => null, (e) => e);
  ok("clos : pas de nouveau document", deposeClos?.code === "P0001", deposeClos);
  ok("clos : pas de nouveau dépôt", !!(await lea.rpc("noter_depot", { ...leDepot, p_id: crypto.randomUUID() })).error);
  ok("clos : une vérification ne s'ajoute pas", !!(await lea.from("verifications").insert({ cabinet_id, dossier_id: id, cible: "condition:x", valeur: "oui" })).error);
  ok("réouverture : un motif est obligatoire", dit(await lea.rpc("rouvrir_dossier", { p_dossier_id: id, p_motif: " " }), "pourquoi"));
  ok("réouverture : faite avec son motif", !(await lea.rpc("rouvrir_dossier", { p_dossier_id: id, p_motif: "Essai" })).error);
  ok("rouvert : une demande est de nouveau possible", !(await demander()).error);
  const garde = (await lea.from("clotures").select("rouverte_le,motif").eq("dossier_id", id)).data;
  ok("rouvert : la première remise reste gardée", garde.length === 1 && garde[0].motif === "Essai", garde);
  console.log(bad ? bad + " ÉCHEC(S) sur " + n : "TOUT PASSE : " + n);
})().catch((e) => {
  console.error("FATAL", e);
  process.exit(1);
});
