const { chromium, devices } = require("playwright");
const { passerCode } = require("../second-code.cjs");
const fs = require("fs");
const { BASE, pw, DIR, piece, mode: MODE, navigateur, preparer, sortir } = require("../outils.cjs");
const F = piece,
  C = piece;
let bad = 0,
  n = 0;
const ok = (l, p, x = "") => {
  n++;
  if (!p) bad++;
  console.log(p ? "PASS" : "FAIL", l, p ? "" : "→ " + String(x).slice(0, 700));
};
(async () => {
  const b = await chromium.launch(navigateur);
  const M = MODE || "ordinateur",
    tel = M === "iPhone";
  const ctx = await b.newContext({
    ...(tel ? devices["iPhone 13"] : { viewport: { width: 1280, height: 850 } }),
    locale: "fr-FR",
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(25000);
  const errs = [];
  global.pg = p;
  p.on("pageerror", (e) => errs.push(e.message));
  const ia = [];
  p.on("request", (r) => {
    if (/anthropic|openai|mistral/.test(r.url())) ia.push(r.url());
  });
  await p.goto(BASE + "/connexion");
  const login = async (u) => {
    await p.fill("#email", `test.cabinet.${u}@legalgo-test.local`);
    await p.fill("#password", pw);
    await p.click("button[type=submit]");
    await passerCode(p, pw, `test.cabinet.${u}@legalgo-test.local`);
    await p.waitForURL("**/cabinet");
  };
  await login(tel ? "gamma" : "delta");
  const shot = (x) => p.screenshot({ path: `${DIR}/n-${M}-${x}.png`, fullPage: true });
  const fits = async (x) =>
    ok(x + " : sans débordement", await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  const main = async () => {
    await p.locator("main h1:visible, main h2:visible").first().waitFor();
    await p.locator("main").getByText("Chargement", { exact: true }).first().waitFor({ state: "detached" });
    return (await p.locator("main").innerText()).replace(/[\u00a0\u202f]/g, " ").replace(/\u2060/g, "");
  };
  const ouvrir = () => p.evaluate(() => document.querySelectorAll("main details").forEach((d) => (d.open = true)));
  const row = (x) => p.locator('[class*="docRow"]').filter({ hasText: x });
  // Une page par sujet : documents, pièces attendues.
  const aller = async (suite) => {
    if (p.url() !== url + suite) await p.goto(url + suite);
    await p.locator("main h2:visible").first().waitFor();
  };
  const att = async (l) => {
    await aller("/informations");
    await ouvrir();
    return (
      await p
        .locator("section,div")
        .filter({ has: p.getByRole("heading", { name: "Documents de la formalité" }) })
        .last()
        .locator("li")
        .filter({ hasText: l })
        .first()
        .innerText()
    )
      .replace(/\s+/g, " ")
      .trim();
  };
  const chk = async (l, s) => {
    const x = await att(l);
    ok(`${l} : ${s}`, x.endsWith(s), x);
  };
  const fin = () =>
    p.waitForFunction(() => !/Lecture en cours|Légalgo lit/.test(document.body.innerText), null, {
      timeout: 180000,
      polling: 500,
    });
  const deposer = async (fs2) => {
    await aller("/documents");
    await p.locator("input[type=file]").setInputFiles(fs2);
    for (const f of fs2) await row(f.split("/").pop()).waitFor({ timeout: 60000 });
    await fin();
  };

  await p.goto(BASE + "/cabinet/dossiers/nouveau");
  await preparer(p, { nom: "Camille Durantin", email: "camille@exemple.fr", societe: "Atelier Boréal", contact: "oui" });
  await p.getByRole("button", { name: "Confier à Légalgo" }).click();
  await p.waitForURL(/dossiers\/[0-9a-f-]{36}$/, { timeout: 60000 });
  const url = p.url().replace("/cabinet/", "/equipe/");
  await sortir(p);
  await p.fill("#email", "test.equipe.lea@legalgo-test.local");
  await p.fill("#password", pw);
  await p.click("button[type=submit]");
  await passerCode(p, pw, "test.equipe.lea@legalgo-test.local");
  await p.waitForURL("**/equipe");
  await aller("/documents");
  ok("dossier sans document : dit clairement", (await main()).includes("Aucun document pour l'instant"));
  await fits("documents vides");
  await shot("0-vide");
  await aller("/informations");
  let t = await main();
  ok("dossier vide : 3 documents à fournir, pas plus", /3 à fournir/.test(await p.locator("main").textContent()) && !/manquant/i.test(t), t);
  await chk("Statuts datés et signés", "À venir");
  await chk("Attestation de dépôt", "À venir");
  await chk("Attestation de parution", "À venir");
  await chk("Extrait Kbis de la société créée", "À venir");
  await chk("Projet de statuts", "À venir");
  await chk("Pièce d'identité du président", "À fournir");
  await chk("Justificatif du siège", "À fournir");
  await fits("fiche vide");
  await shot("1-vide");
  await p.reload();
  await shot("1-vide-ferme");
  await ouvrir();
  const act = p.locator("main li").filter({ hasText: "Autorisation, diplôme" }).last();
  await act.getByRole("button", { name: "Oui" }).click();
  await act.locator("button[aria-pressed=true]", { hasText: "Oui" }).waitFor();
  await chk("Autorisation, diplôme", "À fournir");
  // La même réponse, une seconde fois, est retirée.
  await act.getByRole("button", { name: "Oui" }).click();
  await act.locator("button[aria-pressed=true]").waitFor({ state: "detached" });
  await chk("Autorisation, diplôme", "À préciser");

  let t0 = Date.now();
  await deposer([F("cni.heic"), C("A-energie.ombre.jpg")]);
  console.log("  lecture HEIC + photo :", Date.now() - t0, "ms");
  t = await main();
  ok(
    "HEIC reconnu",
    (await row("cni.heic").innerText()).includes("Pièce d'identité"),
    await row("cni.heic").innerText(),
  );
  ok(
    "photo ombrée reconnue",
    (await row("A-energie").innerText()).includes("Justificatif de domicile"),
    await row("A-energie").innerText(),
  );
  await chk("Pièce d'identité du président", "À remplacer");
  await chk("Justificatif du siège", "À remplacer");
  await chk("Statuts datés et signés", "À venir");
  t0 = Date.now();
  await deposer([
    C("A-statuts.natif.pdf"),
    C("A-depot.scan.pdf"),
    F("souscripteurs.docx"),
    F("recette.pdf"),
    F("ancien.doc"),
    F("abime.pdf"),
    F("photo.jpg"),
  ]);
  console.log("  lecture de 7 fichiers :", Date.now() - t0, "ms");
  for (const [f, l] of [
    ["A-statuts", "Statuts"],
    ["A-depot", "Attestation de dépôt des fonds"],
    ["souscripteurs.docx", "Liste des souscripteurs"],
  ])
    ok(`${f} : ${l}`, (await row(f).innerText()).startsWith(l), await row(f).innerText());
  ok("document hors sujet non rattaché", (await row("recette.pdf").innerText()).includes("Document non reconnu"));
  ok(
    ".doc expliqué sans relance",
    (await row("ancien.doc").innerText()).includes("Ancien format Word") &&
      !(await row("ancien.doc").innerText()).includes("Relancer"),
  );
  ok(
    "PDF abîmé expliqué",
    (await row("abime.pdf").innerText()).includes("semble abîmé"),
    await row("abime.pdf").innerText(),
  );
  ok("image abîmée expliquée", /abîmé/.test(await row("photo.jpg").innerText()), await row("photo.jpg").innerText());
  await fits("documents");
  await shot("2-documents");
  await chk("Projet de statuts", "À vérifier");
  await fits("informations");
  await aller("/documents");
  await shot("2-fiche");
  await ouvrir();
  t = await main();
  ok("comparaisons affichées", t.includes("Cohérence entre les documents") && /Identité du président/.test(await p.locator("main").textContent()));
  ok("aucun bouton IA (désactivée)", !/Demander l'aide d'une IA/.test(t));

  const deplier = () => p.evaluate(() => document.querySelectorAll("main details").forEach((d) => (d.open = true)));
  const infos = async () => (await p.locator("main").textContent()).replace(/[\u00a0\u202f]/g, " ").replace(/\u2060/g, "");
  await row("A-statuts").getByRole("link").first().click();
  await p.waitForURL(/documents\/./);
  await p.getByText("Ce fichier", { exact: true }).waitFor();
  await deplier();
  await p.getByRole("button", { name: /^Montrer dans le document : .*[Cc]apital/ }).first().click();
  t = await infos();
  ok(
    "informations et provenance",
    /ATELIER BORÉAL/.test(t) && /1 000 €/.test(t) && /Page 1/.test(t) && /texte du fichier/.test(t),
    t,
  );
  ok("lu sur notre serveur, rien à une IA", t.includes("rien n'a été envoyé à une IA"), t);
  ok("contrôles visibles", /Cohérence du capital/.test(t) && /100 × 10 € = 1 000 €/.test(t), t);
  // Le vrai PDF est dessiné dans la page, avec le passage lu surligné.
  await p.locator('section[aria-label^="Document :"] canvas').first().waitFor();
  await p.waitForTimeout(700);
  ok("le PDF est affiché, passage lu surligné", (await p.locator('section[aria-label^="Document :"] [class*=actif]').count()) > 0);
  await fits("vérification");
  await shot("3-detail-statuts");
  const lien = await p.getByRole("link", { name: "Ouvrir le fichier" }).getAttribute("href");
  const rep = await ctx.request.get(BASE + lien);
  ok("ouverture du PDF privé", rep.status() === 200 && /pdf/.test(rep.headers()["content-type"]), rep.status());
  const statuts = p.url().split("?")[0];
  await p.getByRole("group", { name: "Ce document est-il signé ?" }).or(p.locator("main [role=group]").filter({ hasText: "Pas encore" })).first().getByRole("button", { name: "Pas encore" }).click();
  await p.waitForURL((u) => !u.href.startsWith(statuts));
  ok("une réponse mène au point suivant", true);
  await p.goto(statuts);
  await p.getByText("Ce fichier", { exact: true }).waitFor();
  await deplier();
  ok("signature : non, sans anomalie", /Réponse : non/.test(await infos()), await infos());
  await p.getByRole("button", { name: "Corriger : Durée" }).click();
  await p.getByRole("textbox", { name: "Durée" }).fill("abc");
  await p.getByRole("button", { name: "Enregistrer" }).click();
  await p.getByRole("alert").filter({ hasText: "Valeur non valable" }).waitFor();
  ok("valeur absurde refusée", true);
  await p.getByRole("textbox", { name: "Durée" }).fill("50");
  await p.getByRole("button", { name: "Enregistrer" }).click();
  await p.getByRole("textbox", { name: "Durée" }).waitFor({ state: "detached" });
  const duree = p.getByRole("button", { name: "Montrer dans le document : Durée" });
  ok("correction enregistrée", /50/.test(await duree.innerText()), await duree.innerText());
  await duree.click();
  const revenir = p.getByRole("button", { name: /Revenir à la lecture/ });
  ok("lecture d'origine conservée", /99/.test(await revenir.innerText()), await revenir.innerText());
  await revenir.click();
  await revenir.waitFor({ state: "detached" });
  ok("correction annulée", /99/.test(await duree.innerText()), await duree.innerText());
  await chk("Projet de statuts", "Trouvé");
  await chk("Attestation de dépôt", "Trouvé");
  await chk("Statuts datés et signés", "À signer");
  await chk("Attestation de parution", "À venir");

  const fiche = async (x) => {
    await aller("/documents");
    await row(x).getByRole("link").first().click();
    await p.waitForURL(/documents\/./);
    await p.getByText("Ce fichier", { exact: true }).waitFor();
    await deplier();
  };
  await fiche("cni.heic");
  // Chaque point du document est une question ; on les parcourt toutes.
  t = "";
  const debut = p.url().split("?")[0];
  for (let i = 0; i < 6 && p.url().startsWith(debut); i++) {
    await deplier();
    t += await infos();
    const suite = p.getByRole("link", { name: "Point suivant" }).first();
    if (!(await suite.count())) break;
    const ici = p.url();
    await suite.click();
    await p.waitForURL((u) => u.href !== ici);
    await p.getByText(/Ce fichier|Les deux sont exactes/).first().waitFor();
  }
  ok("carte expirée signalée", t.includes("Expirée depuis le 01/03/2025"), t);
  await p.goto(debut);
  await p.getByText("Ce fichier", { exact: true }).waitFor();
  await deplier();
  await p.getByRole("button", { name: /^Montrer dans le document/ }).first().click();
  t = await infos();
  ok("OCR indiqué avec sa confiance", /lue sur l'image à \d+ %/.test(t), t);
  ok("carte sans bande optique : dit clairement", /[Bb]ande de lecture optique non lue/.test(t), t.slice(-900));
  await shot("4-detail-identite");
  await fiche("A-energie");
  t = await main();
  ok("justificatif trop ancien", t.includes("plus de 3 mois"), t);
  const energie = p.url().split("?")[0];
  await p.getByRole("button", { name: "Il convient quand même" }).click();
  await p.waitForURL((u) => !u.href.startsWith(energie));
  await p.goto(energie);
  await p.getByText("Ce fichier", { exact: true }).waitFor();
  await deplier();
  const annuler = p.getByRole("button", { name: "Vérifié par l'équipe. Annuler" });
  ok("doute levé par une personne", (await annuler.count()) === 1, await infos());
  await annuler.click();
  await p.getByRole("button", { name: "Il convient quand même" }).waitFor();
  ok("et rétabli", true);

  await fiche("recette.pdf");
  await p.getByRole("group", { name: "Type du document" }).getByRole("button", { name: /^Procuration/ }).click();
  await p.getByRole("status").filter({ hasText: "Procuration" }).or(p.locator("header").filter({ hasText: "Procuration" })).first().waitFor({ state: "attached", timeout: 60000 });
  await fin();
  await deplier();
  ok("informations absentes demandées", /Non trouvé|que lit-on/.test(await infos()), await infos());
  const recette = p.url().split("?")[0];
  await aller("/documents");
  ok("type indiqué à la main", /^Procuration/.test((await row("recette.pdf").getByRole("link").first().innerText()).trim()), await row("recette.pdf").innerText());
  ok("fichier lu : jamais annoncé « Non lu »", !(await row("recette.pdf").innerText()).includes("Non lu"), await row("recette.pdf").innerText());
  await p.goto(recette);
  await p.getByText("Ce fichier", { exact: true }).waitFor();
  await deplier();
  await p.getByRole("button", { name: "Changer le type, ou l'écarter" }).click();
  await p.getByRole("button", { name: "Laisser Légalgo reconnaître" }).click();
  await p.getByRole("button", { name: "Laisser Légalgo reconnaître" }).waitFor({ state: "detached", timeout: 60000 });
  await p.getByRole("heading", { name: "Quel est ce document ?" }).waitFor({ timeout: 60000 });
  await aller("/documents");
  await row("recette.pdf").getByText("Document non reconnu").waitFor({ timeout: 60000 });
  ok("correction de type annulée", true);
  // Un fichier illisible, classé par une personne : aucun contrôle n'a porté dessus, il n'est pas « En ordre ».
  await fiche("abime.pdf");
  await p.getByRole("group", { name: "Type du document" }).getByRole("button", { name: /^Autorisation/ }).click();
  await p.getByRole("status").filter({ hasText: "Autorisation" }).or(p.locator("header").filter({ hasText: "Autorisation" })).first().waitFor({ state: "attached", timeout: 60000 });
  await fin();
  await aller("/documents");
  t = await row("abime.pdf").innerText();
  ok("fichier illisible classé à la main : dit non lu", t.includes("Non lu, type indiqué par l'équipe") && !t.includes("En ordre"), t);
  await deposer([C("B-passeport.photo.jpg")]);
  await fiche("B-passeport");
  t = await infos();
  ok("passeport : clés de contrôle exactes", t.includes("Clés de contrôle des dates exactes"), t);
  await aller("/documents");
  t = await p.locator("main").textContent();
  ok("autre personne que le client : signalé", /Client du dossier/.test(t) && /Différent/.test(t), t.slice(-900));
  const ref = (await p.locator("main").textContent()).match(/LG-\d+-\d+/)[0];
  await p.goto(BASE + "/equipe?q=" + ref);
  await p.locator("main h1:visible").first().waitFor();
  await fits("tableau");
  await shot("5-tableau");
  ok(
    "tableau : état réel",
    (await p.locator(`main a[href*="${url.split("/").pop()}"]`).count()) > 0 && /1 dossier trouvé/.test(await main()),
    await main(),
  );
  const alt = await ctx.request.get(url.replace("/equipe/", "/console/"), { maxRedirects: 0 }).catch(() => null);
  ok(
    "console refusée au cabinet",
    (alt && [302, 303, 307, 308].includes(alt.status())) || /Tableau|Dossiers/.test((await alt?.text()) ?? ""),
    alt?.status(),
  );

  await sortir(p);
  await login("alpha");
  const interdit = await p.goto(url.replace("/equipe/", "/cabinet/"));
  ok("dossier d'un autre cabinet : introuvable", interdit.status() === 404, interdit.status());
  const fic = await ctx.request.get(BASE + lien);
  ok("fichier d'un autre cabinet : introuvable", fic.status() === 404, fic.status());
  await p.goto(url.replace("/equipe/", "/console/"));
  await p.getByText("Journal du dossier").waitFor();
  t = await main();
  ok(
    "journal : lecture sur notre serveur",
    t.includes("lu sur notre serveur : Statuts") && t.includes("« ancien.doc » a échoué"),
    t.slice(-1500),
  );
  const j = (await p.locator("[class*=journalItem]").allTextContents()).join("\n");
  ok("journal sans donnée personnelle lue", !/DURANTIN|Tilleuls|1 000/.test(j));
  ok(
    "journal : réponses humaines",
    /Signature constatée par l'équipe Légalgo : non/.test(j) &&
      /Information renseignée par l'équipe Légalgo\.\s*Durée/.test(j),
    j.slice(0, 900),
  );
  await fits("supervision dossier");
  await shot("6-supervision");
  ok("supervision : lecture seule", (await p.locator("main").getByRole("button").count()) === 0);
  await row("A-statuts").getByRole("link").first().click();
  await p.waitForURL(/console.*documents\//);
  await ouvrir();
  t = await main();
  ok(
    "règles et versions par valeur",
    /INF-CAPITAL v1/.test(t) && /CTL-CAPITAL v1/.test(t) && /REC-STATUTS v1/.test(t) && /points/.test(t),
    t,
  );
  await fits("supervision document");
  await shot("7-supervision-document");
  await p.goto(BASE + "/console/regles");
  t = await main();
  ok(
    "règles : conformes à leur version",
    t.includes("Conformes à leur version") && /187 règles/.test(t),
    t.slice(0, 300),
  );
  await fits("règles");
  await shot("8-regles");
  await p.locator("summary").filter({ hasText: "Reconnaître : statuts" }).click();
  t = await main();
  ok("règle rejouée à l'instant", t.includes("Vérifiée à l'instant") && /v1, \d\d\/\d\d\/\d{4}/.test(t));
  ok("aucun échec de règle", !/Échec de la vérification/.test(await p.locator("main").textContent()));
  await fits("règle ouverte");
  await p.locator("details[open]").screenshot({ path: `${DIR}/n-${M}-9-regle.png` });
  ok("aucun appel à une IA", ia.length === 0);
  ok("aucune erreur JavaScript", !errs.length, errs.join("|"));
  await b.close();
  console.log(M, bad ? bad + " ÉCHEC(S) sur " + n : "TOUT PASSE : " + n);
})().catch(async (e) => {
  console.error("FATAL", e.message.slice(0, 900));
  if (global.pg) {
    await pg.screenshot({ path: DIR + "/n-fatal-" + MODE + ".png", fullPage: true }).catch(() => {});
    console.log((await pg.locator("body").innerText()).slice(0, 1800));
  }
  process.exit(1);
});
