// Sécurité et robustesse ajoutées par la consolidation : route de lecture, droits en base, stockage, navigateur.
const fs = require("fs");
const { donnerCode, passerCode } = require("../second-code.cjs");
const { chromium } = require("playwright");
const { createClient } = require("@supabase/supabase-js");
const { BASE, url, key, pw, CLE, DIR, piece, navigateur, preparer } = require("../outils.cjs");
let bad = 0,
  n = 0;
const ok = (l, p, x) => {
  n++;
  if (!p) bad++;
  console.log(p ? "PASS" : "FAIL", l, p ? "" : JSON.stringify(x)?.slice(0, 400));
};
const co = async (u) => {
  const c = createClient(url, key, { auth: { persistSession: false } });
  const { data } = await c.auth.signInWithPassword({ email: `test.cabinet.${u}@legalgo-test.local`, password: pw });
  await donnerCode(c, pw);
  c.uid = data.user.id;
  c.cab = (await c.from("cabinet_members").select("cabinet_id").eq("user_id", c.uid).single()).data.cabinet_id;
  return c;
};
const T = [
  "cabinets",
  "cabinet_members",
  "platform_admins",
  "formality_types",
  "dossiers",
  "documents",
  "dossier_events",
  "document_analyses",
  "verifications",
  "signalements_envoi",
];
(async () => {
  const anon = createClient(url, key);
  const [d, g] = await Promise.all(["delta", "gamma"].map(co));
  // --- base
  const an = await Promise.all(T.map((t) => anon.from(t).select("*").limit(1)));
  ok(
    "sans connexion : les 10 tables refusées",
    an.every((x) => x.error?.code === "42501"),
    an.map((x) => x.error?.code ?? x.data),
  );
  const an2 = await Promise.all(T.map((t) => anon.from(t).insert({})));
  ok(
    "sans connexion : aucune écriture",
    an2.every((x) => x.error),
    an2.map((x) => x.error?.code),
  );
  for (const t of ["cabinets", "cabinet_members", "platform_admins", "formality_types", "document_analyses"])
    ok(`cabinet : écriture refusée dans ${t}`, (await d.from(t).insert({})).error?.code === "42501");
  ok(
    "un cabinet ne se nomme pas superviseur",
    (await d.from("platform_admins").insert({ user_id: d.uid })).error?.code === "42501",
  );
  const doss = (await d.from("dossiers").select("id").order("created_at", { ascending: false }).limit(1).single()).data
    .id;
  const doc = (
    await d.from("documents").select("id,dossier_id").order("created_at", { ascending: false }).limit(1).single()
  ).data;
  const ev = (o) => ({
    cabinet_id: d.cab,
    dossier_id: doss,
    category: "systeme",
    actor_type: "utilisateur",
    actor_user_id: d.uid,
    event_type: "test_securite",
    message_human: "Essai de sécurité automatisé.",
    ...o,
  });
  ok(
    "journal : impossible d'antidater",
    (await d.from("dossier_events").insert(ev({ created_at: "2020-01-01" }))).error?.code === "42501",
  );
  ok(
    "journal : impossible d'écrire au nom d'un autre",
    (await d.from("dossier_events").insert(ev({ actor_user_id: g.uid }))).error?.code === "42501",
  );
  for (const [l, r] of [
    ["modifier", () => d.from("dossier_events").update({ message_human: "x" }).eq("dossier_id", doss)],
    ["supprimer", () => d.from("dossier_events").delete().eq("dossier_id", doss)],
  ])
    ok("journal : impossible de " + l, (await r()).error?.code === "42501");
  ok(
    "référence de dossier non falsifiable",
    (
      await d
        .from("dossiers")
        .insert({
          cabinet_id: d.cab,
          formality_type: "creation_sasu",
          client_full_name: "x",
          client_email: "x@x.fr",
          created_by: d.uid,
          ref: "FAUX",
        })
    ).error?.code === "42501",
  );
  ok(
    "dossier non modifiable en direct",
    (await d.from("dossiers").update({ client_full_name: "x" }).eq("id", doss)).error?.code === "42501",
  );
  ok(
    "document non supprimable en direct",
    (await d.from("documents").delete().eq("id", doc.id)).error?.code === "42501",
  );
  ok(
    "document : seul le type est modifiable",
    (await d.from("documents").update({ storage_path: "x" }).eq("id", doc.id)).error?.code === "42501",
  );
  ok("fonction interne fermée sans connexion", !!(await anon.rpc("generate_dossier_ref")).error);
  // --- stockage
  const up = (c, p, type) =>
    c.storage.from("documents").upload(p, new Blob(["%PDF-1.4"], { type }), { contentType: type });
  const base = `${d.cab}/${doss}/`;
  for (const t of ["text/html", "image/svg+xml", "application/octet-stream"]) {
    const r = await up(d, base + crypto.randomUUID() + "-x.pdf", t);
    ok("stockage : refuse " + t, /mime/i.test(r.error?.message ?? ""), r.error?.message ?? "accepté");
  }
  ok(
    "stockage : refuse le dossier d'un autre cabinet",
    !!(await up(g, base + crypto.randomUUID() + "-x.pdf", "application/pdf")).error,
  );
  ok(
    "stockage : refuse sans connexion",
    !!(await up(anon, base + crypto.randomUUID() + "-x.pdf", "application/pdf")).error,
  );
  const tmp = base + crypto.randomUUID() + "-essai.pdf";
  {
    const r = await up(d, tmp, "application/pdf");
    ok("stockage : accepte un PDF", !r.error, r.error?.message);
  }
  ok("stockage : autre cabinet ne lit pas", !!(await g.storage.from("documents").download(tmp)).error);
  await d.storage.from("documents").remove([tmp]);
  // --- route de lecture
  const b = await chromium.launch(navigateur);
  const ctx = await b.newContext({ locale: "fr-FR" });
  const p = await ctx.newPage();
  p.setDefaultTimeout(25000);
  const csp = [],
    autres = [];
  p.on("console", (m) => {
    if (/Content Security Policy|violates/i.test(m.text())) csp.push(m.text());
    else if (m.type() === "error") autres.push(m.text());
  });
  p.on("pageerror", (e) => autres.push(e.message));

  const V = (await ctx.cookies(BASE))
    .filter((c) => c.name.startsWith("_vercel"))
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");
  const vf = (u, o = {}) => fetch(u, { ...o, headers: { ...(V ? { cookie: V } : {}), ...o.headers } });
  const post = (h = {}, b = { documentId: doc.id, mode: "locale" }) =>
    vf(BASE + "/api/lecture", {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/json", ...h },
      body: typeof b === "string" ? b : JSON.stringify(b),
    });
  ok("lecture : sans origine refusée", (await post()).status === 403);
  ok("lecture : depuis un autre site refusée", (await post({ origin: "https://exemple.fr" })).status === 403);
  ok("lecture : sans connexion refusée", (await post({ origin: BASE })).status === 401);
  ok("lecture : GET refusé", (await vf(BASE + "/api/lecture")).status === 405);
  const sante = await vf(BASE + "/api/sante");
  ok("surveillance : le site et la base répondent, sans rien dire d'autre", sante.status === 200 && (await sante.text()) === '{"etat":"ok"}', sante.status);
  // retour après connexion : piège vers un autre site
  await p.goto(BASE + "/connexion?next=" + encodeURIComponent("/\\exemple.fr"));
  await p.fill("#email", "test.cabinet.delta@legalgo-test.local");
  await p.fill("#password", pw);
  await p.click("button[type=submit]");
  await passerCode(p, pw, "test.cabinet.delta@legalgo-test.local");
  await p.waitForURL("**/cabinet");
  ok("lien piégé : on reste sur le site", p.url() === BASE + "/cabinet", p.url());
  const ck = (await ctx.cookies(BASE)).map((c) => `${c.name}=${c.value}`).join("; ");
  const H = { origin: BASE, cookie: ck };
  const gd = (await g.from("documents").select("id").limit(1).single()).data.id;
  const avant = (await g.from("document_analyses").select("attempts").eq("document_id", gd).maybeSingle()).data;
  ok(
    "lecture : document d'un autre cabinet refusé",
    (await post(H, { documentId: gd, mode: "locale" })).status === 409,
  );
  const apres = (await g.from("document_analyses").select("attempts").eq("document_id", gd).maybeSingle()).data;
  ok("et sa lecture n'a pas bougé", JSON.stringify(avant) === JSON.stringify(apres), [avant, apres]);
  for (const [l, x] of [
    ["identifiant invalide", { documentId: "abc", mode: "locale" }],
    ["mode inconnu", { documentId: doc.id, mode: "autre" }],
    ["corps illisible", "{"],
    ["corps vide", "null"],
  ]) {
    const r = await post(H, x);
    ok("lecture : " + l + " → 400", r.status === 400, r.status);
  }
  const ia = await post(H, { documentId: doc.id, mode: "ia" });
  ok(
    "IA désactivée : demande directe refusée",
    ia.status === 409 && !JSON.stringify(await ia.json()).includes('success":true'),
  );
  // reprise d'une lecture jamais demandée : la page est fermée entre l'envoi et la lecture
  await p.route("**/api/lecture", (r) => r.abort());
  await p.goto(BASE + "/cabinet/dossiers/nouveau");
  const documents = async () => {
    await p.waitForURL(/dossiers\/[0-9a-f-]{36}$/);
    await p.goto(p.url() + "/documents");
  };
  const ouvrirFichier = (nom) => p.locator('li:has(> button[aria-label^="Détails de"])').filter({ has: p.getByRole("button", { name: `Détails de ${nom}` }) });
  await preparer(p, { nom: "Reprise lecture", contact: "non", fichiers: piece("A-depot.natif.pdf") });
  await p.getByRole("button", { name: "Confier à Légalgo" }).click();
  await documents();
  await ouvrirFichier("A-depot.natif.pdf").waitFor();
  ok("demande perdue : document conservé", true);
  const ce = await b.newContext({ locale: "fr-FR" });
  const pe = await ce.newPage();
  await pe.route("**/api/lecture", (r) => r.abort());
  await pe.goto(BASE + "/connexion");
  await pe.fill("#email", "test.equipe.lea@legalgo-test.local");
  await pe.fill("#password", pw);
  await pe.click("button[type=submit]");
  await passerCode(pe, pw, "test.equipe.lea@legalgo-test.local");
  await pe.waitForURL("**/equipe");
  await pe.goto(p.url().replace("/cabinet/", "/equipe/"));
  await pe.getByText("Pas encore lu").waitFor();
  ok("équipe : « Pas encore lu »", true);
  ok("et bouton « Lire ce document »", await pe.getByRole("button", { name: "Lire ce document" }).isVisible());
  {
    const lien = await pe.locator('[class*="docRow"] a').first().getAttribute("href");
    await pe.unroute("**/api/lecture");
    await p.unroute("**/api/lecture");
    let demandes = 0;
    pe.on("request", (r) => void (demandes += r.url().endsWith("/api/lecture") ? 1 : 0));
    await pe.goto(BASE + lien);
    await pe.waitForTimeout(1500);
    ok("fiche document ouverte avant lecture : le moteur n'est pas sollicité", demandes === 0, demandes);
    await pe.getByRole("button", { name: "Lire ce document" }).click();
    await pe.getByText("Attestation de dépôt des fonds").first().waitFor({ timeout: 120000 });
    ok("→ lue à la demande, la fiche s'actualise seule", true);
  }
  await p.route("**/api/lecture", (r) => r.abort());
  await p.goto(BASE + "/cabinet/dossiers/nouveau");
  await preparer(p, { nom: "Reprise lecture 2", contact: "non", fichiers: piece("A-depot.natif.pdf") });
  await p.getByRole("button", { name: "Confier à Légalgo" }).click();
  await documents();
  await ouvrirFichier("A-depot.natif.pdf").waitFor();
  await p.waitForTimeout(1500);
  await p.unroute("**/api/lecture");
  let k = 0;
  p.on("request", (r) => {
    if (r.url().endsWith("/api/lecture")) k++;
  });
  await p.reload();
  await p.waitForTimeout(1500);
  ok("à la réouverture, consulter ne lance aucune lecture", k === 0, k);
  await p.getByRole("button", { name: "Lancer la lecture" }).click();
  await p.getByText("Attestation de dépôt des fonds").first().waitFor({ timeout: 120000 });
  ok("→ elle reprend à la demande, une fois", k === 1, k);
  const lire = (f) => fs.readFileSync(piece(f));
  // Une coupure au moment du dépôt : la lecture démarre quand même, sans aucun geste.
  let coupures = 0;
  const couper = (r) => (coupures < 2 ? ((coupures += 1), r.abort()) : r.continue());
  await p.route("**/api/lecture", couper);
  await p.getByText("Ajouter un document").click();
  await p.locator("input[type=file]").setInputFiles([
    { name: "photo-sans-type.heic", mimeType: "", buffer: lire("cni.heic") },
    { name: "type-trompeur.pdf", mimeType: "text/html", buffer: lire("A-statuts.natif.pdf") },
  ]);
  for (const f of ["photo-sans-type.heic", "type-trompeur.pdf"])
    await ouvrirFichier(f)
      .waitFor({ timeout: 40000 })
      .then(
        () => ok("déposé : " + f, true),
        () => ok("déposé : " + f, false),
      );
  {
    let lus = 0;
    for (let i = 0; i < 40 && lus < 2; i += 1) {
      const { data } = await d.from("documents").select("id, document_analyses(document_id)").in("original_filename", ["photo-sans-type.heic", "type-trompeur.pdf"]).order("created_at", { ascending: false }).limit(2);
      lus = data.filter(({ document_analyses: a }) => (Array.isArray(a) ? a.length > 0 : a)).length;
      if (lus < 2) await p.waitForTimeout(250);
    }
    ok("dépôt malgré une coupure : les lectures démarrent seules", coupures === 2 && lus === 2, [coupures, lus]);
    await p.unroute("**/api/lecture");
  }
  const ty = (
    await d
      .from("documents")
      .select("original_filename,content_type")
      .in("original_filename", ["photo-sans-type.heic", "type-trompeur.pdf"])
      .order("created_at", { ascending: false })
      .limit(2)
  ).data;
  ok(
    "rangés sous leur vrai type",
    ty?.length === 2 &&
      ty.every((x) => x.content_type === (x.original_filename.endsWith("heic") ? "image/heic" : "application/pdf")),
    ty,
  );
  autres.length = 0;
  const u = p.url();
  for (const x of ["/cabinet", "/cabinet/dossiers/nouveau", u]) await p.goto(x.startsWith("http") ? x : BASE + x);
  const [pop] = await Promise.all([
    ctx.waitForEvent("page"),
    ouvrirFichier("A-depot.natif.pdf").getByRole("link").first().click(),
  ]).catch(() => [null]);
  ok("ouverture du fichier dans un onglet", !!pop);
  const h = (await p.goto(BASE + "/cabinet")).headers();
  for (const x of [
    "content-security-policy",
    "x-content-type-options",
    "x-frame-options",
    "strict-transport-security",
    "referrer-policy",
  ])
    ok("en-tête " + x, !!h[x]);
  ok("serveur non annoncé", !h["x-powered-by"]);
  const inj = await p.evaluate(
    () =>
      new Promise((r) => {
        window.__x = 0;
        const s = document.createElement("div");
        s.innerHTML = '<img src=x onerror="window.__x=1">';
        document.body.append(s);
        setTimeout(() => r(window.__x), 600);
      }),
  );
  ok("script injecté bloqué", inj === 0);
  const reelles = csp.filter((m) => !/onerror|inline event/i.test(m));
  ok("la politique ne gêne aucune page", reelles.length === 0, reelles.slice(0, 3));
  ok("aucune autre erreur", autres.filter((m) => !/x:?0?|404/.test(m)).length === 0, autres.slice(0, 5));
  await b.close();
  console.log(bad ? bad + " ÉCHEC(S) sur " + n : "TOUT PASSE : " + n);
})().catch((e) => {
  console.error("FATAL", e.message.slice(0, 900));
  process.exit(1);
});
