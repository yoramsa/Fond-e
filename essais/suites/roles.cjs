// Chaque rôle essaie, avec sa vraie session et l'API directe, ce qui ne lui revient pas.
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
const codes = {};
const refuse = (r) => {
  const c = r.error?.code ?? r.error?.statusCode ?? r.error?.name;
  if (r.error) codes[c + " " + String(r.error.message).slice(0, 60)] = 1;
  return !!r.error;
};
const rien = (r) => !!r.error || (r.data ?? []).length === 0;
(async () => {
  const [cab, autre, lea, adm] = await Promise.all(
    ["test.cabinet.epsilon", "test.cabinet.gamma", "test.equipe.lea", "test.cabinet.alpha"].map(co),
  );
  const anon = createClient(url, key, { auth: { persistSession: false } });
  const ds = (
    await cab
      .from("dossiers")
      .select("id,cabinet_id,contact_autorise")
      .order("created_at", { ascending: false })
      .limit(1)
      .single()
  ).data;
  const id = ds.id;
  const docs = (await lea.from("documents").select("id,storage_path").eq("dossier_id", id)).data;
  const el = [{ genre: "question", libelle: "Essai ?", provisoire: false }];
  // le cabinet
  ok(
    "cabinet : ne voit que ses dossiers",
    (await cab.from("dossiers").select("cabinet_id")).data.every((x) => x.cabinet_id === ds.cabinet_id),
  );
  ok(
    "cabinet : ne crée pas de demande",
    refuse(
      await cab.rpc("creer_demande", {
        p_id: crypto.randomUUID(),
        p_dossier_id: id,
        p_destinataire: "client",
        p_message: "",
        p_elements: el,
      }),
    ),
  );
  ok("cabinet : ne crée pas de lien client", refuse(await cab.rpc("creer_lien_client", { p_dossier_id: id })));
  ok(
    "cabinet : n'invite personne",
    refuse(await cab.rpc("inviter", { p_type: "cabinet", p_email: "x@exemple.fr", p_cabinet_nom: "X" })),
  );
  ok(
    "cabinet : n'entre pas dans l'équipe",
    refuse(await cab.from("equipe_legalgo").insert({ user_id: cab.uid, nom: "Intrus" })),
  );
  ok("cabinet : ne lit pas les invitations", rien(await cab.from("invitations").select("id")));
  ok(
    "cabinet : ne lit pas la file de l'équipe d'un autre",
    (await cab.from("file_de_travail").select("cabinet_id")).data?.every((x) => x.cabinet_id === ds.cabinet_id) ?? true,
  );
  ok("cabinet : ne crée pas de cabinet", refuse(await cab.from("cabinets").insert({ name: "Faux" })));
  ok(
    "cabinet : n'autorise pas le contact d'un dossier d'autrui",
    refuse(await autre.rpc("autoriser_contact", { p_dossier_id: id, p_autorise: true })),
  );
  ok(
    "cabinet : ne répond pas pour un autre",
    refuse(await autre.rpc("renseigner", { p_dossier_id: id, p_reponses: { tva: "x" } })),
  );
  ok(
    "autre cabinet : ni demandes, ni réponses, ni liens",
    (
      await Promise.all(
        ["demandes", "demande_elements", "informations", "liens_client"].map((t) =>
          autre.from(t).select("*").eq("dossier_id", id),
        ),
      )
    ).every(rien),
  );
  ok(
    "empreinte du lien illisible, même à l'équipe",
    refuse(await lea.from("liens_client").select("empreinte").limit(1)),
  );
  // l'équipe opérationnelle
  ok(
    "équipe : voit plusieurs cabinets",
    new Set((await lea.from("dossiers").select("cabinet_id")).data.map((x) => x.cabinet_id)).size > 1,
  );
  ok("équipe : journal illisible", rien(await lea.from("dossier_events").select("id").limit(1)));
  ok(
    "équipe : ne change pas l'autorisation à la place du cabinet",
    refuse(await lea.rpc("autoriser_contact", { p_dossier_id: id, p_autorise: true })),
  );
  ok(
    "équipe : n'invite pas un membre d'équipe",
    refuse(await lea.rpc("inviter", { p_type: "equipe", p_email: "x@exemple.fr" })),
  );
  ok(
    "équipe : ne gère pas les membres",
    refuse(await lea.rpc("activer_membre_equipe", { p_user_id: lea.uid, p_actif: false })),
  );
  ok("équipe : ne devient pas admin", refuse(await lea.from("platform_admins").insert({ user_id: lea.uid })));
  ok(
    "équipe : ne falsifie pas la provenance d'une réponse",
    refuse(
      await lea
        .from("informations")
        .insert({ dossier_id: id, cabinet_id: ds.cabinet_id, code: "tva", valeur: "x", origine: "client" }),
    ),
  );
  ok(
    "équipe : ne supprime ni dossier ni document",
    rien(await lea.from("dossiers").delete().eq("id", id).select()) &&
      rien(await lea.from("documents").delete().eq("dossier_id", id).select()),
  );
  // l'administration technique
  ok(
    "administration : ne crée pas de demande",
    refuse(
      await adm.rpc("creer_demande", {
        p_id: crypto.randomUUID(),
        p_dossier_id: id,
        p_destinataire: "cabinet",
        p_message: "",
        p_elements: el,
      }),
    ),
  );
  ok(
    "administration : ne tranche rien",
    refuse(
      await adm
        .from("verifications")
        .insert({ cabinet_id: ds.cabinet_id, dossier_id: id, cible: "condition:x", valeur: "oui" }),
    ),
  );
  ok("administration : ne crée pas de lien", refuse(await adm.rpc("creer_lien_client", { p_dossier_id: id })));
  ok(
    "administration : n'invite pas de cabinet",
    refuse(await adm.rpc("inviter", { p_type: "cabinet", p_email: "x@exemple.fr", p_cabinet_nom: "X" })),
  );
  ok(
    "administration : n'ouvre pas les fichiers",
    refuse(await adm.storage.from("documents").createSignedUrl(docs[0].storage_path, 60)),
  );
  // un visiteur, ou un client qui voudrait se passer de l'application
  const ordre = JSON.stringify({
    operation: "portail_ouvrir",
    jeton: "a".repeat(64),
    utilisateur: null,
    emis_le: Math.floor(Date.now() / 1000),
  });
  for (const f of [
    "portail_ouvrir",
    "portail_repondre",
    "portail_autoriser_depot",
    "portail_deposer",
    "portail_document",
  ])
    ok(
      "visiteur : " + f + " sans signature du serveur",
      refuse(await anon.rpc(f, { p_ordre: ordre, p_signature: "0".repeat(64) })),
    );
  ok(
    "visiteur : aucune table lisible",
    (
      await Promise.all(
        [
          "dossiers",
          "documents",
          "demandes",
          "demande_elements",
          "informations",
          "liens_client",
          "invitations",
          "equipe_legalgo",
          "suivi_dossiers",
          "file_de_travail",
          "verifications",
          "dossier_events",
        ].map((t) => anon.from(t).select("*").limit(1)),
      )
    ).every(rien),
  );
  ok(
    "visiteur : aucun dépôt direct",
    refuse(
      await anon.storage
        .from("documents")
        .upload(
          `${ds.cabinet_id}/${id}/${crypto.randomUUID()}-x.pdf`,
          new Blob(["%PDF-1.4 x"], { type: "application/pdf" }),
        ),
    ),
  );
  ok(
    "visiteur : aucun fichier ouvert",
    refuse(await anon.storage.from("documents").createSignedUrl(docs[0].storage_path, 60)),
  );
  const ins = await anon.auth.signUp({ email: `test.intrus.${Date.now()}@legalgo-test.local`, password: pw });
  ok("inscription sans invitation refusée", !!ins.error && !ins.data?.user, ins);
  // sous charge : la file de tous les cabinets
  const t = [];
  for (let i = 0; i < 5; i++) {
    const a = Date.now();
    const r = await lea.from("file_de_travail").select("*", { count: "exact" }).order("priorite").limit(50);
    t.push(Date.now() - a);
    if (r.error) ok("file lisible", false, r.error);
  }
  console.log("  file, 50 lignes :", t.join(" / "), "ms");
  console.log(Object.keys(codes));
  console.log(bad ? bad + " ÉCHEC(S) sur " + n : "TOUT PASSE : " + n);
})().catch((e) => {
  console.error("FATAL", e);
  process.exit(1);
});
