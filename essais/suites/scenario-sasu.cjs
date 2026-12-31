// Scénario complet SASU : cabinet → équipe → client (sans compte) → équipe → cabinet → supervision.
const { chromium, devices } = require("playwright");
const { passerCode } = require("../second-code.cjs");
const fs = require("fs");
const { BASE, url: SUPABASE, key: CLE_PUBLIQUE, pw, DIR, piece, mode: MODE, navigateur, dossierAlpha, autrePersonne } = require("../outils.cjs");
const F = piece,
  C = piece;
const M = MODE || "ordinateur",
  tel = M === "iPhone",
  // Le même parcours, e-mails en service : le lien, le code et la fin arrivent par le faux prestataire.
  COURRIELS = M === "courriels";
let bad = 0,
  n = 0;
const ok = (l, p, x = "") => {
  n++;
  if (!p) bad++;
  console.log(p ? "PASS" : "FAIL", l, p ? "" : "→ " + String(x).slice(0, 900));
};
const EMAIL = "camille@exemple.fr";
let courante, courrier;
(async () => {
  if (COURRIELS) {
    courrier = await (await import("../courrier.mjs")).ouvrirCourrier({ url: SUPABASE, cle: CLE_PUBLIQUE, site: BASE });
    const admin = await (await import("../base.mjs")).connecter({ url: SUPABASE, cle: CLE_PUBLIQUE }, "test.cabinet.alpha@legalgo-test.local", pw);
    const { error } = await admin.client.rpc("regler_courrier", { p_mode: "actif" });
    if (error) throw error;
  }
  const recus = (qui, sujet) => courrier.messages.filter((m) => m.destinataire === qui && sujet.test(m.sujet));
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
    await passerCode(p, pw, u + "@legalgo-test.local");
    await p.waitForURL("**" + vers);
  };
  const T = async (p) => {
    courante = p;
    // Le contenu arrive après le cadre de la page.
    await p.locator("main h1:visible, main h2:visible").first().waitFor();
    await p.locator("main").getByText("Chargement", { exact: true }).first().waitFor({ state: "detached" });
    return (await p.locator("main").innerText()).replace(/[\u00a0\u202f]/g, " ").replace(/\u2060/g, "");
  };
  const vue = async (p, nom) => {
    ok(nom + " : sans débordement", await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    await p.screenshot({
      path: `${DIR}/s-${M}-${String(++num).padStart(2, "0")}-${nom.replace(/\W+/g, "-")}.png`,
      fullPage: true,
    });
  };
  /** Un navigateur inconnu demande un code, reçu par e-mail. Reconnu ensuite, il n'en demande plus. */
  const donnerCode = async (p) => {
    await p.locator("main h1:visible").first().waitFor();
    const recevoir = p.getByRole("button", { name: "Recevoir mon code" });
    if (!(await recevoir.isVisible())) return;
    const avant = courrier.messages.length;
    await recevoir.click();
    const champ = p.getByLabel("Code à 6 chiffres");
    await champ.waitFor();
    await courrier.calme();
    const message = courrier.messages.slice(avant).find((m) => /Votre code/.test(m.sujet));
    await champ.fill(message.texte.match(/^\d{3} \d{3}$/m)[0].replace(" ", ""));
    await p.getByRole("button", { name: "Ouvrir ma formalité" }).click();
    await champ.waitFor({ state: "detached" });
  };
  /** Ouvre un lien comme depuis un e-mail : le secret est échangé, puis la page du client s'affiche. */
  const entrer = async (p, lien) => {
    await p.goto("about:blank");
    const reponse = await p.goto(lien);
    await p.waitForURL(/\/portail\/([0-9a-f]{16}|invalide)$/);
    if (COURRIELS) await donnerCode(p);
    return reponse;
  };
  const lu = (p) =>
    p.waitForFunction(() => !/Lecture en cours|Légalgo lit les documents|Chargement/.test(document.body.innerText), null, {
      timeout: 120000,
      polling: 500,
    });

  // Le parcours pose une question par écran : on répond à celles que l'on connaît, dans l'ordre où elles viennent.
  const titreDe = (p) => p.locator("main h1").first();
  const suivant = async (p, geste) => {
    const avant = await titreDe(p).innerText();
    await geste();
    await p.waitForFunction((x) => document.querySelector("main h1")?.innerText !== x, avant);
  };
  let questionVue = false;
  const parcourir = async (p, reponses) => {
    const vues = [];
    for (let i = 0; i < 30; i++) {
      const q = (await titreDe(p).innerText()).replace(/[\u00a0\u202f]/g, " ").replace(/\u2060/g, "");
      if (!(await p.locator("form #question").count())) return { vues, arret: q };
      const [, v] = reponses.find(([r]) => q.includes(r)) ?? [];
      if (v === undefined) return { vues, arret: q };
      vues.push(q);
      if (v === null) await suivant(p, () => p.getByRole("button", { name: "Je ne sais pas" }).click());
      else {
        if (await p.locator("input[type=radio]").count())
          await (typeof v === "number" ? p.getByRole("radio").nth(v) : p.getByRole("radio", { name: v })).check();
        else {
          await p.locator("#reponse").fill(v);
          if (!questionVue) {
            questionVue = true;
            await vue(p, "client question");
          }
        }
        await suivant(p, () => p.getByRole("button", { name: "Continuer" }).click());
      }
    }
    throw new Error("Parcours sans fin");
  };

  /** Un PDF du texte, avec la marque que laisse une signature électronique. */
  const navigateurPdf = async (texte) => {
    const p = await (await b.newContext()).newPage();
    await p.setContent(texte.split("\n").filter(Boolean).map((l) => `<p>${l.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`).join(""));
    const pdf = await p.pdf({ format: "A4", margin: { top: "2cm", bottom: "2cm", left: "2cm", right: "2cm" } });
    await p.context().close();
    return Buffer.concat([pdf, Buffer.from("\n% /ByteRange [0 0 0 0]\n")]);
  };

  // 1. Cabinet
  const cab = await page("cabinet", tel);
  await login(cab, "test.cabinet.epsilon", "/cabinet");
  await cab.getByRole("link", { name: "Confier une formalité" }).click();
  await cab.waitForSelector("#client_full_name");
  ok("cabinet : la formalité confiée est nommée", (await cab.locator("main").innerText()).includes("Création de SASU"));
  const nom = "Camille Durantin";
  await cab.fill("#client_full_name", nom);
  await cab.fill("#client_email", EMAIL);
  await cab.fill("#company_name", "Atelier Boréal");
  await vue(cab, "cabinet qui");
  await cab.getByRole("button", { name: "Continuer" }).click();
  await autrePersonne(cab);
  await cab.waitForSelector("input[name=contact]");
  ok(
    "contact : question sans réponse par défaut, choix obligatoire",
    (await cab.locator("input[name=contact]:checked").count()) === 0 &&
      (await cab.getByRole("button", { name: "Continuer" }).isDisabled()),
  );
  await cab.getByRole("radio", { name: /Légalgo, directement/ }).check();
  await vue(cab, "cabinet contact");
  await cab.getByRole("button", { name: "Continuer" }).click();
  await cab.locator("input[type=file]").first().setInputFiles(C("A-cni.photo.jpg"));
  await vue(cab, "cabinet confie");
  ok("rien n'est créé avant la dernière étape", /nouveau$/.test(cab.url()));
  await cab.getByRole("button", { name: "Confier à Légalgo" }).click();
  await cab.waitForURL(/dossiers\/[0-9a-f-]{36}$/, { timeout: 60000 });
  const id = cab.url().split("/").pop();
  await cab.getByRole("region", { name: "En ce moment" }).waitFor();
  await vue(cab, "cabinet lecture");
  await lu(cab);
  let t = await T(cab);
  ok("cabinet : rien à faire, Légalgo s'en occupe", /Légalgo s'en occupe/i.test(t) && !/À vous/i.test(t), t);
  ok(
    "cabinet : ni règle, ni contradiction, ni contrôle affiché",
    !/à vérifier|contradiction|règle|confiance|journal/i.test(t),
    t,
  );
  ok("cabinet : la suite est expliquée", t.includes("Prochaine étape") && t.includes("Légalgo rédige le projet de statuts"), t);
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
  const D = BASE + "/equipe/dossiers/" + id;
  await login(eq, "test.equipe.lea", "/equipe");
  // La fiche se met à jour seule : on attend la fin de la lecture avant de regarder la file.
  await eq.goto(D);
  await lu(eq);
  await eq.goto(BASE + "/equipe?a=moi&q=boréal+durantin");
  t = await T(eq);
  ok(
    "équipe : dossier du cabinet dans « Les miens », action claire",
    /Valider une demande de \d+ éléments/.test(t) && /Atelier Boréal|Camille Durantin/.test(t),
    t,
  );
  await vue(eq, "equipe file");
  await eq.goto(D);
  t = await T(eq);
  ok("étape 1 en cours", /Étape 1 sur 7/i.test(await eq.locator("main").textContent()), t);
  ok(
    "équipe : une seule action, en tête",
    /La demande est prête, relisez-la/.test(t) && (await eq.locator("[aria-label=Maintenant] a.btn").count()) === 1,
    t,
  );
  await vue(eq, "equipe dossier");
  await eq.goto(D + "/demandes");
  ok("rien n'est demandé avant validation", (await T(eq)).includes("Rien n'a encore été demandé"));
  await vue(eq, "equipe aucune demande");
  await eq.goto(D + "/demande");
  const prop = await T(eq);
  const pourClient = eq.getByRole("region", { name: nom });
  const pourCabinet = eq.getByRole("region", { name: "Cabinet Lumière" });
  ok(
    "demande limitée à l'étape : justificatif du siège, pas la carte déjà reçue ni les étapes suivantes",
    /Justificatif du siège/.test(prop) && !/Pièce d'identité|Attestation|Kbis|Statuts/.test(prop),
    prop,
  );
  ok("société déjà connue : non redemandée", !/nom de la société/i.test(prop));
  ok("règles provisoires signalées", /Liste provisoire/.test(prop));
  const compte = async (r) => (await r.locator("ul > li").count()) - 1;
  const nCab = await compte(pourCabinet);
  ok(
    "demande répartie : qui répond, et où",
    (await compte(pourClient)) > 0 && nCab === 5 && /sans lien|dans son espace/i.test(await pourCabinet.innerText()),
    prop,
  );
  await pourClient.getByLabel(/^Options : .*père du président/).click();
  await vue(eq, "equipe options");
  await pourClient.getByRole("button", { name: "Ne pas demander" }).click();
  await pourClient.getByRole("button", { name: "Ajouter une question" }).click();
  await eq.getByLabel("Votre question à " + nom).fill("Avez-vous déjà choisi une banque ?");
  await eq.getByRole("button", { name: "Ajouter un message" }).click();
  await eq.locator("#message-demande").fill("Bonjour, voici ce qu'il nous faut pour préparer vos statuts.");
  const nClient = await compte(pourClient);
  const bouton = eq.getByRole("button", { name: /^Valider/ });
  ok(
    "une demande groupée client + cabinet",
    (await bouton.innerText()).includes(`Valider les ${nClient + nCab} éléments`),
    await bouton.innerText(),
  );
  ok(
    "point retiré par la personne : reste proposé, non demandé",
    (await eq.locator("main > details").textContent()).includes("père du président"),
  );
  await vue(eq, "equipe prepare");
  await bouton.click();
  let lien = "";
  if (COURRIELS) {
    await eq.locator("main").getByText(/e-mail/i).first().waitFor();
    await courrier.calme();
    const message = recus(EMAIL, /./)[0];
    lien = message?.texte.match(/https?:\/\/\S+\/portail#[0-9a-f]{64}/)?.[0] ?? "";
    ok("le client reçoit son lien par e-mail, un seul message", lien !== "" && recus(EMAIL, /./).length === 1, courrier.messages.map((m) => `${m.destinataire} ${m.sujet}`).join(" | "));
    ok("le cabinet est prévenu à part", recus("test.cabinet.epsilon@legalgo-test.local", /à nous donner/).length === 1);
    ok("l'équipe n'a rien à copier", (await eq.getByRole("button", { name: /Copier/ }).count()) === 0, await T(eq));
  } else {
    await eq.getByRole("heading", { name: "Envoyez ce message à Camille" }).waitFor();
    t = await T(eq);
    lien = t.match(/https?:\/\/\S+\/portail#[0-9a-f]{64}/)?.[0] ?? "";
    ok("demande enregistrée, aucun e-mail : l'équipe envoie elle-même", t.includes("La demande est enregistrée") && t.includes("ne s'affiche qu'une fois"), t);
    ok("après validation : cabinet, rien à envoyer", t.includes("Cabinet Lumière : rien à envoyer"), t);
    ok("lien secret de 64 caractères", lien !== "", t);
    ok("message prêt à copier", (await eq.getByRole("button", { name: "Copier ce message" }).count()) === 1);
  }
  await vue(eq, "equipe validee");
  eq.once("dialog", (d) => d.accept());
  await eq.goto(D);
  t = await T(eq);
  ok("équipe : on attend le client", /Le client doit répondre|élément reste à demander/.test(t), t);
  await vue(eq, "equipe attend");

  // 3. Client, sans compte
  const cl = await page("client", true);
  let r = await entrer(cl, lien);
  ok("client : le secret n'est plus dans l'adresse", /\/portail\/[0-9a-f]{16}$/.test(cl.url()) && !cl.url().includes(lien.split("#")[1]), cl.url());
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
  await suivant(cl, () => cl.getByRole("button", { name: "Commencer" }).click());
  const REPONSES = [
    ["activité de la société", "Création et vente de mobilier en bois"],
    ["Où sera installée", "Au domicile du président"],
    ["À quelle adresse", "14 avenue Jean Jaurès, 69007 Lyon"],
    ["Qu'apportez-vous", null],
    ["choisi une banque", "Oui, la Banque du Rhône."],
  ];
  const vues = [];
  let etape = await parcourir(cl, REPONSES);
  vues.push(...etape.vues);
  // On avance jusqu'au capital, puis jusqu'au document, quel que soit l'ordre des questions.
  let capital = false, photo = false;
  for (let i = 0; i < 12 && !(capital && photo); i++) {
    if (etape.arret.includes("capital")) {
      await cl.locator("#reponse").fill("beaucoup");
      await cl.getByRole("button", { name: "Continuer" }).click();
      await cl.getByText("Indiquez un montant").waitFor();
      ok("réponse mal formée refusée, saisie conservée", (await cl.locator("#reponse").inputValue()) === "beaucoup");
      await vue(cl, "client erreur");
      await cl.locator("#reponse").fill("1000");
      await suivant(cl, () => cl.getByRole("button", { name: "Continuer" }).click());
      capital = true;
    } else if (etape.arret.includes("Justificatif du siège")) {
      await vue(cl, "client photo");
      await cl.getByLabel("Prendre une photo", { exact: true }).setInputFiles(C("A-energie.ombre.jpg"));
      await cl.getByRole("heading", { name: /C'est bien reçu|C'est bon/ }).waitFor({ timeout: 60000 });
      ok("photo déposée depuis le téléphone", true);
      await vue(cl, "client recu");
      await suivant(cl, () => cl.getByRole("button", { name: /Continuer|Terminer/ }).click());
      photo = true;
    } else break;
    etape = await parcourir(cl, REPONSES);
    vues.push(...etape.vues);
  }
  ok("client : une question par écran, capital et document compris", capital && photo && vues.length >= 3, vues.join(" / ") + " puis " + etape.arret);
  // Le client s'arrête ici : ce qu'il a répondu est gardé, et rien n'est annoncé comme fini.
  await cl.getByText("Enregistré").first().waitFor();
  await entrer(cl, lien);
  t = await T(cl);
  ok("réponses partielles acceptées, reprise au bon endroit", /Il reste \d+ éléments?/.test(t) && t.includes("est gardé") && !/Votre part est terminée/.test(t), t);
  ok("réponses non réaffichées", !(await cl.content()).includes("Jaurès"));
  await vue(cl, "client reprend");
  // Depuis la liste, il répond dans l'ordre qu'il veut.
  for (const x of [/Les apports/, /choisi une banque/]) {
    await suivant(cl, () => cl.locator("main").getByRole("button", { name: x }).click());
    await parcourir(cl, REPONSES);
    await cl.getByText("Enregistré").first().waitFor();
    await entrer(cl, lien);
  }

  // 4. Les doutes remontent à l'équipe
  await eq.goto(D);
  await lu(eq);
  t = await T(eq);
  await vue(eq, "equipe doutes");
  ok("contradiction en tête du dossier : une seule chose à faire", /adresse/i.test(await eq.locator("[aria-label=Maintenant]").innerText()), t);
  await eq.locator("[aria-label=Maintenant] a.btn").click();
  await eq.waitForURL(/comparaison/);
  t = await T(eq);
  ok("contradiction : adresse déclarée ≠ pièce", t.includes("Jaurès") && t.includes("Tilleuls") && t.includes("Les deux sont exactes"), t);
  await eq.waitForTimeout(1200);
  await vue(eq, "equipe comparaison");
  const garder = (texte) => eq.locator("main section").filter({ hasText: texte }).getByRole("button", { name: "Garder cette adresse" });
  await garder("Jaurès").click();
  await eq.getByRole("region", { name: "Que corriger ?" }).waitFor();
  t = await T(eq);
  ok(
    "contradiction : dit ce qui va être corrigé, avant de le faire",
    t.includes("sera remplacé par") && t.includes("Justificatif de domicile") && t.includes("Redemander le document à Camille") && t.includes("Les fichiers ne changent pas"),
    t,
  );
  await vue(eq, "equipe comparaison corriger");
  await eq.getByRole("button", { name: "Revenir au choix" }).click();
  ok("contradiction : rien n'est corrigé sans confirmation", (await garder("Tilleuls").count()) === 1);
  await eq.goto(D + "/informations");
  t = await T(eq);
  ok("« ne sait pas » remonte", t.includes("Incertain"), t);
  ok("question libre à lire", t.includes("Banque du Rhône") && /réponses? à lire/.test(t), t);
  await vue(eq, "equipe informations");
  await eq.goto(D + "/demande");
  t = await T(eq);
  ok("justificatif trop ancien : remplacement proposé avec son motif", /3 mois/.test(t), t);
  await eq.goto(D + "/demandes");
  t = await T(eq);
  ok("justificatif refusé : dit clairement dans la demande faite", t.includes("Ne convient pas, à redemander"), t);
  await vue(eq, "equipe demandes");
  await eq.goto(D + "/documents");
  ok("document rattaché à la demande", /par le client|Camille/i.test(await T(eq)), await T(eq));
  await vue(eq, "equipe documents");

  // Un mauvais type choisi à la main est signalé, et se corrige d'un geste.
  await eq.locator("main").getByRole("link", { name: /Justificatif de domicile/ }).first().click();
  await eq.waitForURL(/documents\//);
  await eq.getByRole("link", { name: "Le redemander" }).waitFor();
  t = await T(eq);
  ok("document refusé : dit quoi faire", /3 mois/.test(t) && t.includes("Il convient quand même"), t);
  ok("le fichier s'ouvre à côté, dans un nouvel onglet", (await eq.getByRole("link", { name: "Ouvrir le fichier" }).getAttribute("target")) === "_blank");
  await eq.waitForTimeout(1500);
  await vue(eq, "equipe document");
  await eq.getByText("Ce fichier", { exact: true }).click();
  ok("document : rappelle ce qui était demandé", /en réponse à : Justificatif du siège/.test(await T(eq)), await T(eq));
  await eq.getByRole("button", { name: "Changer le type, ou l'écarter" }).click();
  ok(
    "le type retenu est affiché",
    (await eq.locator("button[aria-pressed=true]").first().innerText()).includes("Justificatif de domicile"),
  );
  await eq.getByRole("group", { name: "Type du document" }).getByRole("button", { name: "Projet de statuts" }).or(eq.getByRole("group", { name: "Type du document" }).getByRole("button", { name: /^Statuts/ })).first().click();
  const bien = eq.getByRole("button", { name: "C'est bien : Justificatif de domicile" });
  await bien.waitFor({ timeout: 60000 });
  await vue(eq, "equipe mauvais type");
  await bien.click();
  await eq.getByRole("link", { name: "Le redemander" }).waitFor({ timeout: 60000 });
  ok("mauvais type signalé puis corrigé", true);
  await eq.getByRole("button", { name: "Ce n'est pas le bon document" }).click();
  await eq.getByRole("button", { name: "Écarter ce document" }).click();
  // Tant que la page est ouverte sur le choix du type, le bouton devient « Reprendre ».
  await eq.getByRole("button", { name: "Reprendre ce document" }).waitFor();
  await eq.reload();
  t = await T(eq);
  ok("document écarté : plus aucune question", t.includes("Document écarté") && !/Il convient quand même|Le redemander/.test(t), t);
  await eq.getByRole("button", { name: "Reprendre ce document" }).click();
  await eq.getByRole("link", { name: "Le redemander" }).waitFor();
  await eq.goto(BASE + "/equipe?action=trancher&a=moi");
  ok("contradiction en tête de file", /Atelier Boréal|Camille Durantin/.test(await T(eq)), await T(eq));
  await cab.goto(BASE + "/cabinet/formalites");
  t = await T(cab);
  ok("cabinet : seulement ses 5 éléments", t.includes("À vous : 5 éléments") && !/contradiction/i.test(t), t);
  await vue(cab, "cabinet liste");
  await cab.goto(BASE + "/cabinet");
  await vue(cab, "cabinet accueil");
  await cab.goto(BASE + "/cabinet/dossiers/" + id);
  t = await T(cab);
  ok("cabinet : aucun doute affiché", !/Jaurès|contradiction|Incertain/.test(t) && t.includes("Nous avons besoin de vous"), t);
  await vue(cab, "cabinet dossier a vous");
  await cab.getByRole("link", { name: /^Demandes et échanges/ }).click();
  await cab.getByRole("heading", { name: "Votre réponse est attendue" }).waitFor();
  t = await T(cab);
  ok("échanges : ce qui est attendu est séparé de ce qui est traité", !/total/i.test(t) && (await cab.locator("main section li").count()) >= 4, t);
  await vue(cab, "cabinet echanges");
  await cab.goto(BASE + "/cabinet/dossiers/" + id);
  await cab.getByRole("link", { name: "Répondre maintenant" }).click();
  await cab.getByRole("button", { name: "Commencer" }).waitFor();
  const cabBrut = await cab.locator("main").textContent();
  await vue(cab, "cabinet commence");
  await cab.getByRole("button", { name: "Commencer" }).click();
  await cab.getByRole("heading", { name: "Lettre de mission signée" }).waitFor();
  const DU_CABINET = [
    ["premier exercice", "2027-12-31"],
    ["régime fiscal", "Impôt sur les sociétés"],
    ["TVA", "Réel simplifié"],
    ["rémunéré", "Non"],
  ];
  // La lettre de mission vient du cabinet, déjà signée : Légalgo la garde, sans la rédiger.
  let fin = await parcourir(cab, DU_CABINET);
  ok("cabinet : sa lettre de mission lui est demandée", fin.arret.includes("Lettre de mission signée"), fin.arret);
  await cab.getByLabel("Choisir un fichier", { exact: true }).and(cab.locator("input")).setInputFiles({
    name: "lettre-de-mission.pdf", mimeType: "application/pdf", buffer: await navigateurPdf("LETTRE DE MISSION\nEntre le cabinet Lumière et Madame Camille DURANTIN\nPour la création de sa société."),
  });
  await cab.getByRole("heading", { name: /C'est bien reçu|C'est bon/ }).waitFor({ timeout: 60000 });
  await vue(cab, "cabinet lettre de mission");
  await suivant(cab, () => cab.getByRole("button", { name: /Continuer|Terminer/ }).click());
  const reste = await parcourir(cab, DU_CABINET);
  fin = { vues: [...fin.vues, ...reste.vues], arret: reste.arret };
  ok("questions du cabinet seulement", fin.vues.length === 4 && !/banque/.test(cabBrut + fin.vues), fin.vues.join(" / ") + fin.arret);
  await cab.getByRole("heading", { name: "Vos réponses sont envoyées" }).waitFor();
  await vue(cab, "cabinet a repondu");
  await cab.getByRole("link", { name: "Revenir au dossier" }).last().click();
  await cab.getByRole("region", { name: "En ce moment" }).waitFor();
  ok("cabinet : plus rien à faire", /n'avez rien à faire/.test(await T(cab)) && !/À vous :/i.test(await T(cab)), await T(cab));

  // 5. L'équipe tranche et redemande une fois
  // La lettre n'a pas de règle de lecture : une personne l'ouvre et dit que c'est elle.
  await eq.goto(D);
  await lu(eq);
  await eq.goto(D + "/documents");
  await eq.locator("main").getByRole("link", { name: /lettre-de-mission/ }).first().click();
  await eq.waitForURL(/documents\/[0-9a-f-]{36}/);
  await eq.getByRole("heading", { name: "Quel est ce document ?" }).waitFor();
  await vue(eq, "equipe lettre de mission");
  await eq.getByRole("button", { name: "Lettre de mission", exact: true }).first().click();
  await eq.waitForTimeout(1500);
  await lu(eq);
  await eq.goto(D + "/documents");
  ok("lettre de mission : reconnue par une personne, gardée dans le dossier", (await T(eq)).includes("Lettre de mission"), await T(eq));
  // Lecture corrigée depuis la comparaison, dans un sens puis dans l'autre : le fichier, lui, ne change pas.
  const corriger = async () => {
    await eq.getByRole("button", { name: "Corriger", exact: true }).click();
    await eq.getByRole("heading", { name: "C'est corrigé" }).waitFor();
  };
  // Un échec se dit, sans perdre le choix ; la correction se rejoue.
  await eq.goto(D);
  await eq.locator("[aria-label=Maintenant] a.btn").click();
  await eq.waitForURL(/comparaison/);
  await garder("Jaurès").click();
  await eq.route("**/comparaison?**", (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
  await eq.getByRole("button", { name: "Corriger", exact: true }).click();
  await eq.getByText("Connexion interrompue. Réessayez.").waitFor();
  await vue(eq, "equipe correction echec");
  await eq.unroute("**/comparaison?**");
  await corriger();
  await vue(eq, "equipe corrige");
  await eq.locator("main a.btn").click();
  await eq.waitForURL((u) => !u.href.includes("CMP-SIEGE"));
  ok("correction : la suite ne repose pas la même question", !/adresse du siège/i.test(await eq.locator("main h1").first().innerText()));
  const malLu = async (bonne) => {
    await eq.goto(D);
    await eq.locator("[aria-label=Maintenant] a.btn").click();
    await eq.waitForURL(/comparaison/);
    await garder(bonne).click();
    await corriger();
    ok("correction : la réussite est annoncée, avec la valeur gardée", (await T(eq)).includes(bonne));
    await eq.goto(D);
    t = await T(eq);
    ok("mauvaise lecture remplacée par la bonne valeur : " + bonne, !/adresse du siège/i.test(await eq.locator("[aria-label=Maintenant]").innerText()), t);
  };
  await eq.goto(D + "/informations");
  await eq.getByRole("button", { name: /Modifier : À quelle adresse/ }).click();
  const adr = eq.locator("#info-siege_adresse");
  await adr.fill("12 rue des Tilleuls, 69003 Lyon");
  await eq.getByRole("button", { name: "Enregistrer" }).click();
  await adr.waitFor({ state: "detached" });
  await malLu("Tilleuls");
  await eq.goto(D + "/informations");
  await eq.getByRole("button", { name: "C'est lu" }).click();
  await eq.getByRole("button", { name: "C'est lu" }).waitFor({ state: "detached" });
  await eq.getByRole("button", { name: /Modifier : Qu'apportez-vous/ }).click();
  await eq.locator("#info-apports").selectOption({ index: 1 });
  await eq.getByRole("button", { name: "Enregistrer" }).click();
  await eq.locator("#info-apports").waitFor({ state: "detached" });
  t = await T(eq);
  ok("incertitudes levées", !/Incertain|à lire/.test(t), t);
  await eq.goto(D);
  t = await T(eq);
  ok("contradiction levée", !/adresse du siège|arrêté/i.test(t) && /reste.* à demander/.test(t), t);
  await eq.goto(D + "/demande");
  const pere = eq.getByRole("button", { name: /^Demander : .*père du président/ });
  if (!(await pere.isVisible())) await eq.locator("main > details > summary").click().catch(() => {});
  if (await pere.isVisible()) await pere.click();
  await vue(eq, "equipe redemande");
  await eq.getByRole("button", { name: /^Valider/ }).click();
  if (COURRIELS) {
    await eq.locator("main").getByText(/e-mail/i).first().waitFor();
    await courrier.calme();
    const liens = new Set(recus(EMAIL, /Il manque/).map((m) => m.texte.match(/portail#[0-9a-f]{64}/)?.[0]));
    ok("nouvelle demande : un nouvel e-mail, le même lien", recus(EMAIL, /Il manque/).length === 2 && liens.size === 1, [recus(EMAIL, /Il manque/).length, liens.size].join());
  } else {
    await eq.getByRole("heading", { name: "Envoyez ce message à Camille" }).waitFor();
    t = await T(eq);
    ok("lien encore valable : pas de nouveau lien", !/portail\//.test(t), t);
    ok(
      "l'équipe sait que le client garde le même lien, avec un message à copier",
      t.includes("Il garde le même lien") && (await eq.getByRole("button", { name: "Copier ce message" }).count()) === 1,
      t,
    );
  }
  await vue(eq, "equipe meme lien");

  // 6. Le client complète avec le même lien
  await entrer(cl, lien);
  t = await T(cl);
  ok("client : sait que son document est à remplacer", /À remplacer/.test(t), t);
  ok("client : ce qui manque est ouvert", /[Jj]ustificatif du siège/.test(t) && /père du président/.test(t), t);
  await vue(cl, "client deuxieme demande");
  await cl.getByRole("button", { name: "Reprendre" }).click();
  const RESTE = [
    ["père du président", "Paul Durantin"],
    ["mère du président", "Hélène Marchal"],
    ["verserez-vous", "1000"],
    ["président de la société", 0],
    ["situation matrimoniale", 0],
  ];
  for (let i = 0, depose = false; i < 6; i++) {
    await cl.waitForTimeout(150);
    etape = await parcourir(cl, RESTE);
    if (depose || !etape.arret.includes("Justificatif du siège")) break;
    ok("client : le motif du refus est dit", (await T(cl)).includes("ne convient pas"), await T(cl));
    await vue(cl, "client remplace");
    await cl.getByLabel("Choisir un fichier", { exact: true }).and(cl.locator("input")).setInputFiles(F("facture-recente.pdf"));
    await cl.getByRole("heading", { name: "C'est bon, il convient" }).waitFor({ timeout: 60000 });
    ok("justificatif récent accepté automatiquement", true);
    await vue(cl, "client accepte");
    await suivant(cl, () => cl.getByRole("button", { name: /Continuer|Terminer/ }).click());
    depose = true;
  }
  await cl.getByRole("heading", { name: "Votre part est terminée" }).waitFor();
  t = await T(cl);
  ok("client : sa part est finie, la formalité continue", t.includes("La formalité, elle, continue") && t.includes("Légalgo s'en occupe"), t);
  await vue(cl, "client termine");
  await entrer(cl, lien);
  ok("client : retrouve la même fin en rouvrant son lien", (await T(cl)).includes("Votre part est terminée"), await T(cl));

  // 7. Le dossier avance
  await eq.goto(D);
  await lu(eq);
  t = await T(eq);
  ok("une question à trancher par l'équipe", /L'activité est-elle réglementée/.test(t) && t.includes("Votre réponse dit si"), t);
  await vue(eq, "equipe question");
  await eq.locator("[aria-label=Maintenant] a.btn").click();
  await eq.waitForURL(/informations/);
  const reglementee = eq.locator("main li").filter({ hasText: "L'activité est-elle réglementée" }).last();
  if (!(await reglementee.isVisible())) await eq.evaluate(() => document.querySelectorAll("main details").forEach((d) => (d.open = true)));
  await reglementee.getByRole("button", { name: "Non", exact: true }).click();
  await eq.waitForTimeout(800);
  await eq.goto(D);
  t = await T(eq);
  ok(
    "étape suivante : audit et rédaction",
    /Étape 2 sur 7/i.test(await eq.locator("main").textContent()) && /projet de statuts/i.test(t),
    t,
  );
  await vue(eq, "equipe etape suivante");
  ok("statuts : préparés par Légalgo, rien à faire pour le client", t.includes("Le client et le cabinet n'ont rien à faire"), t);
  // Une somme à verser plus grande que le capital arrête le dossier avant toute rédaction.
  const verser = async (somme) => {
    await eq.goto(D + "/informations");
    await eq.getByRole("button", { name: /Modifier : Quelle somme verserez/ }).click();
    await eq.locator("#info-capital_verse").fill(somme);
    await eq.getByRole("button", { name: "Enregistrer" }).click();
    await eq.locator("#info-capital_verse").waitFor({ state: "detached" });
    await eq.goto(D);
    return T(eq);
  };
  t = await verser("2000");
  ok("somme à verser supérieure au capital : signalée", t.includes("La somme à verser ne va pas avec le capital"), t);
  await eq.locator("[aria-label=Maintenant] a.btn").click();
  await eq.waitForURL(/comparaison/);
  t = await T(eq);
  ok(
    "montants incompatibles : l'un des deux se corrige, impossible de garder les deux",
    t.includes("dépasse le capital") && (await eq.getByRole("link", { name: "Corriger ce montant" }).count()) === 2 && !/Les deux sont exactes|Garder/.test(t),
    t,
  );
  await vue(eq, "equipe montants");
  await eq.goto(D + "/statuts");
  t = await T(eq);
  ok("statuts : la raison du blocage est dite", t.includes("La somme à verser dépasse le capital"), t);
  await vue(eq, "equipe statuts bloques");
  t = await verser("1000");
  ok("montant corrigé : la rédaction peut commencer", t.includes("Le projet de statuts est à préparer"), t);
  await eq.getByRole("link", { name: "Préparer les statuts" }).click();
  await eq.waitForURL(/\/statuts$/);
  t = await T(eq);
  ok("statuts : ce qui manque est demandé, pas deviné", /Il manque \d+ informations/.test(t) && t.includes("Modèle provisoire"), t);
  ok("statuts : impossible à ranger tant qu'il manque quelque chose", (await eq.getByRole("button", { name: "Ajouter au dossier" }).count()) === 0);
  await vue(eq, "equipe statuts manque");
  const CASES = {
    objet_social: "La fabrication et la vente de meubles en bois", tribunal_ville: "Lyon", nombre_actions: "abc",
    associe_civilite: "Madame", associe_nom: nom, associe_naissance: "1988-05-04", associe_lieu: "Lyon", associe_nationalite: "française",
    associe_adresse: "12 rue des Tilleuls 69003 Lyon", mandat_president: "3", mandataire: nom, actes_accomplis: "Néant", apports: "De l'argent seulement",
  };
  const remplir = async () => {
    for (const [code, valeur] of Object.entries(CASES)) {
      const champ = eq.locator("form #case-" + code);
      if (!(await champ.count())) continue;
      if (await champ.evaluate((x) => x.tagName === "SELECT")) await champ.selectOption(valeur);
      else await champ.fill(valeur);
    }
    const separe = eq.getByLabel(/nommé par un acte séparé/);
    if (await separe.count()) await separe.selectOption("Non");
    await eq.getByRole("button", { name: /^Enregistrer/ }).click();
  };
  await remplir();
  await eq.getByText("Indiquez un nombre.").waitFor();
  ok("statuts : réponse mal formée refusée, le reste n'est pas perdu", (await eq.locator("#case-tribunal_ville").inputValue()) === "Lyon");
  CASES.nombre_actions = "100";
  await remplir();
  await eq.getByRole("heading", { name: "Le projet de statuts est prêt, relisez-le" }).waitFor();
  t = (await eq.getByRole("region", { name: "Projet de statuts" }).innerText()).replace(/[\u00a0\u202f]/g, " ");
  ok(
    "statuts : rédigés avec le dossier, sans case vide",
    t.includes("Atelier Boréal") && /100 actions de/.test(t) && t.includes("née le 4 mai 1988") && t.includes("12 rue des Tilleuls") && !/à compléter|undefined|\{\{/.test(t),
    t.slice(0, 2500),
  );
  ok("statuts : ville et date laissées pour le jour de la signature", /, le …+ \(à remplir le jour de la signature\)/.test(t), t.slice(-900));
  const ranger = eq.getByRole("button", { name: "Ajouter au dossier" });
  ok("statuts : rien n'est rangé sans relecture", await ranger.isDisabled());
  await vue(eq, "equipe statuts prets");
  const adresseWord = await eq.getByRole("link", { name: "Télécharger en Word" }).getAttribute("href");
  const word = await eq.context().request.get(BASE + adresseWord);
  ok("statuts : téléchargés en Word", word.status() === 200 && /wordprocessingml/.test(word.headers()["content-type"]), word.status());
  fs.writeFileSync(`${DIR}/projet-de-statuts-${M}.docx`, await word.body());
  ok("statuts : un autre texte que celui relu n'est jamais donné", (await eq.context().request.get(BASE + adresseWord.replace(/empreinte=.*/, "empreinte=0"))).status() === 409);
  const interdit = await cab.context().request.get(BASE + adresseWord);
  ok("statuts : fermés au cabinet", !/wordprocessingml/.test(interdit.headers()["content-type"]), interdit.status());
  await eq.getByLabel("J'ai relu tout le projet").check();
  await ranger.click();
  await eq.getByRole("heading", { name: "Le projet de statuts est dans le dossier" }).waitFor({ timeout: 60000 });
  await vue(eq, "equipe statuts ranges");
  await eq.getByRole("link", { name: "Revenir au dossier" }).click();
  await eq.waitForURL(D);
  await lu(eq);
  await eq.reload();
  t = await T(eq);
  ok("statuts : relus par Légalgo sans aucun doute, étape suivante", /Étape 3 sur 7/i.test(await eq.locator("main").textContent()) && !/à vérifier|à trancher|signé \?/i.test(t), t);
  await vue(eq, "equipe apres statuts");
  await eq.goto(D + "/statuts");
  ok("statuts : ceux déjà rangés sont signalés", (await T(eq)).includes("Des statuts sont déjà dans le dossier"));
  // La feuille est à côté de la zone principale.
  const feuille = () => eq.locator("article").innerText();
  // Le cabinet relit dans son espace : seulement quand l'équipe le lui demande.
  await cab.goto(BASE + "/cabinet/dossiers/" + id + "/statuts");
  ok("cabinet : pas de relecture tant qu'elle n'est pas demandée", !cab.url().endsWith("/statuts"), cab.url());
  const demanderRelecture = async () => {
    await eq.getByRole("button", { name: "Demander au cabinet" }).click();
    await eq.getByText("Le cabinet doit relire ces statuts").waitFor();
    await cab.goto(BASE + "/cabinet");
    // Un autre dossier du cabinet peut attendre aussi : le panneau en montre alors la liste.
    await cab.locator(`a[href="/cabinet/dossiers/${id}/repondre"]`).first().click();
    await cab.getByRole("heading", { name: "Relisez les statuts" }).waitFor();
  };
  await demanderRelecture();
  t = await T(cab);
  ok("cabinet : lit le texte entier, sans aucun doute affiché", t.includes("ARTICLE 34") && !/Informations utilisées|contradiction|à compléter/i.test(t), t.slice(0, 800));
  ok("cabinet : rien à valider sans avoir relu", await cab.getByRole("button", { name: "Valider les statuts" }).isDisabled());
  await vue(cab, "cabinet statuts");
  await cab.getByRole("button", { name: "Demander une correction" }).click();
  await cab.getByLabel("Que faut-il corriger ?").fill("Le mandat doit durer cinq ans.");
  await cab.getByRole("button", { name: "Envoyer à Légalgo" }).click();
  await cab.getByRole("heading", { name: "Votre correction est envoyée" }).waitFor();
  await eq.goto(D);
  ok("correction du cabinet : en tête du dossier", (await eq.locator("[aria-label=Maintenant]").innerText()).includes("Le mandat doit durer cinq ans."), await T(eq));
  await eq.goto(D + "/statuts");
  ok("correction du cabinet : affichée avec les statuts, toujours provisoires", (await T(eq)).includes("Le cabinet demande une correction") && (await feuille()).includes("PROJET DE STATUTS"));
  await vue(eq, "equipe statuts correction");
  await demanderRelecture();
  await cab.getByLabel("J'ai relu tout le texte").check();
  await cab.getByRole("button", { name: "Valider les statuts" }).click();
  await cab.getByRole("heading", { name: "Vous avez validé les statuts" }).waitFor();
  await vue(cab, "cabinet statuts valides");
  await eq.goto(D + "/statuts");
  t = await T(eq);
  ok("accord du cabinet : statuts définitifs", t.includes("Les statuts sont prêts à signer") && t.includes("validée par le cabinet le") && (await feuille()).includes("STATUTS CONSTITUTIFS") && !(await feuille()).includes("PROJET DE STATUTS"), t.slice(0, 900));
  await eq.getByText("Ville et date de signature").click();
  await eq.getByLabel("Ville de signature").fill("Annecy");
  await eq.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await eq.getByText("à Annecy, le ……").or(eq.getByText("Annecy", { exact: true })).first().waitFor();
  ok("ville ajoutée après l'accord : le texte reste validé", (await T(eq)).includes("Les statuts sont prêts à signer"));
  await eq.getByRole("button", { name: "Revenir au projet provisoire" }).click();
  await eq.getByRole("heading", { name: "Le projet de statuts est prêt, relisez-le" }).waitFor();
  const definitif = eq.getByRole("button", { name: "Passer en définitif" });
  ok("définitif : impossible sans l'accord du cabinet ou du client", await definitif.isDisabled());
  const noterAccord = async () => {
    await eq.getByLabel("Le cabinet ou le client a accepté ce texte exact").check();
    ok("accord reçu ailleurs : il faut dire de qui", await definitif.isDisabled());
    await eq.getByLabel("Qui a donné son accord, et comment ?").fill("Léa Morel, du cabinet Lumière, par e-mail");
    await definitif.click();
  };
  await eq.getByLabel("Ville de signature").fill("Lyon");
  await eq.getByLabel("Date de signature").fill("2027-02-01");
  await vue(eq, "equipe statuts a valider");
  await noterAccord();
  await eq.getByRole("heading", { name: "Les statuts sont prêts à signer" }).waitFor();
  t = (await eq.getByRole("region", { name: "Statuts à signer" }).innerText()).replace(/[\u00a0\u202f]/g, " ");
  ok("définitif : plus aucune mention provisoire, ville et date écrites", !/provisoire|projet de statuts|à remplir/i.test(t) && t.includes("à Lyon, le 1er février 2027"), t.slice(0, 400) + t.slice(-900));
  await vue(eq, "equipe statuts definitifs");
  const signer = await eq.context().request.get(BASE + (await eq.getByRole("link", { name: "Télécharger pour signer" }).getAttribute("href")));
  ok("définitif : téléchargé sous son nom", signer.status() === 200 && decodeURIComponent(signer.headers()["content-disposition"]).includes("Statuts à signer"), signer.headers()["content-disposition"]);
  fs.writeFileSync(`${DIR}/statuts-a-signer-${M}.docx`, await signer.body());
  ok("définitif : le projet provisoire n'est plus donné", (await eq.context().request.get(BASE + adresseWord)).status() === 409);
  ok("définitif : fermé au cabinet", !/wordprocessingml/.test((await cab.context().request.get(BASE + adresseWord)).headers()["content-type"]));
  // L'envoi se fait chez le prestataire ; Légalgo note, et n'annonce rien de plus.
  const signature = eq.getByRole("region", { name: "Signature", exact: true });
  ok("signature : dit clairement que rien ne part tout seul", (await signature.innerText()).includes("aucun prestataire n'est encore relié"), await signature.innerText());
  await eq.getByLabel("Où faites-vous signer ?").selectOption("Yousign");
  await vue(eq, "equipe signature a envoyer");
  await eq.getByRole("button", { name: "Je les ai envoyés" }).click();
  await eq.getByRole("heading", { name: "Les statuts sont à la signature" }).waitFor();
  ok("signature : en attente, chez qui et depuis quand", /Yousign, envoi noté le \d\d\/\d\d\/\d{4}/.test(await signature.innerText()), await signature.innerText());
  await vue(eq, "equipe signature en attente");
  // Une information change après la validation : le texte redevient provisoire de lui-même.
  await eq.getByText("Informations utilisées").click();
  await eq.getByRole("button", { name: /Modifier : Durée du mandat/ }).click();
  await eq.locator("#case-mandat_president").fill("4");
  await eq.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await eq.getByText("Le dossier a changé depuis la validation").waitFor();
  ok("signature : l'envoi périmé est signalé", (await T(eq)).includes("Le texte a changé depuis l'envoi"));
  await vue(eq, "equipe signature a renvoyer");
  await eq.getByRole("button", { name: "C'est annulé" }).click();
  await eq.getByText("Le texte a changé depuis l'envoi").waitFor({ state: "detached" });
  ok("définitif : perdu dès que le texte change", (await eq.getByRole("region", { name: "Projet de statuts" }).innerText()).includes("PROJET DE STATUTS"));
  await noterAccord();
  await eq.getByRole("button", { name: "Revenir au projet provisoire" }).click();
  await eq.getByRole("heading", { name: "Le projet de statuts est prêt, relisez-le" }).waitFor();
  ok("définitif : retour au provisoire possible", (await definitif.count()) === 1);

  // Un projet rédigé par Légalgo n'est pas mal lu : il est refait avec la bonne valeur, l'ancien est écarté.
  await eq.goto(D + "/informations");
  await eq.getByRole("button", { name: /Modifier : Quel montant souhaitez-vous/ }).click();
  await eq.locator("#info-capital").fill("2000");
  await eq.getByRole("button", { name: "Enregistrer" }).click();
  await eq.locator("#info-capital").waitFor({ state: "detached" });
  await eq.goto(D);
  await eq.locator("[aria-label=Maintenant] a.btn").click();
  await eq.waitForURL(/comparaison/);
  await eq.locator("main section").filter({ hasText: /2.000/ }).getByRole("button", { name: "Garder ce montant" }).click();
  t = await T(eq);
  ok("projet de Légalgo : à refaire, jamais « mal lu »", t.includes("Projet de statuts, à refaire"), t);
  await corriger();
  await vue(eq, "equipe corrige statuts");
  await eq.getByRole("link", { name: "Refaire les statuts" }).click();
  await eq.getByRole("heading", { name: "Le projet de statuts est prêt, relisez-le" }).waitFor();
  ok("projet refait avec la bonne valeur", /Au\scapital\sde\s2\s000\seuros/.test(await feuille()), (await feuille()).slice(0, 900));
  await eq.goto(D + "/documents");
  ok("ancien projet écarté, pas supprimé", (await T(eq)).includes("Écarté, il ne compte plus"), await T(eq));

  // La même carte déposée deux fois et une date déclarée différente : un seul choix règle tout.
  await eq.locator("main input[type=file]").first().setInputFiles(C("A-cni.photo.jpg"));
  await eq.locator("main").getByRole("link", { name: /Pièce d'identité/ }).nth(1).waitFor({ timeout: 90000 });
  await eq.goto(D);
  await lu(eq);
  const datesDeNaissance = async (date) => {
    await eq.goto(D + "/statuts");
    await eq.getByText("Informations utilisées").click();
    await eq.getByRole("button", { name: /Modifier : Date de naissance/ }).click();
    await eq.locator("#case-associe_naissance").fill(date);
    await eq.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await eq.locator("#case-associe_naissance").waitFor({ state: "detached" });
    await eq.getByRole("checkbox", { name: "J'ai relu tout le projet" }).check();
    await eq.getByRole("button", { name: "Ajouter au dossier" }).click();
    await eq.getByRole("heading", { name: "Le projet de statuts est dans le dossier" }).waitFor({ timeout: 60000 });
    await eq.goto(D);
    await lu(eq);
    await eq.locator("[aria-label=Maintenant] a.btn").click();
    await eq.waitForURL(/comparaison/);
  };
  await datesDeNaissance("1980-12-26");
  const garderDate = (texte) => eq.locator("main section").filter({ hasText: texte }).getByRole("button", { name: "Garder cette date" }).click();
  await garderDate("04/05/1988");
  t = await T(eq);
  ok("date : le projet et la réponse qui le remplit sont corrigés ensemble", t.includes("Projet de statuts, à refaire") && t.includes("Réponse enregistrée"), t);
  await corriger();
  await eq.getByRole("link", { name: "Refaire les statuts" }).click();
  await eq.getByRole("heading", { name: "Le projet de statuts est prêt, relisez-le" }).waitFor();
  ok("date : le projet refait a la bonne date", /4\smai\s1988/.test(await feuille()) && !/1980/.test(await feuille()));
  await datesDeNaissance("1980-12-26");
  await garderDate("26/12/1980");
  t = await T(eq);
  ok("date : les deux exemplaires de la carte sont listés", (t.match(/A-cni\.photo\.jpg/g) ?? []).length === 2, t);
  await corriger();
  await eq.goto(D);
  t = await T(eq);
  ok("date : la question ne revient plus", !/naissance|contredisent/i.test(t), t);

  // Du texte validé jusqu'aux statuts signés.
  await eq.goto(D + "/statuts");
  await noterAccord();
  await eq.getByLabel("Où faites-vous signer ?").selectOption("Universign");
  await eq.getByRole("button", { name: "Je les ai envoyés" }).click();
  await eq.getByRole("heading", { name: "Les statuts sont à la signature" }).waitFor();
  // Le fichier rendu par un prestataire : un PDF qui porte une signature électronique.
  const pdf = await navigateurPdf(await feuille());
  await eq.goto(D + "/documents");
  ok(
    "documents : l'ajout de fichier est au-dessus de la liste",
    await eq.evaluate(() => document.querySelector("main input[type=file]").parentElement.getBoundingClientRect().top < document.querySelector("#documents").getBoundingClientRect().top),
  );
  await eq.locator("main input[type=file]").first().setInputFiles({ name: "statuts-signes.pdf", mimeType: "application/pdf", buffer: pdf });
  await eq.locator("main").getByRole("link", { name: /statuts-signes/ }).first().waitFor({ timeout: 90000 });
  await eq.goto(D);
  await lu(eq);
  await eq.goto(D + "/statuts");
  // Un fichier signé ne suffit pas : une personne le compare au texte accepté.
  const comparer = eq.getByRole("region", { name: "Comparer les statuts signés" });
  await comparer.waitFor();
  ok("statuts signés : pas encore comptés avant la comparaison", !(await T(eq)).includes("Les statuts sont signés"));
  ok("statuts signés : impossible à confirmer sans tout vérifier", await comparer.getByRole("button", { name: "C'est le bon texte" }).isDisabled());
  await vue(eq, "equipe statuts a comparer");
  for (const point of [/mot pour mot/, /ville et la date/, /signature est présente/]) await comparer.getByLabel(point).check();
  await comparer.getByRole("button", { name: "C'est le bon texte" }).click();
  await eq.getByText("Les statuts sont signés").first().waitFor();
  await eq.getByText("Versions et réponses").click();
  t = await T(eq);
  ok("statuts : chaque version et chaque accord restent consultables", /version 1/.test(t) && t.includes("Le cabinet a accepté") && t.includes("Accord reçu : Léa Morel"), t.slice(-1500));
  const ancienne = await eq.request.get(BASE + (await eq.getByRole("link", { name: "Projet, version 1", exact: true }).getAttribute("href")));
  ok("statuts : la version 1 est relue mot pour mot", ancienne.status() === 200 && (await ancienne.text()).includes("PROJET DE STATUTS"));
  t = await T(eq);
  ok("signature : terminée quand le fichier signé est accepté", t.includes("Les statuts sont signés"), t.slice(0, 900));
  await vue(eq, "equipe signature faite");

  // Un document demandé a sa page : ce que c'est, qui le donne, puis le dépôt.
  await eq.goto(D);
  t = await T(eq);
  ok("statuts signés : lus comme une seule pièce, sans fausse contradiction", !/contredisent|nomination/i.test(t), t);
  // Une question reste avant le dépôt du capital : on y répond.
  for (let i = 0; i < 4 && !(await eq.getByRole("link", { name: "Préparer le document" }).count()); i++) {
    const question = (await eq.locator("[aria-label=Maintenant] h2, [aria-label=Maintenant] h1").first().innerText()).replace(/\u2060/g, "").slice(0, 24);
    await eq.goto(D + "/informations");
    await eq.evaluate(() => document.querySelectorAll("main details").forEach((d) => (d.open = true)));
    const ligne = eq.locator("main li").filter({ hasText: question }).last();
    await ligne.getByRole("button", { name: "Non", exact: true }).click();
    await eq.waitForTimeout(800);
    await eq.goto(D);
  }
  const deposer = (nomFichier, buffer) => eq.locator("main input[type=file]").setInputFiles({ name: nomFichier, mimeType: "application/pdf", buffer });
  const convient = () => eq.getByRole("heading", { name: "C'est bon, il convient" }).waitFor({ timeout: 60000 });

  // La liste des souscripteurs : Légalgo la prépare, puis la relit une fois signée.
  await eq.getByRole("link", { name: "Préparer le document" }).click();
  await eq.waitForURL(/deposer\/souscripteurs/);
  await vue(eq, "equipe acte presentation");
  await eq.getByRole("link", { name: "Préparer avec Légalgo" }).click();
  await eq.getByRole("heading", { name: "La liste des souscripteurs est prête, relisez-la" }).waitFor();
  let acte = await feuille();
  ok("acte : rempli avec le dossier, et dit provisoire", /Camille, Rose DURANTIN/.test(acte) && /2\s000\seuros/.test(acte) && acte.includes("Modèle provisoire") && !acte.includes("à compléter"), acte);
  await vue(eq, "equipe acte pret");
  const acteWord = await eq.context().request.get(BASE + (await eq.getByRole("link", { name: "Télécharger le provisoire" }).getAttribute("href")));
  const nomWord = decodeURIComponent(acteWord.headers()["content-disposition"] ?? "");
  ok("acte : téléchargé en Word", acteWord.status() === 200 && /Liste des souscripteurs \(provisoire\) - .*\.docx$/.test(nomWord), nomWord);
  const ancien = await eq.request.get(D + "/actes/souscripteurs/fichier?empreinte=ancienne");
  ok("acte : un texte qui n'est plus celui relu n'est pas donné", ancien.status() === 409);
  await eq.getByLabel("L'expert-comptable a relu et validé ce texte").check();
  await eq.getByRole("button", { name: "Passer en définitif" }).click();
  await eq.getByText("Version définitive").waitFor();
  acte = await feuille();
  ok("acte validé : la mention provisoire disparaît", !/provisoire/i.test(acte) && /LISTE DES SOUSCRIPTEURS/.test(acte), acte);
  await vue(eq, "equipe acte definitif");
  await eq.getByLabel("Où faites-vous signer ?").selectOption("Yousign");
  await eq.getByRole("button", { name: "Je l'ai envoyée" }).click();
  await eq.getByText(/Yousign, envoi noté le/).waitFor();
  ok("acte : l'envoi à la signature est suivi", true);
  await eq.getByRole("link", { name: "Déposer la liste signée" }).click();
  await eq.waitForURL(/deposer\/souscripteurs/);
  await deposer("liste.pdf", await navigateurPdf(acte));
  await convient();
  await eq.goto(D);
  await eq.getByRole("link", { name: "Déposer le document" }).click();
  await eq.waitForURL(/deposer\/depot_fonds/);
  await eq.getByRole("heading", { name: "Attestation de dépôt des fonds" }).waitFor();
  t = await T(eq);
  ok("déposer : dit qui le donne, comment l'obtenir et quoi vérifier", t.includes("La banque ou le notaire du client") && t.includes("Comment l'obtenir") && t.includes("À vérifier avant de le déposer"), t);
  await vue(eq, "equipe deposer");
  await deposer("recette.pdf", fs.readFileSync(F("recette.pdf")));
  await eq.getByText("Légalgo n'a pas reconnu ce document").waitFor({ timeout: 60000 });
  await vue(eq, "equipe deposer mauvais");
  await eq.getByRole("link", { name: "Dire ce que c'est" }).click();
  await eq.getByRole("button", { name: "Écarter ce document" }).click();
  await eq.waitForTimeout(1500);
  await eq.goto(D + "/deposer/depot_fonds");
  await deposer("attestation.pdf", await navigateurPdf("BANQUE DU RHÔNE FICTIVE\nATTESTATION DE DÉPÔT DES FONDS\nNous attestons avoir reçu en dépôt, le 10 décembre 2026, la somme de 1 000 euros représentant la moitié du capital de la société en formation ATELIER BORÉAL, SASU, versée par Madame Camille DURANTIN pour 100 actions.\nFait à Lyon, le 10 décembre 2026."));
  await eq.getByRole("heading", { name: "C'est bon, il convient" }).waitFor({ timeout: 60000 });
  ok("déposer : le bon document est accepté sur place", true);
  await vue(eq, "equipe deposer accepte");
  ok("déposer : un document inconnu n'a pas de page", (await eq.goto(D + "/deposer/nimporte")).status() === 404);
  ok("déposer : fermé au cabinet", !(await (await cab.goto(D + "/deposer/depot_fonds")).text()).includes("Comment l'obtenir"));
  // Les autres documents, jusqu'à l'annonce.
  await eq.goto(D);
  await eq.getByRole("link", { name: "Préparer le document" }).click();
  await eq.waitForURL(/deposer\/non_condamnation/);
  await eq.getByRole("link", { name: "Préparer avec Légalgo" }).click();
  await eq.getByRole("heading", { name: "La déclaration est prête, relisez-la" }).waitFor();
  acte = await feuille();
  ok("déclaration : les parents viennent des réponses du client", /Père : \S+/.test(acte) && !acte.includes("à compléter"), acte);
  await eq.goto(D + "/deposer/non_condamnation");
  await deposer("declaration.pdf", await navigateurPdf(acte));
  await convient();
  await eq.goto(D + "/actes/procuration");
  await eq.getByText("Il manque 2 informations").waitFor();
  await vue(eq, "equipe acte incomplet");
  await eq.getByLabel("Qui dépose la formalité ?").fill("Démarches Fictives SAS");
  await eq.getByLabel("Son adresse").fill("8 rue Exemple 69002 Lyon");
  await eq.getByRole("button", { name: "Enregistrer 2 réponses" }).click();
  await eq.getByRole("heading", { name: "La procuration est prête, relisez-la" }).waitFor();
  acte = await feuille();
  ok("procuration : complétée sur place", acte.includes("donne pouvoir à Démarches Fictives SAS, 8 rue Exemple"), acte);
  await eq.goto(D + "/deposer/procuration");
  await deposer("procuration.pdf", await navigateurPdf(acte));
  await convient();
  await eq.goto(D + "/actes/annonce_legale");
  await eq.getByRole("heading", { name: "Le texte de l'annonce est prêt, relisez-le" }).waitFor();
  acte = await feuille();
  ok("annonce : texte complet, à la date des statuts signés", /Par acte sous seing privé en date du \d/.test(acte) && !acte.includes("à compléter"), acte);
  await vue(eq, "equipe acte annonce");
  await eq.getByLabel("L'expert-comptable a relu et validé ce texte").check();
  await eq.getByRole("button", { name: "Passer en définitif" }).click();
  await eq.getByLabel("À quel journal ou à quel site ?").fill("Le Courrier fictif");
  await eq.getByRole("button", { name: "Je l'ai envoyée" }).click();
  await eq.getByText(/Le Courrier fictif, envoi noté le/).waitFor();
  await eq.getByLabel("Date de parution").fill("2027-02-03");
  await eq.getByLabel("Référence de l'annonce").fill("CF-2027-88");
  await eq.getByRole("button", { name: "Enregistrer la parution" }).click();
  await eq.waitForTimeout(1200);
  await eq.reload();
  ok("annonce : support, date et référence gardés", (await eq.getByLabel("Référence de l'annonce").inputValue()) === "CF-2027-88" && (await eq.getByLabel("Date de parution").inputValue()) === "2027-02-03");
  await vue(eq, "equipe annonce envoyee");
  await eq.goto(D);
  t = await T(eq);
  ok("après les signatures : l'annonce, sans fausse contradiction", /l'annonce/.test(t) && !/contredisent/i.test(t), t);
  // Le texte de l'annonce n'est pas la preuve de sa parution, même si une personne le choisit.
  const fichierAnnonce = await navigateurPdf(acte);
  await eq.goto(D + "/deposer/annonce_legale");
  await deposer("texte-annonce.pdf", fichierAnnonce);
  await eq.getByText("C'est le texte de l'annonce, pas la preuve de sa parution").waitFor({ timeout: 60000 });
  await vue(eq, "equipe annonce texte refuse");
  await eq.getByRole("link", { name: "Ouvrir le document" }).click();
  await eq.waitForURL(/documents\/[0-9a-f-]{36}/);
  await eq.waitForTimeout(500);
  await eq.getByText("Ce fichier", { exact: true }).click();
  await eq.getByRole("button", { name: /Changer|type/i }).first().click();
  await eq.getByRole("button", { name: "Attestation de parution de l'annonce légale" }).click();
  await eq.getByText("Déposez l'attestation remise par le journal").waitFor();
  ok("texte de l'annonce : refusé comme attestation, même choisi à la main", true);
  await vue(eq, "equipe annonce type");
  await eq.goto(D + "/deposer/annonce_legale");
  await deposer("attestation-parution.pdf", await navigateurPdf("LE COURRIER FICTIF, support habilité\nATTESTATION DE PARUTION\nL'annonce légale suivante paraîtra le 3 février 2027 dans le département du Rhône.\n" + acte));
  await convient();
  await eq.goto(D);
  ok("avant le Kbis : aucun message de fin", !(await T(eq)).includes("Message pour le cabinet"));
  const suiviCab = BASE + "/cabinet/dossiers/" + id;
  await cab.goto(suiviCab);
  ok("cabinet, avant le Kbis : aucune création annoncée", !/est créée/.test(await T(cab)));

  // Le dépôt : toutes les pièces, la preuve, puis la référence.
  const repondreQuestions = async () => {
    for (let i = 0; i < 6; i++) {
      await eq.goto(D);
      await lu(eq);
      if (!(await eq.locator("[aria-label=Maintenant] a", { hasText: "Répondre" }).count())) return;
      const question = (await eq.locator("[aria-label=Maintenant] h2").first().innerText()).replace(/\u2060/g, "").slice(0, 24);
      await eq.goto(D + "/informations");
      await eq.evaluate(() => document.querySelectorAll("main details").forEach((d) => (d.open = true)));
      await eq.locator("main li").filter({ hasText: question }).last().getByRole("button", { name: "Non", exact: true }).click();
      await eq.waitForTimeout(800);
    }
  };
  await repondreQuestions();
  t = await T(eq);
  ok("dépôt : proposé quand toutes les pièces sont là", t.includes("Déposer la formalité à l'INPI"), t);
  await eq.getByRole("link", { name: "Préparer le dépôt" }).click();
  await eq.waitForURL(/\/depot$/);
  t = await T(eq);
  ok("dépôt : les pièces à joindre sont réunies", t.includes("Les pièces à joindre") && t.includes("Procuration") && !/À obtenir|À faire signer/.test(t), t);
  await eq.getByLabel("Référence du dépôt").fill("J00987654");
  ok("dépôt : rien ne se note sans la preuve", await eq.getByRole("button", { name: "Noter le dépôt" }).isDisabled());
  await vue(eq, "equipe depot a faire");
  const preuve = async (nomFichier) => {
    await eq.goto(D + "/deposer/preuve_depot");
    await deposer(nomFichier, await navigateurPdf("Récépissé fictif " + nomFichier));
    await eq.getByRole("button", { name: "C'est bien ce document" }).click({ timeout: 60000 });
    await convient();
    await eq.getByRole("link", { name: "Voir la suite" }).click();
    await eq.waitForURL(/\/depot$/);
  };
  const noterDepot = async (reference) => {
    await eq.getByLabel("Référence du dépôt").fill(reference);
    await eq.getByRole("button", { name: "Noter le dépôt" }).click();
    await eq.getByRole("heading", { name: "Qu'a répondu le greffe ?" }).waitFor();
  };
  await preuve("preuve-1.pdf");
  await noterDepot("J00987654");
  await vue(eq, "equipe depot note");
  await cab.goto(suiviCab);
  t = await T(cab);
  ok("cabinet : voit que le greffe étudie le dossier, sans rien à faire", /Étape 6 sur 7/i.test(await cab.locator("main").textContent()) && /n'avez rien à faire/.test(t), t);

  // Le greffe demande une correction : 48 heures, puis il reprend la main.
  await eq.getByLabel("Il demande une correction").check();
  ok("greffe : une demande sans motif ne s'enregistre pas", await eq.getByRole("button", { name: "Enregistrer", exact: true }).isDisabled());
  await eq.getByLabel("Que demande-t-il ?").fill("Préciser l'adresse du siège.");
  await eq.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await eq.getByRole("region", { name: "Demande du greffe" }).waitFor();
  await vue(eq, "equipe greffe demande");
  await eq.goto(BASE + "/equipe?q=boréal+durantin");
  ok("greffe : sa demande est en tête, avec l'échéance", /Répondre au greffe/.test(await T(eq)) && /À faire avant le/.test(await T(eq)), await T(eq));
  await cab.goto(suiviCab);
  t = await T(cab);
  ok("cabinet : informé simplement, jamais du motif interne", t.includes("éponse au greffe") && !t.includes("Préciser l'adresse"), t);
  await eq.goto(D + "/depot");
  await eq.getByLabel("Qu'avez-vous répondu sur le Guichet unique ?").fill("Adresse complétée.");
  await eq.getByRole("button", { name: "J'ai répondu au greffe" }).click();
  await eq.getByRole("heading", { name: "Qu'a répondu le greffe ?" }).waitFor();

  // Un rejet : on dépose de nouveau, avec une nouvelle preuve.
  await eq.getByLabel("Il rejette le dépôt").check();
  await eq.getByLabel("Pourquoi ?").fill("Pièce illisible.");
  await eq.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await eq.getByRole("heading", { name: "Déposer de nouveau" }).waitFor();
  await eq.getByLabel("Référence du dépôt").fill("J00987999");
  ok("rejet : l'ancienne preuve ne sert pas deux fois", await eq.getByRole("button", { name: "Noter le dépôt" }).isDisabled(), await T(eq));
  await vue(eq, "equipe depot rejete");
  await preuve("preuve-2.pdf");
  await noterDepot("J00987999");
  await eq.getByLabel("Le dossier est accepté").check();
  await eq.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await eq.getByRole("heading", { name: "Le greffe a accepté le dossier" }).waitFor();
  t = await T(eq);
  ok("dépôt : tout l'historique reste lisible", t.includes("J00987654") && t.includes("Pièce illisible.") && t.includes("Adresse complétée."), t);
  await vue(eq, "equipe depot accepte");
  await eq.goto(D + "/deposer/kbis");
  await deposer("kbis.pdf", await navigateurPdf("Greffe du Tribunal de commerce de Lyon\nExtrait Kbis\nEXTRAIT D'IMMATRICULATION PRINCIPALE AU REGISTRE DU COMMERCE ET DES SOCIÉTÉS\nImmatriculation au RCS, numéro : 732 829 320 R.C.S. Lyon\nDénomination ou raison sociale : ATELIER BORÉAL\nForme juridique : Société par actions simplifiée unipersonnelle"));
  await convient();
  await eq.goto(D);
  t = await T(eq);
  ok("Kbis reçu : rien n'est encore clos", !t.includes("Message pour le cabinet") && !t.includes("Remettre et clore"), t);
  await cab.goto(suiviCab);
  t = await T(cab);
  ok("cabinet : prend son Kbis dès qu'il arrive", t.includes("La société est créée") && t.includes("Télécharger le Kbis") && !/formalité (est )?terminée/i.test(t), t);
  await vue(cab, "cabinet kbis");
  // La société existe : le cabinet ne voit plus une étape en cours, l'équipe si.
  const sansEtape = async (page) => !/Étape \d sur 7/i.test(await page.locator("main").textContent());
  ok("cabinet : société créée, plus aucune étape affichée", (await sansEtape(cab)) && /Société créée\s*Dernières vérifications par Légalgo/.test(t) && !t.includes("rédige le projet"), t);
  ok("équipe : garde l'étape exacte", !(await sansEtape(eq)), await T(eq));
  await cab.goto(BASE + "/cabinet/formalites");
  await T(cab);
  const ligneCreee = await cab.locator("main li", { has: cab.locator(`a[href="/cabinet/dossiers/${id}"]`) }).first().textContent();
  ok("cabinet, liste : Kbis reçu à la place de l'étape", !/Étape \d/.test(ligneCreee) && ligneCreee.includes("Kbis reçu") && ligneCreee.includes("Société créée, dernières vérifications"), ligneCreee);
  await vue(cab, "cabinet liste kbis");
  await cab.goto(BASE + "/cabinet");
  t = await T(cab);
  ok("cabinet, accueil : la création est annoncée dès le Kbis", /La société .* est créée/.test(t) && t.includes("Société créée, dernières vérifications"), t);
  await vue(cab, "cabinet accueil kbis");
  await repondreQuestions();
  await eq.goto(D + "/deposer/statuts_enregistres");
  await deposer("statuts-enregistres.pdf", pdf);
  await eq.getByRole("button", { name: "C'est bien ce document" }).click({ timeout: 60000 });
  await convient();
  await repondreQuestions();
  const remise = eq.getByRole("region", { name: "Remise au cabinet" });
  await remise.waitFor();
  ok("remise : impossible sans avoir vérifié les documents", await remise.getByRole("button", { name: "Remettre et clore le dossier" }).isDisabled(), await T(eq));
  await vue(eq, "equipe remise");
  await remise.getByLabel("J'ai ouvert et vérifié ces documents").check();
  await remise.getByRole("button", { name: "Remettre et clore le dossier" }).click();
  await eq.getByRole("heading", { name: "La formalité est terminée" }).waitFor();
  t = await T(eq);
  ok("fin : le message pour le cabinet est prêt", t.includes("Message pour le cabinet") && /est créée et immatriculée sous le numéro 732\s829\s320/.test(t) && t.includes(suiviCab), t);
  await vue(eq, "equipe fin");
  if (COURRIELS) {
    await courrier.calme();
    const fins = recus("test.cabinet.epsilon@legalgo-test.local", /terminée/);
    ok("fin : le cabinet reçoit un e-mail, un seul, qui mène au dossier", fins.length === 1 && fins[0].texte.includes(suiviCab), fins.length);
    await eq.reload();
    ok("fin : l'équipe voit que l'e-mail est parti", (await T(eq)).includes("E-mail envoyé le"), await T(eq));
    await vue(eq, "equipe fin envoyee");
  }
  await cab.goto(BASE + "/cabinet");
  ok("cabinet : la création est annoncée à l'accueil", /La société .* est créée/.test(await T(cab)), await T(cab));
  await vue(cab, "cabinet accueil fin");
  await cab.getByRole("region", { name: "Sociétés créées" }).locator(`a[href$="${id}"]`).filter({ hasText: "Voir les documents" }).click();
  await cab.waitForURL(suiviCab);
  for (const [bouton, attendu] of [["Télécharger le Kbis", "kbis.pdf"], ["Télécharger les statuts enregistrés", "statuts-enregistres.pdf"], ["Télécharger les statuts signés", "statuts-signes.pdf"]]) {
    const recu = await cab.request.get(BASE + (await cab.getByRole("link", { name: bouton }).getAttribute("href")));
    ok("cabinet : " + bouton, recu.status() === 200 && (recu.headers()["content-disposition"] ?? "").includes(attendu), recu.headers()["content-disposition"]);
  }
  t = await T(cab);
  ok("fin : la formalité est terminée, sans parler de facturation", /formalité (est )?terminée/i.test(t) && !/factur/i.test(t), t);
  await vue(cab, "cabinet dossier fin");
  await cab.goto(suiviCab + "/documents");
  t = await T(cab);
  ok("documents : rangés, les livrables sous leur nom", /actes préparés/i.test(t) && /documents signés/i.test(t) && /documents officiels/i.test(t) && t.includes("Statuts signés") && t.includes("Kbis"), t);
  await vue(cab, "cabinet documents fin");
  await cab.goto(suiviCab + "/suivi");
  await cab.getByText("la société est immatriculée").waitFor();
  t = await T(cab);
  ok("suivi : les étapes clés ressortent, le courant est réuni", t.includes("Le greffe a accepté le dossier") && !/Légalgo a lu/.test(t), t);
  const montres = await cab.locator("main ol > li").count();
  ok("suivi : cinq événements d'abord, sans relire l'historique", montres === 5, montres);
  await cab.getByRole("button", { name: "Afficher l'historique complet" }).click();
  await cab.getByText("La formalité a été confiée à Légalgo").waitFor();
  ok("suivi : l'historique complet à la demande", (await cab.locator("main ol > li").count()) > 5);
  t = await T(cab);
  ok("suivi : tout le parcours y reste, sans le motif du greffe", ["Les statuts signés sont arrivés", "La formalité a été déposée à l'INPI", "Le greffe demande une correction", "Le greffe a rejeté le dépôt"].every((x) => t.includes(x)) && !/Pièce illisible|Préciser l'adresse/.test(t), t);
  await cab.goto(suiviCab + "/informations");
  const ficheSociete = await cab.locator('main a[href^="/cabinet/societes/"]').first().getAttribute("href");
  await cab.goto(BASE + "/cabinet/documents?societe=" + ficheSociete.split("/").at(-1));
  t = await T(cab);
  ok("bibliothèque : remplacés et écartés masqués d'office", !/Remplacé|Sans rapport|Écarté/.test(t) && /Documents officiels/i.test(t), t);
  await cab.getByRole("link", { name: "Afficher aussi les documents remplacés ou écartés" }).click();
  await cab.getByText("recette.pdf").first().waitFor();
  ok("bibliothèque : toujours consultables", true);
  await cab.goto(suiviCab + "/suivi");
  const suiviBrut = (await (await cab.request.get(`${BASE}/cabinet/historique?id=${id}`)).json()).faits;
  ok("suivi : les faits d'origine se déplient", suiviBrut.some(({ travaux }) => (travaux ?? []).length > 1));
  await vue(cab, "cabinet suivi fin");
  ok("acte : fermé au cabinet", !(await (await cab.goto(D + "/actes/procuration")).text()).includes("donne pouvoir") && !/wordprocessing/.test((await cab.request.get(D + "/actes/procuration/fichier")).headers()["content-type"] ?? ""));
  ok("acte : un document sans modèle n'a pas de page", (await eq.goto(D + "/actes/kbis")).status() === 404);
  // Un dossier clos ne bouge plus. Il se rouvre avec un motif, et garde sa remise.
  await entrer(cl, lien);
  ok("client : sa société est créée, plus rien ne lui est demandé", (await T(cl)).includes("Votre société est créée"), await T(cl));
  await vue(cl, "client fin");
  await eq.goto(D + "/informations");
  await eq.getByRole("button", { name: /Modifier : Quel montant souhaitez-vous/ }).click();
  await eq.locator("#info-capital").fill("9000");
  await eq.getByRole("button", { name: "Enregistrer" }).click();
  await eq.locator("main [role=alert], main .erreur").first().waitFor();
  await eq.goto(D);
  ok("dossier clos : une modification est refusée", (await T(eq)).includes("La formalité est terminée"));
  await eq.getByText("Rouvrir ce dossier").click();
  await eq.getByLabel("Pourquoi le rouvrir ?").fill("Vérification du lien client.");
  await eq.getByRole("button", { name: "Rouvrir", exact: true }).click();
  await eq.getByRole("region", { name: "Remise au cabinet" }).waitFor();
  ok("dossier rouvert : il se remet au travail", true);
  if (COURRIELS) {
    // Le lien transféré, le lien coupé et l'autorisation retirée ont leurs suites : code-client et communications.
    await courrier.calme();
    ok("aucun e-mail envoyé deux fois", new Set(courrier.messages.map(({ id: cle }) => cle)).size === courrier.messages.length);
    ok("aucune erreur dans les pages", !errs.length, errs.join(" | "));
    await b.close();
    await courrier.fermer();
    console.log(M, bad ? bad + " ÉCHEC(S) sur " + n : "TOUT PASSE : " + n);
    return;
  }
  // 8. Sécurité du lien
  const intrus = await page("intrus", tel);
  await entrer(intrus, lien.slice(0, -1) + (lien.endsWith("0") ? "1" : "0"));
  ok("lien modifié refusé", (await T(intrus)).includes("Lien non valable"));
  await intrus.goto(BASE + cl.url().slice(BASE.length));
  ok("adresse copiée sans le lien : rien ne s'ouvre", (await T(intrus)).includes("Rouvrez votre lien"), await T(intrus));
  await intrus.goto(BASE + "/portail/" + lien.split("#")[1]);
  ok("lien donné avant : il fonctionne, et son secret quitte l'adresse", /\/portail\/[0-9a-f]{16}$/.test(intrus.url()) && (await intrus.locator("body").textContent()).includes("Atelier Boréal"), intrus.url());
  await intrus.goto(BASE + "/portail/abc");
  ok("lien absurde refusé", (await T(intrus)).includes("Lien non valable"));
  const choisir = async (label, phrase) => {
    await cab.goto(BASE + "/cabinet/dossiers/" + id + "/echanges");
    await cab.getByRole("button", { name: "Changer" }).click();
    await cab.getByRole("radio", { name: label }).click();
    await cab.getByText(phrase).waitFor();
  };
  await choisir("Légalgo passe par nous", "Légalgo passe par votre cabinet.");
  await entrer(intrus, lien);
  ok(
    "autorisation retirée par le cabinet : lien suspendu",
    (await T(intrus)).includes("Accès suspendu"),
    await T(intrus),
  );
  await vue(intrus, "client suspendu");
  await eq.goto(D + "/demandes");
  ok("équipe : contact direct impossible", (await T(eq)).includes("Le cabinet demande que Légalgo passe par lui"), await T(eq));
  await eq.goto(D + "/demande");
  t = await T(eq);
  ok(
    "équipe : tout passe par le cabinet",
    t.includes("tout passe par lui") && (await eq.getByRole("region", { name: nom }).count()) === 0,
    t.slice(0, 1500),
  );
  await vue(eq, "equipe sans contact");
  await choisir("Légalgo le contacte directement", "directement à " + nom);
  await entrer(intrus, lien);
  ok("autorisation rétablie : lien rouvert", (await intrus.locator("body").textContent()).includes("Atelier Boréal"), await T(intrus));
  await eq.goto(D + "/demandes");
  await eq.getByText("Il a perdu son lien ?").last().click();
  await eq.getByRole("button", { name: "Créer un nouveau lien" }).click();
  const neuf = eq.getByLabel("Lien à transmettre");
  await neuf.waitFor();
  const lien2 = await neuf.inputValue();
  await vue(eq, "equipe nouveau lien");
  await entrer(intrus, lien);
  ok("nouveau lien : ancien coupé", (await T(intrus)).includes("Lien non valable"));
  await entrer(intrus, lien2);
  ok("nouveau lien valable", (await intrus.locator("body").textContent()).includes("Atelier Boréal"));
  await eq.reload();
  await eq.getByText("Il a perdu son lien ?").last().click();
  await eq.getByRole("button", { name: "Désactiver le lien" }).click();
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
    "renseignée par le client",
    "renseignée par le cabinet",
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
  await courrier?.fermer();
  process.exit(1);
});
