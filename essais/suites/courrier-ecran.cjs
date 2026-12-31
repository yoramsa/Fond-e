// Les e-mails dans les écrans : l'équipe, le cabinet, le client et la supervision, sur ordinateur et téléphone.
const { chromium, devices } = require("playwright");
const { passerCode } = require("../second-code.cjs");
const { randomUUID } = require("node:crypto");
const { BASE, url, key, pw, DIR, navigateur } = require("../outils.cjs");

let rates = 0;
const ok = (nom, vrai, detail = "") => {
  if (!vrai) rates += 1;
  console.log(`${vrai ? "PASS" : "FAIL"} ${nom}${vrai || detail === "" ? "" : ` -> ${String(detail).replace(/\s+/g, " ").slice(0, 400)}`}`);
};

(async () => {
  const { sql, connecter } = await import("../base.mjs");
  const { ouvrirCourrier } = await import("../courrier.mjs");
  const courrier = await ouvrirCourrier({ url, cle: key, site: BASE, essai: true });
  const b = await chromium.launch(navigateur);
  const errs = [];
  try {
    // Sans prestataire configuré, la base refuse la mise en service, même à l'administration.
    const admin = await connecter({ url, cle: key }, "test.cabinet.alpha@legalgo-test.local", pw);
    sql("select vault.update_secret(id, new_name => 'mis_de_cote') from vault.secrets where name = 'legalgo_courrier_url'");
    const refus = await admin.client.rpc("regler_courrier", { p_mode: "actif" });
    sql("select vault.update_secret(id, new_name => 'legalgo_courrier_url') from vault.secrets where name = 'mis_de_cote'");
    ok("sans prestataire configuré : mise en service refusée", refus.error?.code === "P0001", JSON.stringify(refus));
    const page = async (tel) => {
      const p = await (await b.newContext(tel ? devices["iPhone 13"] : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage();
      p.setDefaultTimeout(20000);
      p.on("pageerror", (e) => errs.push(e.message));
      p.on("console", (m) => m.type() === "error" && /Content Security|hydrat/i.test(m.text()) && errs.push(m.text().slice(0, 200)));
      return p;
    };
    const entrer = async (p, u, vers) => {
      await p.goto(BASE + "/connexion");
      await p.fill("#email", `${u}@legalgo-test.local`);
      await p.fill("#password", pw);
      await p.click("button[type=submit]");
      await passerCode(p, pw, `${u}@legalgo-test.local`);
      await p.waitForURL("**" + vers);
    };
    const T = async (p) => {
      await p.locator("main h1:visible, main h2:visible").first().waitFor();
      await p.waitForLoadState("networkidle");
      return (await p.locator("main").innerText()).replace(/[\u00a0\u202f]/g, " ").replace(/\u2060/g, "");
    };
    let num = 0;
    const vue = async (p, nom) => {
      ok(`${nom} : sans débordement`, await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      await p.screenshot({ path: `${DIR}/c-${String(++num).padStart(2, "0")}-${nom.replace(/[^\p{L}\d]+/gu, "-")}.png`, fullPage: true });
    };

    const alice = await connecter({ url, cle: key }, "test.cabinet.epsilon@legalgo-test.local", pw);
    const { cabinet_id } = (await alice.client.from("cabinet_members").select("cabinet_id").eq("user_id", alice.id).single()).data;
    const creer = async (societe, email) => {
      const id = randomUUID();
      const { error } = await alice.client.from("dossiers").insert({
        id, cabinet_id, formality_type: "creation_sasu", client_full_name: "Nour Belkacem", company_name: societe, client_email: email, created_by: alice.id, contact_autorise: true,
      });
      if (error) throw error;
      return id;
    };
    const id = await creer("Maison Belkacem", "nour@exemple.fr");
    const D = `${BASE}/equipe/dossiers/${id}`;

    const [eq, cab, adm, tel, telCab] = await Promise.all([page(), page(), page(), page(true), page(true)]);
    await Promise.all([entrer(eq, "test.equipe.lea", "/equipe"), entrer(cab, "test.cabinet.epsilon", "/cabinet"), entrer(adm, "test.cabinet.alpha", "/cabinet"), entrer(telCab, "test.cabinet.epsilon", "/cabinet")]);

    // 1. Mise en service : la supervision seule.
    await eq.goto(BASE + "/equipe/attente");
    let t = await T(eq);
    ok("équipe : pas en service, et rien pour l'activer", t.includes("Pas en service") && (await eq.getByRole("button", { name: "Mettre en service" }).count()) === 0, t);
    await adm.goto(BASE + "/console/technique");
    ok("supervision : sans liste, rien ne peut partir", (await T(adm)).includes("Aucune adresse autorisée"), await T(adm));
    await adm.getByRole("button", { name: "Changer les adresses d'essai" }).click();
    await adm.getByLabel("Adresses autorisées pendant les essais").fill("pas une adresse");
    await adm.getByRole("button", { name: "Enregistrer" }).click();
    await adm.getByText("20 adresses valables au plus").waitFor();
    await adm.getByLabel("Adresses autorisées pendant les essais").fill("nour@exemple.fr\nnour.belkacem@exemple.fr, test.cabinet.epsilon@legalgo-test.local");
    await adm.getByLabel("E-mails par jour, au plus").fill("8");
    await adm.getByRole("button", { name: "Enregistrer" }).click();
    await adm.getByText("3 adresses de test peuvent recevoir un e-mail, 8 par jour").waitFor();
    ok("supervision : liste et plafond enregistrés", true);
    await adm.getByRole("button", { name: "Mettre en service" }).click();
    await adm.getByText("En service.", { exact: true }).waitFor();
    await vue(adm, "supervision réglages");

    // 2. L'équipe valide, sans rien copier. Double clic.
    await eq.goto(D + "/demande");
    await eq.getByRole("button", { name: /^Valider/ }).first().dblclick();
    await eq.getByText("va recevoir un e-mail").waitFor();
    t = await T(eq);
    ok("après validation : rien à copier, aucun lien affiché", !/portail/.test(t) && (await eq.getByRole("button", { name: /Copier/ }).count()) === 0, t);
    ok("après validation : le cabinet est annoncé aussi", t.includes("Cabinet Lumière reçoit aussi un e-mail"), t);
    await vue(eq, "équipe demande validée");
    await courrier.calme();
    const recus = () => courrier.messages.filter(({ destinataire }) => destinataire === "nour@exemple.fr");
    ok("double clic : un seul e-mail au client", recus().length === 1, recus().length);
    const premier = recus()[0];
    ok("mode essai : l'e-mail le dit", premier.sujet.startsWith("[ESSAI] ") && premier.texte.startsWith("Message d'essai"), premier.sujet);
    for (const [nom, message] of [["client", premier], ["cabinet", courrier.messages.find(({ destinataire }) => destinataire.includes("epsilon"))]]) {
      if (!message) continue;
      const p = await page();
      await p.setViewportSize({ width: 700, height: 800 });
      await p.setContent(message.html);
      await p.screenshot({ path: `${DIR}/c-email-${nom}.png`, fullPage: true });
      await p.context().close();
    }

    await eq.goto(D + "/demandes");
    t = await T(eq);
    ok("demandes : heure d'envoi réelle et prochaine relance", /E-mail d'essai envoyé le .+ à \d+/.test(t) && t.includes("Prochaine relance le"), t);
    ok("demandes : « remis » n'est pas dit tant que ce n'est pas confirmé", !/, remis/.test(t));
    await vue(eq, "équipe demandes");
    await courrier.evenements([{ evenement_id: randomUUID(), communication_id: premier.id, reference: null, type: "remise", motif: null, survenu_le: new Date().toISOString() }]);
    await eq.reload();
    ok("demandes : remis, une fois confirmé", /, remis le/.test(await T(eq)));

    // 3. Un outil de sécurité ouvre le lien, exécute la page et ne touche à rien.
    const lien = premier.texte.match(/https?:\S+\/portail#[0-9a-f]{64}/)[0];
    const etat = () => sql(`select md5(string_agg(l::text, '')) || (select count(*) from public.dossier_events where dossier_id = '${id}') from public.liens_client l where dossier_id = '${id}'`);
    const avant = etat();
    const adresses = [];
    const robot = await page();
    robot.on("request", (r) => adresses.push(r.url()));
    await robot.goto(lien);
    await robot.waitForURL(/\/portail\/[0-9a-f]{16}$/);
    await T(robot);
    ok("ouverture automatique : aucune donnée changée", etat() === avant);
    const secret = lien.split("#")[1];
    ok("secret absent de toute adresse demandée au serveur", adresses.length > 0 && adresses.every((a) => !a.split("#")[0].includes(secret)));
    ok("secret illisible par la page, et absent de l'historique", !(await robot.evaluate(() => document.cookie + location.href + document.documentElement.outerHTML)).includes(secret));
    await tel.goto(lien);
    await tel.waitForURL(/\/portail\/[0-9a-f]{16}$/);
    await T(tel);
    await vue(tel, "client avant le code");
    await tel.getByRole("button", { name: "Recevoir mon code" }).click();
    await tel.getByLabel("Code à 6 chiffres").waitFor();
    await courrier.calme();
    await tel.getByLabel("Code à 6 chiffres").fill(courrier.messages.at(-1).texte.match(/^\d{3} \d{3}$/m)[0]);
    await tel.getByRole("button", { name: "Ouvrir ma formalité" }).click();
    await tel.getByLabel("Code à 6 chiffres").waitFor({ state: "detached" });
    await T(tel);
    await vue(tel, "client arrive");
    await tel.locator("main button.btn").first().click();
    await tel.waitForFunction(() => document.querySelector("main form #question, main input[type=file]"));
    await tel.waitForLoadState("networkidle");
    ok("premier geste du client : ouverture notée", etat() !== avant && sql(`select count(*) from public.liens_client where dossier_id = '${id}' and premier_acces is not null`) === "1");

    // 4. Pause, reprise, réponse par e-mail.
    await eq.getByRole("button", { name: "Mettre les relances en pause" }).first().click();
    await eq.getByText("Relances en pause.").first().waitFor();
    await eq.getByRole("button", { name: "Reprendre les relances", exact: true }).first().click();
    await eq.getByText("Relances en pause.").first().waitFor({ state: "detached" });
    const client = eq.locator("details").filter({ hasText: "Nour Belkacem" }).first();
    await client.getByRole("button", { name: "A répondu par e-mail" }).click();
    await eq.getByText("Nour Belkacem a répondu par e-mail").waitFor();
    await vue(eq, "équipe réponse par e-mail");
    await eq.goto(BASE + "/equipe?q=Belkacem");
    t = await T(eq);
    ok("file de travail : la réponse à lire y est", t.includes("a répondu par e-mail"), t);
    await vue(eq, "équipe file de travail");
    await eq.goto(D + "/demandes");
    await eq.locator("details").filter({ hasText: "Nour Belkacem" }).first().getByRole("button", { name: "Reprendre les relances" }).click();
    await eq.getByText("Nour Belkacem a répondu par e-mail").waitFor({ state: "detached" });

    // 5. Le cabinet : l'utile. Puis une adresse refusée, qu'il corrige.
    await cab.goto(`${BASE}/cabinet/dossiers/${id}/echanges`);
    t = await T(cab);
    ok("cabinet : e-mail et prochaine relance, sans gestion", t.includes("Prochaine relance le") && !/pause|A répondu par e-mail/.test(t), t);
    await vue(cab, "cabinet échanges");
    await cab.goto(`${BASE}/cabinet/dossiers/${id}/suivi`);
    ok("cabinet : l'envoi est dans le suivi", /E-mail envoyé à votre client/.test((await cab.locator("main").textContent()).replace(/\u00a0/g, " ")), await T(cab));
    await courrier.evenements([{ evenement_id: randomUUID(), communication_id: premier.id, reference: null, type: "refusee", motif: "adresse_refusee", survenu_le: new Date().toISOString() }]);
    await eq.goto(D);
    t = await T(eq);
    ok("équipe : l'adresse refusée est la chose à faire", t.includes("ne fonctionne pas"), t);
    await vue(eq, "équipe adresse refusée");
    await adm.goto(BASE + "/console/incidents");
    t = await T(adm);
    ok("supervision : incident technique", t.includes("E-mail non remis"), t);
    await vue(adm, "supervision incident");
    await telCab.goto(`${BASE}/cabinet/dossiers/${id}/echanges`);
    await T(telCab);
    await vue(telCab, "cabinet corrige l'adresse");
    await telCab.getByLabel("Adresse e-mail du client").fill("nour.belkacem@exemple.fr");
    await telCab.getByRole("button", { name: "Enregistrer l'adresse" }).dblclick();
    await telCab.getByText("ne fonctionne pas").waitFor({ state: "detached" });
    await courrier.calme();
    ok("adresse corrigée : un seul e-mail à la nouvelle adresse", courrier.messages.filter(({ destinataire }) => destinataire === "nour.belkacem@exemple.fr").length === 1);
    await tel.reload();
    ok("ancien lien coupé", (await T(tel)).includes("Lien non valable"));

    // 6. Interrupteur et délais, dans la page des dossiers en attente.
    await eq.goto(BASE + "/equipe/attente");
    t = await T(eq);
    await vue(eq, "équipe en attente");
    await eq.getByRole("button", { name: "Changer les délais" }).click();
    await eq.getByLabel("Relancer le client après").fill("9, 2");
    await eq.getByRole("button", { name: "Enregistrer" }).click();
    await eq.getByText("délais croissants").waitFor();
    await eq.getByLabel("Relancer le client après").fill("2, 6, 12");
    await eq.getByRole("button", { name: "Enregistrer" }).click();
    await eq.getByText("après 2, 6 et 12 jours").waitFor();
    ok("délais : refusés s'ils ne sont pas croissants, puis enregistrés", true);
    ok("équipe : voit le mode essai, sans pouvoir changer la liste", (await T(eq)).includes("Mode essai") && (await eq.getByRole("button", { name: "Changer les adresses d'essai" }).count()) === 0);
    const vraiClient = await creer("Atelier Réel", "vrai.client@exemple.fr");
    await eq.goto(`${BASE}/equipe/dossiers/${vraiClient}/demande`);
    await eq.getByRole("button", { name: /^Valider/ }).first().click();
    await eq.getByText("va recevoir un e-mail").waitFor();
    await courrier.calme();
    await eq.goto(`${BASE}/equipe/dossiers/${vraiClient}`);
    ok("adresse hors liste : rien ne part et l'équipe le voit", (await T(eq)).includes("ne fait pas partie de la liste") && !courrier.messages.some(({ destinataire }) => destinataire === "vrai.client@exemple.fr"), await T(eq));
    await vue(eq, "équipe hors essai");
    await eq.goto(BASE + "/equipe/attente");
    await eq.getByRole("button", { name: "Suspendre tous les envois" }).click();
    await eq.getByText("Tout est suspendu").waitFor();
    const second = await creer("Atelier Suspendu", "attend@exemple.fr");
    await eq.goto(`${BASE}/equipe/dossiers/${second}/demande`);
    await eq.getByRole("button", { name: /^Valider/ }).first().click();
    await eq.getByText("partira à la reprise").waitFor();
    await courrier.calme();
    ok("suspendu : l'écran le dit et rien ne part", !courrier.messages.some(({ destinataire }) => destinataire === "attend@exemple.fr"));
    ok("aucune erreur dans les navigateurs", errs.length === 0, errs.join(" | "));
  } finally {
    await b.close();
    await courrier.fermer();
  }
  process.exit(rates > 0 ? 1 : 0);
})().catch((erreur) => {
  console.log(`FATAL ${erreur.stack ?? JSON.stringify(erreur)}`);
  process.exit(1);
});
