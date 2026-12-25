// Scénario complet SASU : cabinet → équipe → client (sans compte) → équipe → cabinet → supervision.
const { chromium, devices } = require("playwright");
const fs = require("fs");
const { BASE, pw, DIR, piece, mode: MODE, navigateur, dossierAlpha } = require("../outils.cjs");
const F = piece,
  C = piece;
const M = MODE || "ordinateur",
  tel = M === "iPhone";
let bad = 0,
  n = 0;
const ok = (l, p, x = "") => {
  n++;
  if (!p) bad++;
  console.log(p ? "PASS" : "FAIL", l, p ? "" : "→ " + String(x).slice(0, 900));
};
let courante;
(async () => {
  const b = await chromium.launch(navigateur);
  const errs = [];
  let num = 0;
  const page = async (qui, mobile) => {
    const ctx = await b.newContext({
      ...(mobile ? devices["iPhone 13"] : { viewport: { width: 1280, height: 850 } }),
      locale: "fr-FR",
    });
    const p = await ctx.newPage();
    p.setDefaultTimeout(25000);
    p.on("pageerror", (e) => errs.push(qui + " " + e.message));
    p.on("console", (m) => {
      if (m.type() === "error" && /Content Security|hydrat/i.test(m.text()))
        errs.push(qui + " " + m.text().slice(0, 300));
    });
    courante = p;
    return p;
  };
  const login = async (p, u, vers) => {
    await p.goto(BASE + "/connexion");
    await p.fill("#email", u + "@legalgo-test.local");
    await p.fill("#password", pw);
    await p.click("button[type=submit]");
    await p.waitForURL("**" + vers);
  };
  const T = async (p) => {
    courante = p;
    return (await p.locator("main").innerText()).replace(/[\u00a0\u202f]/g, " ");
  };
  const vue = async (p, nom) => {
    ok(nom + " : sans débordement", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.screenshot({
      path: `${DIR}/s-${M}-${String(++num).padStart(2, "0")}-${nom.replace(/\W+/g, "-")}.png`,
      fullPage: true,
    });
  };
  const lu = (p) =>
    p.waitForFunction(() => !/Lecture en cours|Lecture des documents en cours/.test(document.body.innerText), null, {
      timeout: 120000,
      polling: 500,
    });

  // 1. Cabinet
  const cab = await page("cabinet", tel);
  await login(cab, "test.cabinet.epsilon", "/cabinet");
  await cab.getByRole("link", { name: "Confier une formalité" }).click();
  await cab.waitForSelector("#client_full_name");
  await cab.selectOption("#formality_type", "creation_sasu");
  const nom = "Camille Durantin";
  await cab.fill("#client_full_name", nom);
  await cab.fill("#client_email", "camille@exemple.fr");
  await cab.fill("#company_name", "Atelier Boréal");
  await cab.locator("input[type=file]").setInputFiles(C("A-cni.photo.jpg"));
  await cab.getByRole("button", { name: "Confier la formalité" }).click();
  ok(
    "contact : question sans réponse par défaut, choix obligatoire",
    /nouveau$/.test(cab.url()) && (await cab.locator("input[name=contact]:checked").count()) === 0,
  );
  await cab.getByText("Oui, Légalgo lui demande").click();
  await vue(cab, "cabinet confie");
  await cab.getByRole("button", { name: "Confier la formalité" }).click();
  await cab.waitForURL(/dossiers\/[0-9a-f-]{36}$/, { timeout: 60000 });
  const id = cab.url().split("/").pop();
  await lu(cab);
  let t = await T(cab);
  ok("cabinet : rien à faire, Légalgo s'en occupe", t.includes("Légalgo s'en occupe") && !/À vous/.test(t), t);
  ok(
    "cabinet : ni règle, ni contradiction, ni contrôle affiché",
    !/vérifier|contradiction|règle|confiance|journal/i.test(t),
    t,
  );
  ok("cabinet : la suite est expliquée", t.includes("Et maintenant ?") && t.includes("directement à votre client"), t);
  ok("cabinet : interlocuteur affiché", t.includes("Léa Morel"));
  await vue(cab, "cabinet suit");
  ok(
    "cabinet : espace équipe fermé",
    await cab.goto(BASE + "/equipe/dossiers/" + id).then(() => !cab.url().includes("/equipe")),
  );
  await cab.goto(BASE + "/console");
  ok("cabinet : supervision fermée", cab.url().endsWith("/cabinet"));

  // 2. Équipe
  const eq = await page("equipe", tel);
  await login(eq, "test.equipe.lea", "/equipe");
  // La fiche se met à jour seule : on attend la fin de la lecture avant de regarder la file.
  await eq.goto(BASE + "/equipe/dossiers/" + id);
  await lu(eq);
  await eq.goto(BASE + "/equipe?a=moi&q=boréal+durantin");
  t = await T(eq);
  ok(
    "équipe : dossier du cabinet dans « Mes dossiers », action claire",
    /\d+ éléments à demander/.test(t) && t.includes("Léa Morel") && t.includes("Cabinet Lumière"),
    t,
  );
  await vue(eq, "equipe file");
  await eq.goto(BASE + "/equipe/dossiers/" + id);
  t = await T(eq);
  ok(
    "étape 1 en cours",
    await eq
      .locator("[aria-current=step]")
      .innerText()
      .then((x) => /Ouverture et collecte/.test(x)),
  );
  const form = eq.locator("#demande");
  const prop = await form.innerText();
  ok(
    "demande limitée à l'étape : justificatif du siège, pas la carte déjà reçue ni les étapes suivantes",
    /Justificatif du siège/.test(prop) && !/Pièce d'identité|Attestation|Kbis|Statuts/.test(prop),
    prop,
  );
  ok("société déjà connue : non redemandée", !/nom de la société/.test(prop));
  ok("règles provisoires signalées", /Règles? provisoire/.test(prop));
  ok("équipe : une seule action, en tête", /À faire maintenant\s+Relisez et validez la demande/.test(t), t);
  ok(
    "demande répartie : qui répond, et où",
    /Pour le client \(\d+\)/.test(prop) && prop.includes("Pour le cabinet (4)") && prop.includes("Aucun lien à lui envoyer"),
    prop,
  );
  const bouton = form.getByRole("button", { name: /^Valider/ });
  const lib = await bouton.innerText();
  ok("une demande groupée client + cabinet", /\d+ au client, 4 au cabinet/.test(lib), lib);
  await form.getByRole("checkbox", { name: /père du président/ }).uncheck();
  await form.getByRole("button", { name: "Ajouter une question" }).click();
  await form.getByLabel("Question 1", { exact: true }).fill("Avez-vous déjà choisi une banque ?");
  await form.locator("textarea").fill("Bonjour, voici ce qu'il nous faut pour préparer vos statuts.");
  await vue(eq, "equipe prepare");
  ok("rien n'est demandé avant validation", !(await T(eq)).includes("Demandes faites"));
  await bouton.click();
  const champ = form.getByLabel("Lien à transmettre");
  await champ.waitFor();
  const lien = await champ.inputValue();
  await eq.getByRole("heading", { name: "Demandes faites" }).waitFor();
  t = await T(eq);
  ok("demande enregistrée, aucun e-mail", t.includes("Aucun e-mail n'est parti"), t);
  ok("après validation : cabinet, rien à envoyer", t.includes("Aucun lien à lui envoyer"), t);
  ok("équipe : on attend le client", /À faire maintenant\s+(Rien à faire : le client doit répondre|Il reste 1 élément)/.test(t), t);
  ok("lien secret de 64 caractères", /\/portail\/[0-9a-f]{64}$/.test(lien), lien);
  await vue(eq, "equipe validee");
  ok(
    "point retiré par la personne : reste proposé, non demandé",
    (await form.innerText()).includes("Pas encore demandé (1)") &&
      (await form.textContent()).includes("père du président"),
  );

  // 3. Client, sans compte
  const cl = await page("client", true);
  let r = await cl.goto(lien);
  t = await T(cl);
  ok(
    "client : page ouverte sans compte",
    r.status() === 200 && t.includes("Atelier Boréal") && t.includes("Cabinet Lumière") && t.includes("voici ce qu"),
    t,
  );
  const politique = await cl.locator("meta[name=referrer]").getAttribute("content");
  ok(
    "lien jamais transmis à un autre site, non indexé",
    politique === "same-origin" && /noindex/.test(await cl.locator("meta[name=robots]").getAttribute("content")),
  );
  const brut = await cl.content();
  ok(
    "client : ni règle, ni question du cabinet, ni contenu lu",
    !/provisoire|DEM-SASU|ATT-SASU|TVA|régime fiscal|1988|IDFRA/i.test(brut) && !/A-cni/.test(brut),
  );
  await vue(cl, "client arrive");
  const li = (x) => cl.locator("li").filter({ hasText: x }).last();
  await cl
    .locator("li")
    .filter({ hasText: "Justificatif du siège" })
    .locator("input[type=file]")
    .setInputFiles(C("A-energie.ombre.jpg"));
  await cl.getByText("Reçu, en vérification").or(cl.getByText("C'est bon")).first().waitFor({ timeout: 60000 });
  ok("photo déposée depuis le téléphone", (await T(cl)).includes("1 fichier reçu"));
  await li("activité de la société").locator("textarea").fill("Création et vente de mobilier en bois");
  await li("Où sera installée").locator("select").selectOption("Au domicile du président");
  await li("À quelle adresse").locator("input:not([type=checkbox])").fill("14 avenue Jean Jaurès, 69007 Lyon");
  await li("mettre au capital").locator("input:not([type=checkbox])").fill("beaucoup");
  await cl.getByRole("button", { name: "Envoyer mes réponses" }).click();
  await cl.getByText("Certaines réponses sont à corriger").waitFor();
  ok(
    "réponse mal formée refusée, saisie conservée",
    (await T(cl)).includes("Indiquez un montant") &&
      (await li("activité de la société").locator("textarea").inputValue()) !== "",
  );
  await li("mettre au capital").locator("input:not([type=checkbox])").fill("1000");
  await li("Qu'apportez-vous").getByText("Je ne sais pas").click();
  await li("choisi une banque").locator("textarea").fill("Oui, la Banque du Rhône.");
  await vue(cl, "client repond");
  await cl.getByRole("button", { name: "Envoyer mes réponses" }).click();
  await cl.getByText("bien reçues").waitFor();
  t = await T(cl);
  ok("réponses partielles acceptées", t.includes("Réponse reçue") && /Il nous manque \d+ éléments/.test(t), t);
  ok("réponses non réaffichées", !(await cl.content()).includes("Jaurès"));
  await vue(cl, "client a repondu");

  // 4. Les doutes remontent à l'équipe
  await eq.goto(BASE + "/equipe/dossiers/" + id);
  await lu(eq);
  t = await T(eq);
  await vue(eq, "equipe doutes");
  ok(
    "contradiction : adresse déclarée ≠ pièce",
    /contradiction/.test(t) && t.includes("Adresse du siège") && t.includes("Jaurès") && t.includes("Tilleuls"),
    t,
  );
  ok("« ne sait pas » remonte", t.includes("Incertain"));
  ok("question libre à lire", t.includes("Banque du Rhône") && t.includes("À lire"));
  ok(
    "justificatif trop ancien : remplacement proposé avec son motif",
    /3 mois/.test(await form.innerText()),
    await form.innerText(),
  );
  ok("justificatif refusé : dit clairement dans la demande faite", t.includes("Ne convient pas, à redemander"), t);
  ok("document rattaché à la demande", t.includes("Déposé par le client"));

  // Un mauvais type choisi à la main est signalé, et se corrige d'un geste.
  const fiche = eq.locator("main");
  await eq.locator("#documents").getByRole("link", { name: "Justificatif de domicile", exact: true }).click();
  await eq.waitForURL(/documents\//);
  t = await T(eq);
  ok("document refusé : dit quoi faire", /À faire maintenant\s+Ce document ne convient pas/.test(t), t);
  ok("document : rappelle ce qui était demandé", /Ce qui était demandé\s+Justificatif du siège/.test(t), t);
  ok("le type retenu est affiché", (await fiche.getByRole("combobox").inputValue()) === "justificatif_domicile");
  await fiche.getByRole("combobox").selectOption("statuts");
  await eq.getByText("Vérifiez le type de ce document").waitFor({ timeout: 60000 });
  await vue(eq, "equipe mauvais type");
  await fiche.getByRole("button", { name: "C'est bien : Justificatif de domicile" }).click();
  await eq.getByText("Ce document ne convient pas").waitFor({ timeout: 60000 });
  ok("mauvais type signalé puis corrigé", true);
  await fiche.getByRole("button", { name: "Écarter ce document" }).click();
  await eq.getByText("Document écarté").waitFor();
  t = await T(eq);
  ok("document écarté : plus aucune question", !/Contrôles réalisés|J'ai vérifié/.test(t), t);
  await fiche.getByRole("button", { name: "Le reprendre" }).click();
  await eq.getByText("Ce document ne convient pas").waitFor();
  await eq.goto(BASE + "/equipe?action=trancher&a=moi");
  ok("contradiction en tête de file", (await T(eq)).includes(nom));
  await cab.goto(BASE + "/cabinet");
  t = await T(cab);
  ok("cabinet : seulement ses 4 éléments", t.includes("À vous : 4 éléments") && !/contradiction/i.test(t), t);
  await vue(cab, "cabinet liste");
  await cab.goto(BASE + "/cabinet/dossiers/" + id);
  t = await T(cab);
  ok(
    "cabinet : aucun doute affiché, questions du cabinet seulement",
    !/Jaurès|contradiction|Incertain/.test(t) && /TVA/.test(t) && !/banque/.test(t),
    t,
  );
  const ca = (x) => cab.locator("li").filter({ hasText: x }).last();
  await ca("premier exercice").locator("input[type=date]").fill("2027-12-31");
  await ca("régime fiscal").locator("select").selectOption("Impôt sur les sociétés");
  await ca("régime de TVA").locator("select").selectOption("Réel simplifié");
  await ca("rémunéré").locator("select").selectOption("Non");
  await vue(cab, "cabinet repond");
  await cab.getByRole("button", { name: "Envoyer mes réponses" }).click();
  await cab.getByText("Légalgo s'en occupe").or(cab.getByText("Chez votre client")).first().waitFor();
  ok("cabinet : plus rien à faire", !/À vous/.test(await T(cab)));

  // 5. L'équipe tranche et redemande une fois
  await eq.goto(BASE + "/equipe/dossiers/" + id);
  await eq.getByRole("button", { name: /Modifier : À quelle adresse/ }).click();
  const adr = eq.locator("#info-siege_adresse");
  await adr.fill("12 rue des Tilleuls, 69003 Lyon");
  await eq.getByRole("button", { name: "Enregistrer" }).click();
  await adr.waitFor({ state: "detached" });
  await eq.getByRole("button", { name: "C'est lu" }).click();
  await eq.getByRole("button", { name: "C'est lu" }).waitFor({ state: "detached" });
  await eq.getByRole("button", { name: /Modifier : Qu'apportez-vous/ }).click();
  await eq.locator("#info-apports").selectOption({ index: 1 });
  await eq.getByRole("button", { name: "Enregistrer" }).click();
  await eq.getByText("Ne sait pas").first().waitFor({ state: "detached" });
  t = await T(eq);
  ok("contradiction et incertitude levées", !/contradiction/.test(t) && !/Incertain|À lire/.test(t), t);
  await form.getByRole("button", { name: /^Valider/ }).click();
  await form.getByText("Demande validée").waitFor();
  ok("lien encore valable : pas de nouveau lien", (await form.getByLabel("Lien à transmettre").count()) === 0);
  ok(
    "l'équipe sait que le client garde le même lien, avec un message à copier",
    (await form.innerText()).includes("Il garde le même lien") &&
      (await form.getByRole("button", { name: "Copier ce message" }).count()) === 1,
    await form.innerText(),
  );
  await vue(eq, "equipe redemande");

  // 6. Le client complète avec le même lien
  await cl.goto(lien);
  t = await T(cl);
  ok("client : sait que son document est à remplacer", t.includes("Le document déjà reçu ne convient pas"), t);
  ok("client : seul ce qui manque est ouvert", /Justificatif du siège/.test(t) && /père du président/.test(t), t);
  await cl
    .locator("li")
    .filter({ hasText: "Justificatif du siège" })
    .locator("input[type=file]")
    .setInputFiles(F("facture-recente.pdf"));
  await cl.getByText("C'est bon").waitFor({ timeout: 60000 });
  ok("justificatif récent accepté automatiquement", true);
  for (const [q, v] of [
    ["père du président", "Paul Durantin"],
    ["mère du président", "Hélène Marchal"],
    ["verserez-vous", "1000"],
  ])
    if (await li(q).locator("input:not([type=checkbox])").count())
      await li(q).locator("input:not([type=checkbox])").fill(v);
  for (const q of ["président de la société", "situation matrimoniale"])
    if (await li(q).locator("select").count()) await li(q).locator("select").selectOption({ index: 1 });
  await cl.getByRole("button", { name: "Envoyer mes réponses" }).click();
  await cl.getByText("tout reçu").waitFor();
  ok("client : tout est reçu", true);
  await vue(cl, "client termine");

  // 7. Le dossier avance
  await eq.goto(BASE + "/equipe/dossiers/" + id);
  await lu(eq);
  ok("une question à trancher par l'équipe", /1 question à trancher/.test(await T(eq)));
  await eq.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
  await eq
    .locator("main li")
    .filter({ hasText: "L'activité est-elle réglementée" })
    .last()
    .getByRole("button", { name: "Non" })
    .click();
  await eq.getByText("1 question à trancher").waitFor({ state: "detached" });
  t = await T(eq);
  ok(
    "étape suivante : audit et rédaction",
    /Audit et rédaction/.test(await eq.locator("[aria-current=step]").innerText()) &&
      /À préparer : projet de statuts/i.test(t),
    t,
  );
  await vue(eq, "equipe etape suivante");
  // 8. Sécurité du lien
  const intrus = await page("intrus", tel);
  await intrus.goto(lien.slice(0, -1) + (lien.endsWith("0") ? "1" : "0"));
  ok("lien modifié refusé", (await T(intrus)).includes("Lien non valable"));
  await intrus.goto(BASE + "/portail/abc");
  ok("lien absurde refusé", (await T(intrus)).includes("Lien non valable"));
  const choixCab = cab.getByRole("radio", { name: "Légalgo passe par nous" });
  await cab.goto(BASE + "/cabinet/dossiers/" + id);
  await choixCab.click();
  await cab.waitForFunction(() => document.querySelectorAll("input[name=contact]")[1].checked);
  await intrus.goto(lien);
  ok(
    "autorisation retirée par le cabinet : lien suspendu",
    (await T(intrus)).includes("Accès suspendu"),
    await T(intrus),
  );
  await vue(intrus, "client suspendu");
  await eq.reload();
  t = await T(eq);
  ok(
    "équipe : contact direct impossible",
    t.includes("Le cabinet demande que Légalgo passe par lui") && !/au client|pour le client/i.test(await form.innerText()),
    t.slice(0, 1500),
  );
  await cab.getByRole("radio", { name: "Légalgo le contacte directement" }).click();
  await cab.waitForFunction(() => document.querySelectorAll("input[name=contact]")[0].checked);
  await intrus.goto(lien);
  ok("autorisation rétablie : lien rouvert", (await T(intrus)).includes("Atelier Boréal"));
  await eq.reload();
  await eq.getByText("Il a perdu son lien ?").last().click();
  await eq.getByRole("button", { name: "Créer un nouveau lien" }).click();
  const neuf = eq.getByLabel("Lien à transmettre");
  await neuf.waitFor();
  await intrus.goto(lien);
  ok("nouveau lien : ancien coupé", (await T(intrus)).includes("Lien non valable"));
  await intrus.goto(await neuf.inputValue());
  ok("nouveau lien valable", (await T(intrus)).includes("Atelier Boréal"));
  await eq.getByRole("button", { name: "Désactiver" }).click();
  await eq.getByText("Aucun lien valable").waitFor();
  await intrus.reload();
  ok("lien désactivé", (await T(intrus)).includes("Lien non valable"));
  await eq.goto(BASE + "/console");
  ok("équipe : supervision et journal fermés", eq.url().endsWith("/equipe"), eq.url());
  await eq.goto(BASE + "/console/regles");
  ok("équipe : règles fermées", eq.url().endsWith("/equipe"), eq.url());
  // 9. Supervision : journal lisible, sans droit d'agir
  const ad = await page("admin", false);
  await login(ad, "test.cabinet.alpha", "/cabinet");
  await ad.goto(BASE + "/equipe/dossiers/" + id);
  ok("administration : pas d'accès à l'espace opérationnel", !ad.url().includes("/equipe"), ad.url());
  await ad.goto(BASE + "/console/dossiers/" + id);
  t = await T(ad);
  ok("supervision : consultation seule, dit clairement", t.includes("Consultation seule"), t.slice(0, 500));
  for (const x of [
    "Le cabinet autorise Légalgo",
    "relue et validée par",
    "règles provisoires",
    "Lien sécurisé créé",
    "Le client a ouvert son lien",
    "déposé par le client, en réponse à « Justificatif du siège »",
    "renseignées par le client",
    "renseignées par le cabinet",
    "demande que Légalgo passe par lui",
  ])
    ok("journal : " + x, t.includes(x), t.slice(-3500));
  ok("journal : ni adresse, ni jeton", !/Jaurès|[0-9a-f]{64}/.test(await ad.locator("main").textContent()));
  ok("supervision : aucun bouton", (await ad.locator("main").getByRole("button").count()) === 0);
  const docId = (await ad.locator("main").innerHTML()).match(/documents\/([0-9a-f-]{36})/)?.[1];
  r = await ad.context().request.get(BASE + "/fichiers/" + docId);
  ok(
    "administration : n'ouvre pas les fichiers",
    r.status() === 404 || !/pdf|image/.test(r.headers()["content-type"]),
    r.status(),
  );
  ok("aucune erreur dans les pages", !errs.length, errs.join(" | "));
  await b.close();
  console.log(M, bad ? bad + " ÉCHEC(S) sur " + n : "TOUT PASSE : " + n);
})().catch(async (e) => {
  console.error("FATAL", e.message.slice(0, 900));
  if (courante) {
    await courante.screenshot({ path: `${DIR}/s-fatal-${M}.png`, fullPage: true }).catch(() => {});
    console.log(courante.url(), (await courante.locator("body").innerText()).slice(0, 2500));
  }
  process.exit(1);
});
