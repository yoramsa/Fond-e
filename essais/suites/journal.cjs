// Peut-on fabriquer, déformer ou éviter un événement du journal avec une vraie session de cabinet et l'API directe ?
const fs = require("fs"),
  crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");
const { donnerCode } = require("../second-code.cjs");
const { BASE, url, key, pw, CLE, DIR, piece, navigateur } = require("../outils.cjs");
let bad = 0,
  n = 0;
const ok = (l, p, x) => {
  n++;
  if (!p) bad++;
  console.log(p ? "PASS" : "FAIL", l, p ? "" : JSON.stringify(x)?.slice(0, 500));
};
const co = async (u) => {
  const c = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signInWithPassword({
    email: `test.cabinet.${u}@legalgo-test.local`,
    password: pw,
  });
  if (error) throw error;
  await donnerCode(c, pw);
  c.uid = data.user.id;
  c.cab = (await c.from("cabinet_members").select("cabinet_id").eq("user_id", c.uid).single()).data.cabinet_id;
  return c;
};
const signe = (cle, op, uid, o, emis = Math.floor(Date.now() / 1000)) => {
  const p_ordre = JSON.stringify({ ...o, operation: op, utilisateur: uid, emis_le: emis });
  return { p_ordre, p_signature: crypto.createHmac("sha256", cle).update(p_ordre).digest("hex") };
};
(async () => {
  const [d, g, a] = await Promise.all(["delta", "gamma", "alpha"].map(co));
  const anon = createClient(url, key);
  const l = createClient(url, key, { auth: { persistSession: false } });
  l.uid = (await l.auth.signInWithPassword({ email: "test.equipe.lea@legalgo-test.local", password: pw })).data.user.id;
  await donnerCode(l, pw);
  const t0 = Date.now();
  const jr = async (q) => (await q(a.from("dossier_events").select("*"))).data;
  const total = async () =>
    (await a.from("dossier_events").select("id", { count: "exact", head: true }).eq("cabinet_id", d.cab)).count;
  // création de dossier : l'événement naît tout seul, exact
  const id = crypto.randomUUID();
  const c0 = await total();
  let r = await d
    .from("dossiers")
    .insert({
      id,
      cabinet_id: d.cab,
      formality_type: "creation_sasu",
      client_full_name: "Essai Journal",
      client_email: "essai@exemple.fr",
      company_name: "SASU Essai",
      created_by: d.uid,
    });
  ok("dossier créé par l'API directe", !r.error, r.error);
  let e = await jr((q) => q.eq("dossier_id", id));
  ok(
    "→ un seul événement, écrit par la base",
    e.length === 1 &&
      e[0].event_type === "dossier_cree" &&
      /^Dossier LG-\d+-\d+ créé pour Essai Journal \(SASU Essai\)\.$/.test(e[0].message_human),
    e,
  );
  ok(
    "→ auteur réel et date du serveur",
    e[0].actor_user_id === d.uid &&
      e[0].actor_type === "utilisateur" &&
      Math.abs(new Date(e[0].created_at) - Date.now()) < 30000,
    e[0],
  );
  // écriture directe
  const ev = (o) => ({
    cabinet_id: d.cab,
    dossier_id: id,
    category: "metier",
    actor_type: "utilisateur",
    actor_user_id: d.uid,
    event_type: "document_lu",
    message_human: "Faux événement.",
    ...o,
  });
  for (const [l, c, o] of [
    ["sous sa propre identité", d, {}],
    ["au nom d'un autre", d, { actor_user_id: g.uid }],
    ["au nom du système", d, { actor_type: "systeme", actor_user_id: null }],
    ["antidaté", d, { created_at: "2020-01-01" }],
    ["par un autre cabinet", g, {}],
    ["par la supervision", a, {}],
    ["sans connexion", anon, {}],
  ])
    ok("écriture directe refusée " + l, (await c.from("dossier_events").insert(ev(o))).error?.code === "42501");
  for (const c of [d, a]) {
    ok(
      "modification refusée",
      (await c.from("dossier_events").update({ message_human: "x" }).eq("dossier_id", id)).error?.code === "42501",
    );
    ok("suppression refusée", (await c.from("dossier_events").delete().eq("dossier_id", id)).error?.code === "42501");
  }
  for (const f of ["journaliser", "sceller_evenement", "journal_document", "lire_ordre"]) {
    ok(
      "fonction interne injoignable : " + f,
      !!(await d.rpc(f, {})).error && !!(await d.schema("interne").rpc(f, {})).error,
    );
  }
  // document
  const doc = (p, o = {}) => ({
    dossier_id: id,
    cabinet_id: d.cab,
    storage_path: p,
    original_filename: "essai.pdf",
    content_type: "image/png",
    size_bytes: 999999,
    uploaded_by: d.uid,
    ...o,
  });
  const chemin = () => `${d.cab}/${id}/${crypto.randomUUID()}-essai.pdf`;
  r = await d.from("documents").insert(doc(chemin()));
  ok(
    "document sans fichier réel : refusé, rien au journal",
    r.error?.code === "42501" && (await jr((q) => q.eq("dossier_id", id))).length === 1,
    r.error,
  );
  const p = chemin();
  await d.storage.from("documents").upload(p, new Blob(["%PDF-1.4 essai"], { type: "application/pdf" }));
  r = await d.from("documents").insert(doc(p)).select().single();
  ok("document réel accepté", !r.error, r.error);
  const did = r.data.id;
  ok(
    "taille et type relus dans le stockage, pas crus",
    r.data.size_bytes === 14 && r.data.content_type === "application/pdf",
    r.data,
  );
  e = await jr((q) => q.eq("dossier_id", id).eq("event_type", "document_depose"));
  ok(
    "→ un seul événement, avec les vraies valeurs",
    e.length === 1 && e[0].detail.size_bytes === 14 && e[0].detail.document_id === did && e[0].actor_user_id === d.uid,
    e,
  );
  ok(
    "fichier d'un dossier étranger refusé",
    !!(await g.from("documents").insert(doc(p, { cabinet_id: g.cab, uploaded_by: g.uid }))).error,
  );
  // type
  await l.from("documents").update({ manual_type: "statuts" }).eq("id", did);
  await l.from("documents").update({ manual_type: "statuts" }).eq("id", did);
  e = await jr((q) => q.eq("dossier_id", id).eq("event_type", "document_type_corrige"));
  ok("type corrigé : un événement par changement réel", e.length === 1 && e[0].detail.type === "statuts", e);
  ok(
    "type en texte libre refusé",
    (await l.from("documents").update({ manual_type: "Lu et approuvé !" }).eq("id", did)).error?.code === "23514",
  );
  // réponses
  const v = (o) => ({
    cabinet_id: d.cab,
    dossier_id: id,
    document_id: did,
    cible: "signature:statuts",
    valeur: "oui",
    created_by: l.uid,
    ...o,
  });
  r = await l
    .from("verifications")
    .insert(v({ created_by: g.uid, created_at: "2020-01-01" }))
    .select()
    .single();
  ok(
    "réponse : auteur et date imposés par la base",
    !r.error && r.data.created_by === l.uid && new Date(r.data.created_at) > t0 - 60000,
    r,
  );
  const vid = r.data?.id;
  ok(
    "réponse : objet en texte libre refusé",
    (await l.from("verifications").insert(v({ cible: "condition:Le client a tout signé" }))).error?.code === "23514",
  );
  ok(
    "réponse : oui ou non seulement",
    (await l.from("verifications").insert(v({ cible: "signature:kbis", valeur: "message libre" }))).error?.code ===
      "23514",
  );
  ok(
    "réponse : son objet ne change pas",
    (await l.from("verifications").update({ cible: "signature:kbis" }).eq("id", vid)).error?.code === "42501",
  );
  await l.from("verifications").upsert(v({ valeur: "non" }), { onConflict: "dossier_id,document_id,cible" });
  await l.from("verifications").delete().eq("id", vid);
  await l.from("verifications").delete().eq("id", vid);
  e = (await jr((q) => q.eq("dossier_id", id).like("event_type", "verification%").order("created_at"))).map(
    (x) => x.message_human,
  );
  ok(
    "réponse, changement, annulation : trois événements exacts",
    e.join("|") ===
      "Signature constatée par l'équipe Légalgo : oui.|Signature constatée par l'équipe Légalgo : non.|Une réponse a été annulée par l'équipe Légalgo.",
    e,
  );
  // lecture
  const faux = {
    document_id: did,
    essai: 1,
    resultat: {},
    erreur: null,
    rejouable: false,
    message: "Faux.",
    detail: {},
  };
  const avant = (await jr((q) => q.eq("dossier_id", id))).length;
  for (const [l, c, f, o] of [
    ["sans signature", d, "finish_document_analysis", { p_ordre: JSON.stringify(faux), p_signature: null }],
    ["signature inventée", d, "finish_document_analysis", signe("devinee", "terminer", d.uid, faux)],
    [
      "réservation non signée",
      d,
      "start_document_analysis",
      signe("devinee", "reserver", d.uid, { document_id: did, moteur: "x" }),
    ],
    [
      "ordre périmé",
      d,
      "finish_document_analysis",
      signe(CLE, "terminer", d.uid, faux, Math.floor(Date.now() / 1000) - 3600),
    ],
    ["ordre signé pour un autre", g, "finish_document_analysis", signe(CLE, "terminer", d.uid, faux)],
    ["ordre d'une autre opération", d, "finish_document_analysis", signe(CLE, "reserver", d.uid, faux)],
    ["document d'un autre cabinet", g, "finish_document_analysis", signe(CLE, "terminer", g.uid, faux)],
    ["sans connexion", anon, "finish_document_analysis", signe(CLE, "terminer", null, faux)],
  ])
    ok("résultat de lecture refusé : " + l, (await c.rpc(f, o)).error?.code === "42501");
  {
    const s = signe(CLE, "terminer", d.uid, faux);
    s.p_ordre = s.p_ordre.replace("Faux.", "Autre.");
    ok(
      "résultat de lecture refusé : contenu modifié après signature",
      (await d.rpc("finish_document_analysis", s)).error?.code === "42501",
    );
  }
  ok(
    "anciennes fonctions supprimées",
    !!(
      await d.rpc("finish_document_analysis", {
        p_document_id: did,
        p_attempt: 1,
        p_result: {},
        p_error: null,
        p_retryable: false,
      })
    ).error && !!(await d.rpc("start_document_analysis", { p_document_id: did, p_moteur: "x" })).error,
  );
  ok("→ aucun de ces essais n'a laissé d'événement", (await jr((q) => q.eq("dossier_id", id))).length === avant);
  const essai = (
    await d.rpc("start_document_analysis", signe(CLE, "reserver", d.uid, { document_id: did, moteur: "essai" }))
  ).data;
  ok("serveur : réservation signée acceptée", essai === 1, essai);
  const deux = await Promise.all(
    [1, 2, 3].map(() =>
      d.rpc("start_document_analysis", signe(CLE, "reserver", d.uid, { document_id: did, moteur: "essai" })),
    ),
  );
  ok(
    "lectures simultanées : aucune seconde",
    deux.every((x) => x.data === null && !x.error),
    deux,
  );
  r = await d.rpc(
    "finish_document_analysis",
    signe(CLE, "terminer", d.uid, {
      ...faux,
      essai,
      resultat: null,
      erreur: "Échec d'essai.",
      message: "La lecture du document « essai.pdf » a échoué.",
      detail: { moteur: "essai", document_id: "falsifié" },
    }),
  );
  e = await jr((q) => q.eq("dossier_id", id).eq("event_type", "document_lecture_echouee"));
  ok(
    "serveur : résultat signé inscrit, auteur Légalgo",
    r.data === true &&
      e.length === 1 &&
      e[0].actor_type === "systeme" &&
      e[0].actor_user_id === d.uid &&
      e[0].detail.document_id === did,
    [r, e],
  );
  ok(
    "essai déjà clos : signalé comme non enregistré",
    (await d.rpc("finish_document_analysis", signe(CLE, "terminer", d.uid, { ...faux, essai }))).data === false,
  );
  // signalements
  const sg = { cabinet_id: d.cab, dossier_id: id, filename: "x.pdf", size_bytes: 1, erreur: "test" };
  const surDossier = async () => (await jr((q) => q.eq("dossier_id", id))).length;
  const j1 = await surDossier();
  ok(
    "signalement : accepté, hors journal",
    !(await d.from("signalements_envoi").insert(sg)).error && (await surDossier()) === j1,
  );
  ok(
    "signalement : auteur et date non déclarables",
    (await d.from("signalements_envoi").insert({ ...sg, user_id: g.uid })).error?.code === "42501" &&
      (await d.from("signalements_envoi").insert({ ...sg, created_at: "2020-01-01" })).error?.code === "42501",
  );
  ok(
    "signalement : autre cabinet refusé, illisible au cabinet",
    !!(await g.from("signalements_envoi").insert(sg)).error &&
      (await d.from("signalements_envoi").select("id")).data.length === 0 &&
      (await a.from("signalements_envoi").select("id").eq("dossier_id", id)).data.length === 1,
  );
  ok("le cabinet ne lit pas le journal", (await d.from("dossier_events").select("id").limit(1)).data.length === 0);
  console.log(bad ? bad + " ÉCHEC(S)" : "TOUT PASSE : " + n, "(" + c0 + " → " + (await total()) + " événements)");
})().catch((e) => {
  console.error("FATAL", e);
  process.exit(1);
});
