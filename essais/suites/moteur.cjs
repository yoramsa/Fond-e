const { chromium, devices } = require("playwright");
const fs = require("fs");
const { BASE, pw, DIR, piece, mode: MODE, navigateur, dossierAlpha } = require("../outils.cjs");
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
    await p.waitForURL("**/cabinet");
  };
  await login(tel ? "gamma" : "delta");
  const shot = (x) => p.screenshot({ path: `${DIR}/n-${M}-${x}.png`, fullPage: true });
  const fits = async (x) =>
    ok(x + " : sans débordement", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const main = async () => (await p.locator("main").innerText()).replace(/[\u00a0\u202f]/g, " ");
  const ouvrir = () => p.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
  const row = (x) => p.locator('[class*="docRow"]').filter({ hasText: x });
  const att = async (l) => {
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
    p.waitForFunction(() => !document.body.innerText.includes("Lecture en cours"), null, {
      timeout: 180000,
      polling: 500,
    });
  const deposer = async (fs2) => {
    await p.locator("input[type=file]").setInputFiles(fs2);
    for (const f of fs2) await row(f.split("/").pop()).waitFor({ timeout: 60000 });
    await fin();
  };

  await p.goto(BASE + "/cabinet/dossiers/nouveau");
  await p.selectOption("#formality_type", "creation_sasu");
  await p.fill("#client_full_name", "Camille Durantin");
  await p.fill("#client_email", "camille@exemple.fr");
  await p.fill("#company_name", "Atelier Boréal");
  await p.getByText("Oui, Légalgo lui demande").click();
  await p.getByRole("button", { name: "Confier la formalité" }).click();
  await p.waitForURL(/dossiers\/[0-9a-f-]{36}$/, { timeout: 60000 });
  const url = p.url().replace("/cabinet/", "/equipe/");
  await p.getByRole("button", { name: "Se déconnecter" }).click();
  await p.waitForURL("**/connexion");
  await p.fill("#email", "test.equipe.lea@legalgo-test.local");
  await p.fill("#password", pw);
  await p.click("button[type=submit]");
  await p.waitForURL("**/equipe");
  await p.goto(url);
  let t = await main();
  ok("dossier vide : 2 documents à fournir, pas plus", /2 à fournir/.test(t) && !/manquant/i.test(t), t);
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
  await p.getByText("Réponse : oui").waitFor();
  await p.waitForTimeout(500);
  await chk("Autorisation, diplôme", "À fournir");
  await act.getByRole("button", { name: /Modifier/ }).click();
  await act.getByRole("button", { name: "Oui" }).waitFor();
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
  await chk("Projet de statuts", "À vérifier");
  await fits("fiche");
  await p.reload();
  await shot("2-fiche");
  await ouvrir();
  t = await main();
  ok("comparaisons affichées", t.includes("Cohérence entre les documents") && /Identité du président/.test(t));
  ok("aucun bouton IA (désactivée)", !/Demander l'aide d'une IA/.test(t));

  await row("A-statuts").getByRole("link", { name: "Statuts", exact: true }).click();
  await p.waitForURL(/documents\//);
  t = await main();
  ok(
    "informations et provenance",
    /ATELIER BORÉAL/.test(t) && /1 000 €/.test(t) && /Page 1/.test(t) && /texte du fichier/.test(t),
    t,
  );
  ok("lu sur notre serveur, rien à une IA", t.includes("Rien n'a été envoyé à une IA"));
  ok("contrôles visibles", /Cohérence du capital/.test(t) && /100 × 10 € = 1 000 €/.test(t), t);
  await fits("détail");
  await shot("3-detail-statuts");
  const lien = await p.getByRole("link", { name: "Ouvrir" }).getAttribute("href");
  const rep = await ctx.request.get(BASE + lien);
  ok("ouverture du PDF privé", rep.status() === 200 && /pdf/.test(rep.headers()["content-type"]), rep.status());
  const sig = p.getByRole("group", { name: "Signature" });
  await sig.getByRole("button", { name: "Non" }).click();
  await p.getByText("Réponse : non").waitFor();
  ok("signature : non, sans anomalie", (await main()).includes("Ce n'est pas une anomalie"));
  await p.getByRole("button", { name: "Corriger : Durée" }).click();
  await p.getByRole("textbox", { name: "Durée" }).fill("abc");
  await p.getByRole("button", { name: "Enregistrer" }).click();
  await p.getByRole("alert").filter({ hasText: "Valeur non valable" }).waitFor();
  ok("valeur absurde refusée", true);
  await p.getByRole("textbox", { name: "Durée" }).fill("50");
  await p.getByRole("button", { name: "Enregistrer" }).click();
  await p.getByText("Validé par une personne").waitFor();
  ok("correction enregistrée, lecture conservée", /lu « 99/.test(await main()), await main());
  await p.getByRole("button", { name: "Revenir à la lecture" }).click();
  await p.getByText("Validé par une personne").waitFor({ state: "detached" });
  ok("correction annulée", true);
  await p.goto(url);
  await chk("Projet de statuts", "Trouvé");
  await chk("Attestation de dépôt", "Trouvé");
  await chk("Statuts datés et signés", "À signer");
  await chk("Attestation de parution", "À venir");

  await row("cni.heic").getByRole("link", { name: "Pièce d'identité", exact: true }).click();
  await p.waitForURL(/documents\//);
  t = await main();
  ok("carte expirée signalée", t.includes("Expirée depuis le 01/03/2025"), t);
  ok("OCR indiqué avec sa confiance", /reconnaissance de caractères/.test(t) && /% de confiance/.test(t));
  ok("carte sans bande optique : dit clairement", t.includes("Bande de lecture optique non lue"), t.slice(-900));
  await shot("4-detail-identite");
  await p.goto(url);
  await row("A-energie").getByRole("link", { name: "Justificatif de domicile", exact: true }).click();
  await p.waitForURL(/documents\//);
  t = await main();
  ok("justificatif trop ancien", t.includes("plus de 3 mois"), t);
  const v = p.locator("main li").filter({ hasText: "Ancienneté du justificatif" }).first();
  await v.getByRole("button", { name: "J'ai vérifié" }).click();
  await v.getByText("Vérifié par une personne").waitFor();
  ok("doute levé par une personne", true);
  await v.getByRole("button", { name: "Annuler" }).click();
  await v.getByRole("button", { name: "J'ai vérifié" }).waitFor();
  ok("et rétabli", true);

  await p.goto(url);
  await row("recette.pdf").getByRole("combobox").selectOption("procuration");
  await fin();
  await row("recette.pdf").getByText("Procuration").first().waitFor();
  ok("type indiqué à la main", (await row("recette.pdf").innerText()).startsWith("Procuration"));
  await row("recette.pdf").getByRole("link", { name: "Procuration", exact: true }).click();
  await p.waitForURL(/documents\//);
  ok("informations absentes demandées", /Non trouvé/.test(await main()));
  await p.getByRole("combobox").selectOption("annuler");
  await p.getByText("Document non reconnu").waitFor({ timeout: 60000 });
  ok("correction de type annulée", true);
  await p.goto(url);
  await deposer([C("B-passeport.photo.jpg")]);
  await row("B-passeport").getByRole("link").first().click();
  await p.waitForURL(/documents\//);
  t = await main();
  ok("passeport : clés de contrôle exactes", t.includes("Clés de contrôle des dates exactes"), t);
  ok("autre personne que le client : signalé", /Client du dossier/.test(t) && /Différent/.test(t), t.slice(-900));
  await p.goto(url);
  await p.goto(BASE + "/equipe?q=" + (await p.locator("main").innerText()).match(/LG-\d+-\d+/)[0]);
  await fits("tableau");
  await shot("5-tableau");
  ok(
    "tableau : état réel",
    /point|demander|vérifier|contradiction/.test(await p.locator(`a[href$="${url.split("/").pop()}"]`).innerText()),
  );
  const alt = await ctx.request.get(url.replace("/equipe/", "/console/"), { maxRedirects: 0 }).catch(() => null);
  ok(
    "console refusée au cabinet",
    (alt && [302, 303, 307, 308].includes(alt.status())) || /Tableau|Dossiers/.test((await alt?.text()) ?? ""),
    alt?.status(),
  );

  await p.getByRole("button", { name: "Se déconnecter" }).click();
  await p.waitForURL("**/connexion");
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
  const j = await p.locator("[class*=journal]").first().textContent();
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
    t.includes("Conformes à leur version") && /123 règles/.test(t),
    t.slice(0, 300),
  );
  await fits("règles");
  await shot("8-regles");
  await p.locator("summary").filter({ hasText: "Reconnaître : statuts" }).click();
  t = await main();
  ok("règle rejouée à l'instant", t.includes("Vérifiée à l'instant") && t.includes("v1 · "));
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
