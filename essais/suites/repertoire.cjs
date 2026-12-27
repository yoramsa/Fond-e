// Le répertoire d'un cabinet : fiches, doublons, notes, échéances, documents, historique. Puis ce qu'un autre ne peut pas voir.
const crypto = require("crypto");
const fs = require("fs");
const { chromium, devices } = require("playwright");
const { createClient } = require("@supabase/supabase-js");
const { BASE, url, key, pw, DIR, piece, mode: MODE, navigateur, preparer } = require("../outils.cjs");
let bad = 0;
const ok = (l, p, x = "") => {
  if (!p) bad++;
  console.log(p ? "PASS" : "FAIL", l, p ? "" : typeof x === "string" ? x : JSON.stringify(x)?.slice(0, 400));
};
/** La page arrive en deux temps : on attend le contenu, dix secondes au plus. */
const bientot = async (lire) => {
  for (let i = 0; i < 40; i += 1) {
    if (await lire()) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
};
const co = async (compte) => {
  const c = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signInWithPassword({ email: `test.${compte}@legalgo-test.local`, password: pw });
  if (error) throw error;
  c.uid = data.user.id;
  c.cab = (await c.from("cabinet_members").select("cabinet_id").eq("user_id", c.uid).maybeSingle()).data?.cabinet_id;
  return c;
};
const ouvrir = (c, o = {}) => {
  const id = crypto.randomUUID();
  return c
    .from("dossiers")
    .insert({ id, cabinet_id: c.cab, formality_type: "creation_sasu", client_full_name: "Jean Testard", client_email: "jean@exemple.fr", contact_autorise: false, created_by: c.uid, ...o })
    .then(({ error }) => ({ id, error }));
};

async function ecrans() {
  const telephone = MODE === "iPhone";
  const b = await chromium.launch(navigateur);
  const ctx = await b.newContext({ ...(telephone ? devices["iPhone 13"] : { viewport: { width: 1280, height: 850 } }), locale: "fr-FR" });
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  const vue = async (n) => {
    ok(`${n} : sans débordement`, await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    await p.screenshot({ path: `${DIR}/r-${MODE}-${n}.png`, fullPage: true });
  };
  const nom = `Hélène Dargent ${MODE}`;
  const societe = `Atelier Boréal ${MODE}`;

  await p.goto(BASE + "/connexion");
  await p.fill("#email", `test.cabinet.${telephone ? "alpha" : "beta"}@legalgo-test.local`);
  await p.fill("#password", pw);
  await p.click("button[type=submit]");
  await p.waitForURL("**/cabinet");

  // Une première formalité crée la fiche toute seule.
  await p.goto(BASE + "/cabinet/dossiers/nouveau");
  await preparer(p, { nom, email: `helene.${MODE}@exemple.fr`, societe, contact: "non", fichiers: [piece("A-depot.natif.pdf")] });
  await p.getByRole("button", { name: "Confier à Légalgo" }).click();
  await p.waitForURL(/\/cabinet\/dossiers\/[0-9a-f-]{36}$/);
  await p.getByText("La formalité a été confiée à Légalgo").waitFor();
  ok("historique : la formalité confiée y figure", true);
  ok("historique : le document déposé y figure", (await p.getByText("Un document déposé").count()) === 1);
  ok("historique : aucun code ni terme du moteur", !/dossier_cree|document_depose|actor|moteur local/.test(await p.locator("main").innerText()));
  await vue("dossier");

  // La seconde formalité retrouve le client en tapant son nom sans accent.
  await p.goto(BASE + "/cabinet/dossiers/nouveau");
  await p.locator("#client_full_name").pressSequentially("helene dar");
  await p.getByRole("button", { name: new RegExp(nom) }).click();
  ok("client connu : e-mail repris", (await p.inputValue("#client_email")) === `helene.${MODE}@exemple.fr`);
  ok("client connu : signalé", await p.getByText("Client déjà dans votre répertoire").isVisible());
  await vue("nouveau-client-connu");
  await p.getByRole("button", { name: "Continuer" }).click();
  await p.locator("input[name=contact][value=non]").check();
  await p.getByRole("button", { name: "Continuer" }).click();
  await p.getByRole("button", { name: "Confier à Légalgo" }).click();
  await p.waitForURL(/\/cabinet\/dossiers\/[0-9a-f-]{36}$/);

  // Même nom, autre e-mail : la question est posée, rien n'est réuni.
  await p.goto(BASE + "/cabinet/dossiers/nouveau");
  await p.fill("#client_full_name", nom);
  await p.fill("#client_email", `autre.${MODE}@exemple.fr`);
  await p.getByRole("button", { name: "Continuer" }).click();
  await p.getByRole("heading", { name: "Est-ce la même personne ?" }).waitFor();
  await vue("nouveau-doublon");
  await p.getByRole("button", { name: "Non, c'est quelqu'un d'autre" }).click();
  await p.locator("input[name=contact][value=non]").check();
  await p.getByRole("button", { name: "Continuer" }).click();
  await p.getByRole("button", { name: "Confier à Légalgo" }).click();
  await p.waitForURL(/\/cabinet\/dossiers\/[0-9a-f-]{36}$/);

  await p.goto(BASE + "/cabinet");
  const reperes = p.getByRole("navigation", { name: "Vos formalités en nombres" });
  await reperes.waitFor();
  await vue("accueil");
  const enCours = Number((await reperes.getByRole("link").first().innerText()).match(/\d+/)[0]);
  await reperes.getByRole("link").first().click();
  await p.waitForURL("**/formalites?etat=encours");
  await p.locator("main ul li").first().waitFor();
  ok("accueil : le nombre mène aux dossiers qu'il compte", enCours >= 3 && (await p.locator("main ul > li").count()) === enCours, enCours);
  await vue("formalites");
  await p.selectOption('select[name="tri"]', "nom");
  await p.waitForURL("**tri=nom**");
  ok("tri et onglet gardés ensemble", p.url().includes("etat=encours"));

  await p.goto(BASE + "/cabinet/clients?q=" + encodeURIComponent(`HELENE ${MODE}`));
  await p.locator("main ul li").first().waitFor();
  ok("clients : deux fiches distinctes pour deux e-mails", (await p.locator("main ul > li").count()) === 2);
  await vue("clients");
  await p.getByRole("link", { name: new RegExp(`helene.${MODE}@`) }).click();
  await p.getByRole("heading", { level: 1, name: nom }).waitFor();
  ok("fiche client : ses deux formalités", (await p.locator('main a[href^="/cabinet/dossiers/"]:has(b)').count()) === 2);
  ok("fiche client : son document", (await p.locator('main a[href^="/fichiers/"][target]').count()) >= 1);
  await p.getByRole("heading", { name: "Est-ce la même personne ?" }).waitFor();
  await vue("client");
  await p.getByRole("button", { name: "Oui, réunir" }).click();
  await p.getByRole("heading", { name: "Est-ce la même personne ?" }).waitFor({ state: "detached" });
  ok("fiches réunies : trois formalités", (await p.locator('main ul:has(> li > a[href^="/cabinet/dossiers/"] b) > li').count()) === 3);

  // Note
  await p.getByRole("button", { name: "Écrire une note" }).click();
  await p.fill("textarea[name=note]", "Préfère être appelée le matin.\n<b>à part</b>");
  await p.getByRole("button", { name: "Enregistrer" }).click();
  await p.locator("li p", { hasText: "Préfère être appelée le matin." }).waitFor();
  ok("note enregistrée, sans interpréter son contenu", (await p.getByText("<b>à part</b>").count()) === 1);

  // Modifier la fiche
  await p.getByRole("link", { name: "Modifier" }).click();
  await p.fill("input[name=telephone]", "06 00 00 00 00");
  await vue("client-modifier");
  await p.getByRole("button", { name: "Enregistrer" }).click();
  await p.getByText("06 00 00 00 00").waitFor();
  ok("fiche modifiée", true);

  // Société
  await p.locator("aside").getByRole("link", { name: new RegExp(societe) }).click();
  await p.getByRole("heading", { level: 1, name: societe }).waitFor();
  ok("société : forme et origine de l'information", /SASU\s*Formalité confiée/.test(await p.locator("aside dl").innerText()));
  await p.getByRole("button", { name: "Ajouter une échéance" }).click();
  await p.fill("input[name=libelle]", "Assemblée annuelle");
  await p.fill("input[name=le]", new Date(Date.now() + 10 * 86400000).toLocaleDateString("sv-SE"));
  await p.getByRole("button", { name: "Ajouter", exact: true }).click();
  await p.getByText("Assemblée annuelle").waitFor();
  await vue("societe");
  await p.getByRole("link", { name: "Modifier" }).click();
  await p.fill("input[name=siren]", "123 456 789");
  await p.getByRole("button", { name: "Enregistrer" }).click();
  await p.getByRole("alert").filter({ hasText: "SIREN" }).waitFor();
  ok("SIREN impossible refusé", true);
  await p.fill("input[name=siren]", "732 829 320");
  await p.getByRole("button", { name: "Enregistrer" }).click();
  await p.getByRole("heading", { level: 1, name: societe }).waitFor();
  await p.goto(BASE + "/cabinet/societes?q=732+829+320");
  ok("société retrouvée par son SIREN", await bientot(async () => (await p.locator("main ul > li").count()) === 1));
  await vue("societes");
  await p.goto(BASE + "/cabinet/societes?tri=echeance");
  ok("prochaines échéances", await bientot(async () => (await p.locator("main ul > li").count()) === 1));
  await p.goto(BASE + "/cabinet");
  ok("accueil : échéance comptée", await bientot(async () => /1\s*échéance sous 30 jours/.test(await p.locator("main").innerText())));

  // Documents
  await p.goto(BASE + "/cabinet/documents?q=" + encodeURIComponent(`boreal ${MODE}`));
  ok("documents : retrouvé par le nom de la société", await bientot(async () => (await p.locator("main ul > li").count()) === 1));
  await vue("documents");
  await p.goto(BASE + "/cabinet/documents?type=extrait_kbis");
  await p.getByText("Aucun document trouvé").waitFor();
  ok("documents : filtre par type", true);

  // Fiche à la main, puis suppression
  await p.goto(BASE + "/cabinet/clients/nouveau");
  await p.selectOption("select", "morale");
  await p.fill("input[name=nom]", `Holding du Port ${MODE}`);
  await p.getByRole("button", { name: "Enregistrer" }).click();
  await p.getByRole("heading", { level: 1, name: /Holding du Port/ }).waitFor();
  await p.getByRole("button", { name: "Supprimer cette fiche" }).click();
  await p.getByRole("button", { name: "Supprimer", exact: true }).click();
  await p.waitForURL("**/cabinet/clients");
  ok("fiche sans formalité supprimée", await bientot(async () => (await p.getByText(`Holding du Port ${MODE}`).count()) === 0));
  for (const chemin of ["clients", "societes"]) {
    const r = await p.goto(`${BASE}/cabinet/${chemin}/${crypto.randomUUID()}`);
    ok(`${chemin} : fiche inconnue, 404`, r.status() === 404);
  }
  ok("aucune erreur de page", errs.length === 0, errs);
  await b.close();
}

async function droits() {
  const [a, g, lea, admin] = await Promise.all(["cabinet.beta", "cabinet.gamma", "equipe.lea", "cabinet.alpha"].map(co));
  const anon = createClient(url, key, { auth: { persistSession: false } });
  // Deux ouvertures simultanées, même nom et même e-mail : une seule fiche.
  const [d1, d2] = await Promise.all([ouvrir(a, { company_name: "Testard Conseil" }), ouvrir(a, { company_name: "TESTARD CONSEIL SASU" })]);
  ok("deux ouvertures simultanées acceptées", !d1.error && !d2.error, [d1, d2]);
  const { data: dossiers } = await a.from("dossiers").select("id, client_id, societe_id").in("id", [d1.id, d2.id]);
  const { client_id, societe_id } = dossiers[0];
  ok("→ une seule fiche client et une seule société", dossiers.every((d) => d.client_id === client_id && d.societe_id === societe_id) && client_id && societe_id, dossiers);
  const autre = await ouvrir(g);
  const chezG = (await g.from("dossiers").select("client_id").eq("id", autre.id).single()).data.client_id;
  ok("même personne dans deux cabinets : deux fiches", chezG && chezG !== client_id);

  await a.from("notes_cabinet").insert({ cabinet_id: a.cab, client_id, texte: "Note privée" });
  await a.from("echeances").insert({ cabinet_id: a.cab, societe_id, libelle: "Test", le: "2030-01-01" });
  const tables = ["clients", "societes", "clients_societes", "notes_cabinet", "echeances", "fiches_distinctes", "repertoire_clients", "repertoire_societes"];
  for (const [qui, c] of [["autre cabinet", g], ["équipe", lea], ["administration", admin], ["sans connexion", anon]]) {
    const vus = await Promise.all(tables.map(async (t) => ((await c.from(t).select("*").eq("cabinet_id", a.cab)).data ?? []).length));
    ok(`${qui} : ne lit rien du répertoire`, vus.every((n) => n === 0), vus);
  }
  ok("autre cabinet : bibliothèque fermée", ((await g.from("bibliotheque").select("id").eq("cabinet_id", a.cab)).data ?? []).length === 0);
  for (const cible of [{ p_dossier_id: d1.id }, { p_client_id: client_id }, { p_societe_id: societe_id }]) {
    ok("autre cabinet : historique vide", (await g.rpc("historique_cabinet", cible)).data?.length === 0);
    ok("équipe : historique du cabinet vide", (await lea.rpc("historique_cabinet", cible)).data?.length === 0);
  }
  ok("historique sans cible : vide", (await a.rpc("historique_cabinet", {})).data?.length === 0);
  ok("historique sans connexion : refusé", !!(await anon.rpc("historique_cabinet", { p_dossier_id: d1.id })).error);
  const { data: histoire } = await a.rpc("historique_cabinet", { p_client_id: client_id });
  ok("historique : seulement les faits prévus, sans détail technique", histoire.length >= 2 && histoire.every((h) => !("detail" in h) && !("message_human" in h) && !["document_lecture_echouee", "document_type_corrige"].includes(h.type)), histoire);
  ok("le journal complet reste fermé au cabinet", ((await a.from("dossier_events").select("id")).data ?? []).length === 0);

  const refuse = (l, r) => ok(l, !!r.error, r);
  refuse("client créé sans passer par la fonction : refusé", await a.from("clients").insert({ id: crypto.randomUUID(), cabinet_id: a.cab, nom: "x" }));
  refuse("fiche modifiée directement : refusé", await a.from("clients").update({ nom: "x" }).eq("id", client_id));
  refuse("dossier rangé chez le client d'un autre : refusé", await ouvrir(g, { client_id }));
  refuse("société choisie directement à l'ouverture : refusé", await ouvrir(a, { societe_id }));
  refuse("note chez un autre : refusée", await g.from("notes_cabinet").insert({ cabinet_id: a.cab, client_id, texte: "x" }));
  refuse("note de son cabinet sur le client d'un autre : refusée", await g.from("notes_cabinet").insert({ cabinet_id: g.cab, client_id, texte: "x" }));
  refuse("note sur le dossier d'un autre : refusée", await g.from("notes_cabinet").insert({ cabinet_id: g.cab, dossier_id: d1.id, texte: "x" }));
  refuse("échéance sur la société d'un autre : refusée", await g.from("echeances").insert({ cabinet_id: g.cab, societe_id, libelle: "x", le: "2030-01-01" }));
  refuse("lien entre deux cabinets : refusé", await g.from("clients_societes").insert({ cabinet_id: g.cab, client_id: chezG, societe_id }));
  refuse("fiches de deux cabinets : jamais réunies", await g.rpc("fusionner_clients", { p_garder: chezG, p_retirer: client_id }));
  refuse("fiche d'un autre : modification refusée", await g.rpc("enregistrer_client", { p_id: client_id, p_fiche: { nature: "personne", nom: "Pris" }, p_version: new Date().toISOString() }));
  refuse("équipe : ne tient pas le répertoire", await lea.rpc("enregistrer_client", { p_id: crypto.randomUUID(), p_fiche: { nature: "personne", nom: "x" } }));
  refuse("fiche avec formalité : suppression refusée", await a.rpc("supprimer_fiche", { p_genre: "client", p_id: client_id }));
  await g.rpc("supprimer_fiche", { p_genre: "client", p_id: client_id });
  ok("fiche d'un autre : suppression sans effet", (await a.from("clients").select("id").eq("id", client_id)).data.length === 1);
  await g.from("notes_cabinet").delete().eq("client_id", client_id);
  ok("note d'un autre : suppression sans effet", (await a.from("notes_cabinet").select("id").eq("client_id", client_id)).data.length === 1);

  // Deux personnes modifient la même fiche.
  const { data: fiche } = await a.from("clients").select("updated_at").eq("id", client_id).single();
  const modifier = (telephone) => a.rpc("enregistrer_client", { p_id: client_id, p_fiche: { nature: "personne", nom: "Jean Testard", email: "jean@exemple.fr", telephone }, p_version: fiche.updated_at });
  const deux = await Promise.all([modifier("1"), modifier("2")]);
  ok("deux modifications simultanées : une seule passe, l'autre est prévenue", deux.filter((r) => !r.error).length === 1 && deux.some((r) => r.error?.code === "LG409"), deux);
  const id = crypto.randomUUID();
  const creer = () => a.rpc("enregistrer_client", { p_id: id, p_fiche: { nature: "personne", nom: "Envoi répété" } });
  await creer();
  ok("création renvoyée après une coupure : sans effet", !(await creer()).error && (await a.from("clients").select("id").eq("nom", "Envoi répété")).data.length === 1);
  const { data: trace } = await admin.from("dossier_events").select("event_type, detail, message_human").eq("cabinet_id", a.cab).in("event_type", ["client_cree", "client_modifie"]);
  ok("journal : chaque acte une fois, sans nom ni coordonnée", trace.filter((t) => t.detail.client_id === id).length === 1 && !/Testard|Envoi|exemple/.test(JSON.stringify(trace)), trace);
}

/** Un scan n'est reconnu qu'une fois : ni un second dépôt, ni un type corrigé ne relancent l'OCR. */
async function relectures() {
  const [a, g, admin] = await Promise.all(["cabinet.beta", "cabinet.gamma", "cabinet.alpha"].map(co));
  const session = async (c, compte) => {
    const b = await chromium.launch(navigateur);
    const p = await b.newPage();
    await p.goto(BASE + "/connexion");
    await p.fill("#email", `test.${compte}@legalgo-test.local`);
    await p.fill("#password", pw);
    await p.click("button[type=submit]");
    await p.waitForURL("**/cabinet");
    const lire = (documentId) => p.evaluate((id) => fetch("/api/lecture", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ documentId: id, mode: "locale" }) }).then((r) => r.status), documentId);
    return { b, lire };
  };
  // Contenu propre à ce passage : aucune autre suite n'a pu le déposer.
  const scan = Buffer.concat([fs.readFileSync(piece("A-depot.scan.pdf")), Buffer.from(`\n% ${crypto.randomUUID()}\n`)]);
  const deposer = async (c, dossier) => {
    const chemin = `${c.cab}/${dossier}/${crypto.randomUUID()}-scan.pdf`;
    const envoi = await c.storage.from("documents").upload(chemin, scan, { contentType: "application/pdf" });
    const { data, error } = await c.from("documents").insert({ dossier_id: dossier, cabinet_id: c.cab, storage_path: chemin, original_filename: "scan.pdf", uploaded_by: c.uid, content_type: "application/pdf", size_bytes: scan.length }).select("id").single();
    if (envoi.error || error) throw envoi.error ?? error;
    return data.id;
  };
  const lu = async (c, id) => bientot(async () => (await c.from("document_analyses").select("status").eq("document_id", id).maybeSingle()).data?.status === "terminee");
  const traces = async (id) => (await admin.from("dossier_events").select("detail").eq("event_type", "document_lu").eq("detail->>document_id", id).order("created_at")).data.map(({ detail }) => detail);
  const [sa, sg] = await Promise.all([session(a, "cabinet.beta"), session(g, "cabinet.gamma")]);
  const [d, dg] = [await ouvrir(a), await ouvrir(g)];
  const [un, deux, chezG] = [await deposer(a, d.id), await deposer(a, d.id), await deposer(g, dg.id)];
  await sa.lire(un);
  ok("scan lu", await lu(a, un));
  await sa.lire(deux);
  ok("même fichier déposé deux fois : lu", await lu(a, deux));
  const [t1, t2] = [(await traces(un))[0], (await traces(deux))[0]];
  ok("première lecture : reconnaissance complète", !t1.texte_repris && t1.pages.some((p) => p.methode === "ocr"), t1);
  ok("second dépôt : texte repris, au moins trois fois plus rapide", t2.texte_repris === true && t2.duree_ms * 3 < t1.duree_ms, [t1.duree_ms, t2.duree_ms]);
  const resultats = (await a.from("document_analyses").select("result").in("document_id", [un, deux])).data.map(({ result }) => JSON.stringify(result));
  ok("même résultat", resultats.length === 2 && resultats[0] === resultats[1]);
  await sg.lire(chezG);
  ok("autre cabinet, même fichier : lu", await lu(g, chezG));
  ok("autre cabinet : rien n'est repris du premier", !(await traces(chezG))[0].texte_repris);
  ok("textes gardés : illisibles directement", !!(await a.schema("interne").from("textes_lus").select("*")).error);
  ok("textes gardés : demande non signée refusée", !!(await a.rpc("reprendre_texte", { p_ordre: "{}", p_signature: "x" })).error);
  console.log("durées", t1.duree_ms, t2.duree_ms);
  await Promise.all([sa.b.close(), sg.b.close()]);
}

(async () => {
  if (MODE !== "iPhone") await Promise.all([ecrans().then(droits), relectures()]);
  else await ecrans();
  if (bad) process.exitCode = 1;
})().catch((e) => {
  console.log("FATAL", e.message);
  process.exit(1);
});
