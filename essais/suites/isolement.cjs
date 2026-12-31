const fs = require("fs");
const { donnerCode } = require("../second-code.cjs");
const { createClient } = require("@supabase/supabase-js");
const { BASE, url, key, pw, CLE, DIR, piece, navigateur } = require("../outils.cjs");
let bad = 0,
  n = 0;
const ok = (l, p, x) => {
  n++;
  if (!p) bad++;
  console.log(p ? "PASS" : "FAIL", l, p ? "" : JSON.stringify(x));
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
(async () => {
  const [d, g, a] = await Promise.all(["delta", "gamma", "alpha"].map(co));
  const anon = createClient(url, key);
  const l = createClient(url, key, { auth: { persistSession: false } });
  l.uid = (await l.auth.signInWithPassword({ email: "test.equipe.lea@legalgo-test.local", password: pw })).data.user.id;
  await donnerCode(l, pw);
  l.cab = d.cab;
  const doss = (
    await d
      .from("dossiers")
      .select("id")
      .eq("client_full_name", "Camille Durantin")
      .order("created_at", { ascending: false })
      .limit(1)
      .single()
  ).data.id;
  const doc = (await d.from("documents").select("id").limit(1).single()).data.id;
  const crypto = require("crypto"),
    signe = (c, op, o) => {
      const p_ordre = JSON.stringify({
        ...o,
        operation: op,
        utilisateur: c.uid ?? null,
        emis_le: Math.floor(Date.now() / 1000),
      });
      return { p_ordre, p_signature: crypto.createHmac("sha256", CLE).update(p_ordre).digest("hex") };
    };
  const deb = (c, document_id, moteur) =>
    c.rpc("start_document_analysis", signe(c, "reserver", { document_id, moteur }));
  const fin = (c, document_id, essai, resultat, erreur) =>
    c.rpc(
      "finish_document_analysis",
      signe(c, "terminer", {
        document_id,
        essai,
        resultat,
        erreur,
        rejouable: true,
        message: "Essai de test.",
        detail: { moteur: "essai-concurrent" },
      }),
    );
  const ligne = (c, o) => ({
    cabinet_id: c.cab,
    dossier_id: doss,
    document_id: null,
    cible: "condition:test-isolement",
    valeur: "oui",
    created_by: c.uid,
    ...o,
  });
  ok("cabinet : ne tranche pas un doute", (await d.from("verifications").insert(ligne(d))).error?.code === "42501");
  const v0 = await l.from("verifications").insert(ligne(l)).select().single();
  ok("équipe : écrit sa réponse", !v0.error, v0.error);
  const id = v0.data.id;
  const dbl = await l.from("verifications").insert(ligne(l));
  ok("doublon refusé", dbl.error?.code === "23505", dbl);
  ok(
    "autre cabinet : ne lit rien",
    (await g.from("verifications").select("id").eq("dossier_id", doss)).data.length === 0,
  );
  ok(
    "autre cabinet : écriture refusée (son cabinet)",
    (await g.from("verifications").insert(ligne(g))).error?.code === "42501",
  );
  ok(
    "autre cabinet : écriture refusée (cabinet usurpé)",
    (await g.from("verifications").insert(ligne(g, { cabinet_id: d.cab }))).error?.code === "42501",
  );
  ok(
    "autre cabinet : modification sans effet",
    (await g.from("verifications").update({ valeur: "non" }).eq("id", id).select()).data?.length === 0,
  );
  ok(
    "autre cabinet : suppression sans effet",
    (await g.from("verifications").delete().eq("id", id).select()).data?.length === 0,
  );
  ok(
    "auteur usurpé refusé",
    await (async () => {
      const r = await d
        .from("verifications")
        .insert(ligne(d, { cible: "condition:test-auteur", created_by: g.uid }))
        .select()
        .single();
      if (r.data) await d.from("verifications").delete().eq("id", r.data.id);
      return r.error?.code === "42501" || r.data?.created_by === d.uid;
    })(),
  );
  const gdoss = (await g.from("dossiers").select("id").limit(1).single()).data.id;
  ok(
    "réponse déplacée vers un autre dossier : refusée",
    (await l.from("verifications").update({ dossier_id: gdoss }).eq("id", id)).error?.code === "42501",
  );
  const gdoc = (await g.from("documents").select("id").limit(1).single()).data.id;
  ok(
    "document d'un autre cabinet refusé",
    (await l.from("verifications").insert(ligne(l, { document_id: gdoc, cible: "condition:y" }))).error?.code ===
      "42501",
  );
  ok(
    "anonyme : aucun accès",
    !!(await anon.from("verifications").select("id")).error ||
      (await anon.from("verifications").select("id")).data.length === 0,
  );
  ok("supervision : lit", (await a.from("verifications").select("id").eq("id", id)).data.length === 1);
  ok(
    "supervision : ne modifie pas",
    ((await a.from("verifications").update({ valeur: "non" }).eq("id", id).select()).data ?? []).length === 0,
  );
  ok("lecture : autre cabinet refusé", !!(await deb(g, doc, "x")).error);
  ok("lecture : anonyme refusé", !!(await deb(anon, doc, "x")).error);
  ok("résultat falsifié par un autre cabinet : sans effet", (await fin(g, doc, 1, {}, null)).error?.code === "42501");
  ok(
    "écriture directe des lectures refusée",
    !!(await d.from("document_analyses").update({ result: {} }).eq("document_id", doc)).error,
  );
  ok("journal illisible au cabinet", (await d.from("dossier_events").select("id").limit(1)).data.length === 0);
  const lu = (
    await d
      .from("document_analyses")
      .select("document_id,moteur")
      .eq("dossier_id", doss)
      .eq("status", "terminee")
      .limit(1)
      .single()
  ).data;
  const deux = await Promise.all([1, 2, 3].map(() => deb(d, lu.document_id, "essai-concurrent")));
  ok(
    "trois relectures simultanées : une seule lancée",
    deux.filter((x) => typeof x.data === "number").length === 1,
    deux.map((x) => x.data),
  );
  const num = deux.find((x) => typeof x.data === "number").data;
  ok("essai périmé refusé", (await fin(d, lu.document_id, num - 1, {}, null)).data === false);
  await fin(d, lu.document_id, num, null, "Essai de test.");
  ok("l'équipe retire sa réponse", (await l.from("verifications").delete().eq("id", id).select()).data.length === 1);
  // La base entière, pas seulement ce que les essais visitent : un ajout futur mal fermé se voit ici.
  const { sql } = await import("../base.mjs");
  const fonctions = "pg_proc p join pg_namespace e on e.oid = p.pronamespace where e.nspname";
  const vide = (l, r) => {
    const trouve = sql(`select coalesce(string_agg(x, ', '), '') from (${r}) t(x)`);
    ok(l, trouve === "", trouve);
  };
  vide("chaque table est cloisonnée", "select c.relname from pg_class c join pg_namespace e on e.oid = c.relnamespace where e.nspname in ('public', 'interne') and c.relkind in ('r', 'p') and not c.relrowsecurity and c.relname <> 'temps_essais'");
  vide("chaque vue respecte les droits de qui la lit", "select c.relname from pg_class c join pg_namespace e on e.oid = c.relnamespace where e.nspname = 'public' and c.relkind = 'v' and not coalesce('security_invoker=true' = any (c.reloptions), false)");
  vide("aucune fonction interne n'est joignable", `select p.proname from ${fonctions} = 'interne' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`);
  vide("chaque fonction privilégiée fixe son chemin", `select p.proname from ${fonctions} in ('public', 'interne') and p.prosecdef and not coalesce(p.proconfig::text like '%search_path=%', false)`);
  vide("un visiteur n'a aucun droit sur une table", "select table_name from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public'");
  // `lire_invitation` demande un jeton. `fichier_autorise` sert à la règle du stockage : elle exige le même dépôt signé.
  vide("un visiteur n'appelle que des fonctions signées ou à jeton", `select p.proname from ${fonctions} = 'public' and has_function_privilege('anon', p.oid, 'execute') and p.proname not in ('lire_invitation', 'fichier_autorise') and coalesce(p.proargnames::text, '') !~ 'p_signature'`);
  ok("les documents ne sont pas publics", sql("select count(*) from storage.buckets where public") === "0");
  console.log(bad ? bad + " ÉCHEC(S)" : "TOUT PASSE : " + n);
})().catch((e) => {
  console.error("FATAL", e);
  process.exit(1);
});
