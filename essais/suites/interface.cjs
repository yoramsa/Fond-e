const { chromium, devices } = require("playwright");
const { passerCode } = require("../second-code.cjs");
const fs = require("fs");
const { BASE, pw, DIR, piece, mode: MODE, navigateur, dossierAlpha, preparer, sortir } = require("../outils.cjs");
const F = piece,
  C = piece;
let bad = 0;
const ok = (l, p, x = "") => {
  if (!p) bad++;
  console.log(p ? "PASS" : "FAIL", l, x);
};
const pdf = (name, mb) => ({
  name,
  mimeType: "application/pdf",
  buffer: Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(Math.round(mb * 1048576), 7)]),
});
const rows = (p) => p.locator('li:has(> button[aria-label^="Détails de"])');
(async () => {
  const b = await chromium.launch(navigateur);
  for (const [mode, opt, user] of [
    ["ordinateur", { viewport: { width: 1280, height: 850 } }, "delta"],
    ["iPhone 13", { ...devices["iPhone 13"] }, "gamma"],
  ].filter((x) => !MODE || x[0].startsWith(MODE))) {
    console.log("---", mode);
    const errs = [];
    const ctx = await b.newContext({ ...opt, locale: "fr-FR" });
    const p = await ctx.newPage();
    p.setDefaultTimeout(25000);
    p.on("pageerror", (e) => errs.push(e.message));

    const shot = (n) => p.screenshot({ path: `${DIR}/v-${mode.split(" ")[0]}-${n}.png`, fullPage: true });
    const fits = async (n) =>
      ok(
        `${n} sans débordement horizontal`,
        await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
      );
    await p.goto(BASE + "/cabinet");
    ok("non connecté renvoyé vers connexion", p.url().includes("/connexion"));
    await fits("connexion");
    await p.fill("#email", `test.cabinet.${user}@legalgo-test.local`);
    await p.fill("#password", "mauvais-mdp");
    await p.click("button[type=submit]");
    await p.getByText("E-mail ou mot de passe incorrect").waitFor();
    ok("mauvais mot de passe refusé", true);
    await p.fill("#email", `test.cabinet.${user}@legalgo-test.local`);
    await p.fill("#password", pw);
    await p.click("button[type=submit]");
    await passerCode(p, pw, `test.cabinet.${user}@legalgo-test.local`);
    await p.waitForURL("**/cabinet");
    await p.locator("main h1:visible").first().waitFor();
    ok("connexion -> tableau de bord", true);
    await fits("tableau de bord");
    await p.getByRole("link", { name: "Confier une formalité" }).click();
    const client = `Client ${mode} ${Date.now() % 1e5}`;
    await preparer(p, {
      nom: client,
      contact: "non",
      fichiers: [
        pdf("statuts.pdf", 12),
        { name: "virus.exe", mimeType: "application/octet-stream", buffer: Buffer.from("x") },
      ],
    });
    ok("format interdit refusé avant envoi", await p.getByText("Type de fichier non pris en charge").isVisible());
    await p.getByRole("listitem").filter({ hasText: "virus.exe" }).getByRole("button", { name: /^Retirer/ }).click();
    await fits("formulaire");
    await shot("formulaire");
    // réponse de création perdue, puis relance
    let lost = 0;
    await p.route("**/cabinet/dossiers/nouveau", async (r) => {
      if (r.request().method() === "POST" && !lost) {
        lost = 1;
        await r.fetch();
        await r.abort("connectionreset");
      } else r.continue();
    });
    await p.getByRole("button", { name: "Confier à Légalgo" }).click();
    await p.getByText("Connexion interrompue. Vos informations").waitFor();
    ok("coupure à la création : message et saisie conservée", (await p.getByText("statuts.pdf").isVisible()) && /nouveau$/.test(p.url()));
    await p.getByRole("button", { name: "Confier à Légalgo" }).dblclick();
    await p.waitForURL(/dossiers\/[0-9a-f-]{36}$/, { timeout: 90000 });
    await p.getByRole("region", { name: "En ce moment" }).waitFor();
    ok("fiche : l'essentiel tient en moins de deux écrans", await p.evaluate(() => document.documentElement.scrollHeight <= 1200), await p.evaluate(() => document.documentElement.scrollHeight / innerHeight));
    await fits("fiche dossier");
    await shot("fiche");
    const fiche = p.url();
    await p.getByRole("link", { name: /^Documents \d/ }).click();
    await p.waitForURL(fiche + "/documents");
    // Le nom du fichier est dans les détails, montrés à la demande.
    const deplier = async () => {
      await rows(p).first().waitFor();
      for (const bouton of await rows(p).getByRole("button").all()) if ((await bouton.getAttribute("aria-expanded")) === "false") await bouton.click();
      await p.locator("main details").evaluateAll((l) => l.forEach((d) => (d.open = true)));
    };
    await deplier();
    ok(
      "fichier de 12 Mo déposé depuis le formulaire",
      (await rows(p).filter({ hasText: "statuts.pdf" }).count()) === 1,
      await rows(p).first().innerText(),
    );
    const url = p.url();
    // coupure réseau pendant l'envoi
    let n = 0;
    await p.route("**/storage/v1/object/documents/**", async (r) => {
      if (r.request().method() !== "POST") return r.continue();
      n++;
      if (n === 1) return r.abort("connectionreset");
      if (n === 2) {
        await r.fetch();
        return r.abort("connectionreset");
      }
      return r.continue();
    });
    await p.locator("input[type=file]").setInputFiles(pdf("justificatif.pdf", 2));
    await p.getByRole("button", { name: "Réessayer" }).waitFor();
    ok("envoi coupé : bouton Réessayer", true);
    await shot("coupure");
    await p.getByRole("button", { name: "Réessayer" }).click();
    await p.waitForTimeout(500);
    await p.getByRole("button", { name: "Réessayer" }).waitFor();
    ok("reçu mais réponse perdue : bouton Réessayer", true);
    await p.getByRole("button", { name: "Réessayer" }).click();
    await rows(p).filter({ has: p.getByRole("button", { name: "Détails de justificatif.pdf" }) }).first().waitFor();
    await p.waitForTimeout(1500);
    ok("reprise sans doublon", (await rows(p).filter({ has: p.getByRole("button", { name: "Détails de justificatif.pdf" }) }).count()) === 1, `${n} envois`);
    await p.unroute("**/storage/v1/object/documents/**");
    await p.locator("input[type=file]").setInputFiles(pdf("statuts.pdf", 0.1));
    await p.waitForFunction(() => document.querySelectorAll('li:has(> button[aria-label^="Détails de"])').length === 3);
    ok("même nom : les deux fichiers sont gardés", (await p.getByRole("button", { name: "Détails de statuts.pdf" }).count()) === 2);
    const dt = await p.evaluateHandle(() => {
      const d = new DataTransfer();
      d.items.add(new File(["%PDF-1.4 x"], "glisse.pdf", { type: "application/pdf" }));
      return d;
    });
    await p.locator('[class*="zone"]').dispatchEvent("drop", { dataTransfer: dt });
    await rows(p).filter({ has: p.getByRole("button", { name: "Détails de glisse.pdf" }) }).waitFor();
    ok("glisser-déposer", true);
    await p.reload();
    await deplier();
    const t = await p.locator("main").innerText();
    await p.waitForFunction(() => !/Lecture en cours|Légalgo lit les documents/.test(document.body.innerText), null, { timeout: 60000 });
    const tf = await p.locator("main").innerText();
    ok("cabinet : ses 4 documents, rangés", (await rows(p).count()) === 4 && tf.toUpperCase().includes("DOCUMENTS TRANSMIS"), tf.slice(0, 600));
    ok("aucun journal côté cabinet", !/journal|détail technique|métier|système/i.test(t));
    await fits("documents du dossier");
    await shot("fiche-documents");
    const [dl] = await Promise.all([
      p.waitForEvent("download"),
      p.getByRole("link", { name: "Télécharger statuts.pdf" }).last().click(),
    ]);
    const sz = fs.statSync(await dl.path()).size;
    ok(
      "téléchargement : nom et contenu intacts",
      dl.suggestedFilename() === "statuts.pdf" && sz === 12 * 1048576 + 9,
      `${dl.suggestedFilename()} ${sz}`,
    );
    ok("la page reste ouverte", p.url() === url);
    await p.goto(BASE + "/cabinet/formalites");
    await p.locator("main h1:visible").first().waitFor();
    ok(
      "un seul dossier créé malgré coupure et double clic",
      (await p.getByRole("link").filter({ hasText: client }).count()) === 1,
    );
    await shot("tableau");
    const r = await p.goto(BASE + "/cabinet/dossiers/" + dossierAlpha);
    ok("dossier d'un autre cabinet : 404", r.status() === 404 && !(await p.content()).includes("Camille Durantin"));
    await shot("404");
    for (const espace of ["documents", "suivi", "echanges", "informations"]) {
      const refus = await p.goto(`${BASE}/cabinet/dossiers/${dossierAlpha}/${espace}`);
      ok(`${espace} d'un autre cabinet : 404`, refus.status() === 404 && !(await p.content()).includes("Camille Durantin"));
    }
    ok("identifiant invalide : 404", (await p.goto(BASE + "/cabinet/dossiers/abc")).status() === 404);
    ok("statuts d'un autre cabinet : 404", (await p.goto(BASE + "/cabinet/dossiers/" + dossierAlpha + "/statuts")).status() === 404);
    await p.goto(BASE + "/console");
    ok("console interdite", p.url().endsWith("/cabinet"));
    await p.goto(BASE + "/console/dossiers/" + url.split("/").at(-2));
    ok("journal de son propre dossier interdit", p.url().endsWith("/cabinet"));
    await sortir(p);
    await p.goto(url);
    ok("déconnexion effective", p.url().includes("/connexion"));
    await p.goto(BASE + "/connexion");
    await p.fill("#email", "test.cabinet.alpha@legalgo-test.local");
    await p.fill("#password", pw);
    await p.click("button[type=submit]");
    await passerCode(p, pw, "test.cabinet.alpha@legalgo-test.local");
    await p.waitForURL("**/cabinet");
    await p.locator('summary[aria-label^="Compte de"]:visible').first().click();
    await p.getByRole("link", { name: "Supervision" }).click();
    await p.waitForURL("**/console");
    // Journal d'audit : une ligne ouvre son explication, puis son détail technique.
    await p.locator("main ol a").first().click();
    await p.getByText("Détail technique").last().click();
    ok("superviseur : console et détails dépliables", await p.locator("details[open] code").last().isVisible());
    await fits("console");
    await shot("console");
    await p.goto(BASE + "/console/incidents?q=" + encodeURIComponent("justificatif.pdf"));
    await p.locator("main h1:visible").first().waitFor();
    ok("supervision : l'envoi interrompu se retrouve par nom de fichier", (await p.locator("main").innerText()).includes("justificatif.pdf"), await p.locator("main").innerText());
    await fits("incidents");
    await shot("incidents");
    await p.goto(BASE + "/console/dossiers?q=" + encodeURIComponent(client));
    await p.getByText("Cabinets (").waitFor();
    await p.getByRole("link", { name: client }).first().click();
    await p.getByText("Journal du dossier").waitFor();
    const j = await p.locator("main").innerText();
    ok(
      "supervision : journal du dossier, métier et système",
      /n'a pas abouti/.test(j) && /SYSTÈME/i.test(j) && /MÉTIER/i.test(j) && j.includes(client),
    );
    await fits("dossier supervisé");
    ok(
      "journal entier visible, création comprise",
      /Dossier LG-\S+ créé pour/.test(j) &&
        (await p
          .locator("[class*=journalItem]")
          .first()
          .evaluate((e) => e.parentElement.scrollHeight <= e.parentElement.clientHeight + 1)),
    );
    await shot("supervision-dossier");
    await p.locator("main").getByRole("link", { name: "Dossiers", exact: true }).click();
    await p.getByText("Cabinets (").waitFor();
    ok("aucune erreur JavaScript", errs.length === 0, errs.join("|").slice(0, 300));
    await ctx.close();
  }
  await b.close();
  console.log(bad ? bad + " ÉCHEC(S)" : "TOUT PASSE");
})().catch((e) => {
  console.error("FATAL", e.message);
  process.exit(1);
});
