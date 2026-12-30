// Le code reçu par e-mail avant d'ouvrir le portail : ce que la base refuse, puis ce que le client voit.
const { chromium, devices } = require("playwright");
const { createHash, createHmac, randomBytes, randomUUID } = require("node:crypto");
const { createClient } = require("@supabase/supabase-js");
const { BASE, url, key, CLE, pw, DIR, navigateur } = require("../outils.cjs");

let rates = 0;
const ok = (nom, vrai, detail = "") => {
  if (!vrai) rates += 1;
  console.log(`${vrai ? "PASS" : "FAIL"} ${nom}${vrai || detail === "" ? "" : ` -> ${String(detail).replace(/\s+/g, " ").slice(0, 400)}`}`);
};

(async () => {
  const { sql, connecter } = await import("../base.mjs");
  const { ouvrirCourrier } = await import("../courrier.mjs");
  const courrier = await ouvrirCourrier({ url, cle: key, site: BASE });
  const b = await chromium.launch(navigateur);
  try {
    const anon = createClient(url, key, { auth: { persistSession: false } });
    const portail = async (operation, contenu) => {
      const p_ordre = JSON.stringify({ ...contenu, operation, utilisateur: null, emis_le: Math.floor(Date.now() / 1000) });
      const { data, error } = await anon.rpc(operation, { p_ordre, p_signature: createHmac("sha256", CLE).update(p_ordre).digest("hex") });
      return error ? { erreur: error } : data;
    };
    const admin = await connecter({ url, cle: key }, "test.cabinet.alpha@legalgo-test.local", pw);
    const equipe = await connecter({ url, cle: key }, "test.equipe.lea@legalgo-test.local", pw);
    const cabinet = await connecter({ url, cle: key }, "test.cabinet.epsilon@legalgo-test.local", pw);
    const { cabinet_id } = (await cabinet.client.from("cabinet_members").select("cabinet_id").eq("user_id", cabinet.id).single()).data;
    const mode = async (p_mode) => {
      const { error } = await admin.client.rpc("regler_courrier", { p_mode });
      if (error) throw error;
    };
    const creer = async (email) => {
      const id = randomUUID();
      const { error } = await cabinet.client.from("dossiers").insert({
        id, cabinet_id, formality_type: "creation_sasu", client_full_name: "Inès Garnier", company_name: "Atelier Garnier", client_email: email, created_by: cabinet.id, contact_autorise: true,
      });
      if (error) throw error;
      return id;
    };
    const demander = async (id) => {
      const { error } = await equipe.client.rpc("creer_demande", { p_id: randomUUID(), p_dossier_id: id, p_destinataire: "client", p_message: "", p_elements: [{ genre: "question", libelle: "Une question ?", provisoire: false }] });
      if (error) throw error;
      await courrier.calme();
    };
    const appareil = () => randomBytes(32).toString("hex");
    const recus = (email) => courrier.messages.filter(({ destinataire, sujet }) => destinataire === email && sujet.includes("Votre code"));
    const lire = (message) => message.texte.match(/^\d{3} \d{3}$/m)[0].replace(" ", "");
    const jetonRecu = (email) => courrier.messages.filter(({ destinataire }) => destinataire === email).map(({ texte }) => texte.match(/portail#([0-9a-f]{64})/)?.[1]).filter(Boolean).at(-1);
    const faux = (code) => String((Number(code) + 1) % 1e6).padStart(6, "0");

    // 1. En mode manuel, rien ne change : aucun e-mail ne peut partir, le lien suffit.
    const manuel = await creer("manuel@exemple.fr");
    const { data: ancien } = await equipe.client.rpc("creer_lien_client", { p_dossier_id: manuel });
    ok("mode manuel : le lien suffit, comme avant", (await portail("portail_ouvrir", { jeton: ancien })).etat === "ouvert");
    await mode("actif");
    ok("en service : le même lien demande un code", (await portail("portail_ouvrir", { jeton: ancien })).etat === "code");

    // 2. Sans code, rien ne s'ouvre.
    const A = "ines@exemple.fr";
    const id = await creer(A);
    await demander(id);
    const jeton = jetonRecu(A);
    const moi = { jeton, appareil: appareil() };
    const ferme = await portail("portail_ouvrir", moi);
    ok("avant le code : ni nom, ni société, ni cabinet, ni adresse entière", ferme.etat === "code" && ferme.adresse === "i***@e***.fr" && !/Garnier|Inès|Lumière|ines@/.test(JSON.stringify(ferme)), JSON.stringify(ferme));
    const element = sql(`select id from public.demande_elements where dossier_id = '${id}'`);
    for (const [operation, contenu] of [
      ["portail_repondre", { reponses: { [`question:${element}`]: "intrus" } }],
      ["portail_autoriser_depot", { chemin: `${cabinet_id}/${id}/${randomUUID()}-x.pdf`, element_id: element }],
      ["portail_deposer", { chemin: `${cabinet_id}/${id}/${randomUUID()}-x.pdf`, element_id: element, nom: "x.pdf" }],
      ["portail_document", { document_id: randomUUID() }],
    ]) ok(`avant le code : ${operation} refusé par la base`, (await portail(operation, { ...moi, ...contenu })).erreur?.code === "42501");
    await portail("portail_visite", moi);
    ok("avant le code : ouverture non notée", sql(`select count(*) from public.liens_client where dossier_id = '${id}' and premier_acces is not null`) === "0");
    ok("sans demande : aucun code accepté", (await portail("portail_verifier_code", { ...moi, code: "000000" })).resultat === "expire");
    ok("ouvrir la page n'envoie aucun code", recus(A).length === 0);

    // 3. Un code, à la bonne adresse, une seule fois, même demandé deux fois en même temps.
    const doubles = await Promise.all([portail("portail_demander_code", moi), portail("portail_demander_code", moi)]);
    await courrier.calme();
    ok("deux demandes simultanées : un seul e-mail", recus(A).length === 1 && doubles.map(({ resultat }) => resultat).sort().join() === "attendre,demande", JSON.stringify(doubles));
    const un = recus(A)[0];
    ok("e-mail : ni lien, ni code dans l'objet, ni société", !/https?:/.test(un.texte + un.html) && !un.sujet.includes(lire(un)) && !/\d/.test(un.sujet) && !un.texte.includes("Garnier"), un.texte);
    ok("le code n'est conservé nulle part", sql(`select count(*) from interne.codes_portail c where c::text like '%${lire(un)}%'`) === "0");
    ok("nouvel envoi : une minute d'attente", (await portail("portail_demander_code", moi)).attente > 50);

    // 4. Le lien transféré : un autre navigateur ne peut rien en faire, même avec le code.
    const autre = { jeton, appareil: appareil() };
    ok("autre navigateur : le bon code est refusé", (await portail("portail_verifier_code", { ...autre, code: lire(un) })).resultat === "expire");
    ok("autre navigateur : toujours fermé", (await portail("portail_ouvrir", autre)).etat === "code");
    ok("sans secret de navigateur : refusé", (await portail("portail_verifier_code", { jeton, code: lire(un) })).resultat === "expire" && !!(await portail("portail_demander_code", { jeton })).erreur);

    // 5. Pas vu à temps : un nouveau code remplace l'ancien.
    courrier.placer("2027-02-10 10:00");
    sql(`update public.liens_client set expire_le = now() + interval '90 days'`);
    await portail("portail_demander_code", moi);
    await courrier.calme();
    const deux = recus(A)[1];
    courrier.placer("2027-02-10 10:16");
    ok("après 15 minutes : code expiré", (await portail("portail_verifier_code", { ...moi, code: lire(deux) })).resultat === "expire" && (await portail("portail_ouvrir", moi)).attendu === false);
    const nouveau = await portail("portail_demander_code", moi);
    await courrier.calme();
    const trois = recus(A)[2];
    ok("nouveau code après expiration", nouveau.resultat === "demande" && !!trois && lire(trois) !== lire(deux));
    courrier.placer("2027-02-10 10:18");
    await portail("portail_demander_code", moi);
    await courrier.calme();
    const quatre = recus(A)[3];
    ok("code régénéré avant la fin : le précédent ne marche plus", (await portail("portail_verifier_code", { ...moi, code: lire(trois) })).resultat === "faux");
    const bon = await portail("portail_verifier_code", { ...moi, code: lire(quatre) });
    ok("le dernier code ouvre", bon.resultat === "ouvert" && (await portail("portail_ouvrir", moi)).etat === "ouvert", JSON.stringify(bon));
    ok("l'autre navigateur reste fermé", (await portail("portail_ouvrir", autre)).etat === "code");
    ok("un code déjà utilisé ne sert plus", (await portail("portail_verifier_code", { ...autre, code: lire(quatre) })).resultat === "expire");
    ok("journal : confirmation notée, sans code ni adresse", sql(`select count(*) || ':' || count(*) filter (where message_human ~ '[0-9]{6}|@' or detail is not null) from public.dossier_events where dossier_id = '${id}' and event_type = 'code_client_accepte'`) === "1:0");

    // 6. Deviner : cinq essais par code, cinq codes par heure, dix par jour.
    const B = "devine@exemple.fr";
    const idB = await creer(B);
    await demander(idB);
    const intrus = { jeton: jetonRecu(B), appareil: appareil() };
    courrier.placer("2027-02-11 10:00");
    await portail("portail_demander_code", intrus);
    await courrier.calme();
    const vise = lire(recus(B)[0]);
    const reponses = [];
    for (let i = 0; i < 5; i += 1) reponses.push(await portail("portail_verifier_code", { ...intrus, code: faux(vise) }));
    ok("cinq codes faux : décompte, puis code annulé", reponses.map(({ resultat, reste }) => `${resultat}${reste ?? ""}`).join() === "faux4,faux3,faux2,faux1,expire", JSON.stringify(reponses));
    ok("après cinq essais : même le bon code est refusé", (await portail("portail_verifier_code", { ...intrus, code: vise })).resultat === "expire");
    ok("journal : blocage signalé", sql(`select count(*) from public.dossier_events where dossier_id = '${idB}' and event_type = 'code_client_bloque'`) === "1");
    for (let i = 1; i < 5; i += 1) {
      courrier.placer(`2027-02-11 10:0${i * 2}`);
      await portail("portail_demander_code", { ...intrus, appareil: appareil() });
    }
    courrier.placer("2027-02-11 10:12");
    const sixieme = await portail("portail_demander_code", { ...intrus, appareil: appareil() });
    ok("sixième code dans l'heure : refusé, même d'un autre navigateur", sixieme.resultat === "attendre" && sixieme.attente > 2500, JSON.stringify(sixieme));
    for (let i = 0; i < 5; i += 1) {
      courrier.placer(`2027-02-11 12:0${i * 2}`);
      await portail("portail_demander_code", intrus);
    }
    courrier.placer("2027-02-11 15:00");
    const onzieme = await portail("portail_demander_code", intrus);
    ok("onzième code dans la journée : refusé", onzieme.resultat === "attendre" && onzieme.attente > 60_000, JSON.stringify(onzieme));
    await courrier.calme();

    // 7. Ce qui arrête les envois arrête aussi les codes, sans ouvrir le dossier.
    const C = "arret@exemple.fr";
    const idC = await creer(C);
    await demander(idC);
    const tiers = { jeton: jetonRecu(C), appareil: appareil() };
    await mode("suspendu");
    ok("suspendu : aucun code, et le lien reste fermé", (await portail("portail_demander_code", tiers)).resultat === "indisponible" && (await portail("portail_ouvrir", tiers)).etat === "code");
    ok("suspendu : un navigateur déjà reconnu continue", (await portail("portail_ouvrir", moi)).etat === "ouvert");
    await mode("actif");
    sql("update public.reglages_courrier set essai = true, adresses_essai = '{autre@exemple.fr}'");
    ok("mode essai : aucun code hors de la liste", (await portail("portail_demander_code", tiers)).resultat === "indisponible");
    sql(`update public.reglages_courrier set adresses_essai = '{${C}}', plafond_jour = 0`);
    ok("plafond du jour atteint : aucun code", (await portail("portail_demander_code", tiers)).resultat === "indisponible");
    sql("update public.reglages_courrier set plafond_jour = 50");
    courrier.reglages.autorisees = ["autre@exemple.fr"];
    await portail("portail_demander_code", tiers);
    await courrier.calme();
    ok("seconde barrière : rien ne part, la page le sait, l'équipe aussi", recus(C).length === 0 && (await portail("portail_ouvrir", tiers)).echec === true && sql(`select genre from public.alertes_courrier where dossier_id = '${idC}'`) === "hors_essai");
    courrier.reglages.autorisees = null;
    await portail("portail_demander_code", tiers);
    await courrier.calme();
    ok("après un échec : nouvel essai aussitôt, marqué [ESSAI]", recus(C).length === 1 && recus(C)[0].sujet.startsWith("[ESSAI] "));
    sql("update public.reglages_courrier set essai = false, plafond_jour = 10000");
    await equipe.client.rpc("revoquer_lien_client", { p_dossier_id: idC });
    ok("lien coupé : le bon code ne l'ouvre pas", (await portail("portail_verifier_code", { ...tiers, code: lire(recus(C)[0]) })).resultat === "ferme");
    for (const f of ["portail_demander_code", "portail_verifier_code", "courrier_prendre_code", "courrier_conclure_code"]) {
      const p_ordre = JSON.stringify({ ...moi, operation: f, utilisateur: null, emis_le: Math.floor(Date.now() / 1000) });
      ok(`${f} : refusé sans signature du serveur`, !!(await anon.rpc(f, { p_ordre, p_signature: "0".repeat(64) })).error);
    }

    // 8. À l'écran, sur un téléphone : demander, se tromper, renvoyer, ouvrir, revenir.
    courrier.placer(null);
    const D = "ecran@exemple.fr";
    const idD = await creer(D);
    await demander(idD);
    const erreurs = [];
    const page = async (options) => {
      const p = await (await b.newContext(options)).newPage();
      p.setDefaultTimeout(15000);
      p.on("pageerror", (e) => erreurs.push(e.message));
      p.on("console", (m) => m.type() === "error" && /Content Security|hydrat/i.test(m.text()) && erreurs.push(m.text().slice(0, 200)));
      return p;
    };
    const vue = async (p, nom) => {
      ok(`${nom} : sans débordement`, await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      await p.screenshot({ path: `${DIR}/code-${nom.replace(/[^\p{L}\d]+/gu, "-")}.png` });
    };
    const tel = await page(devices["iPhone 13"]);
    const lien = `${BASE}/portail#${jetonRecu(D)}`;
    await tel.goto(lien);
    const recevoir = tel.getByRole("button", { name: "Recevoir mon code" });
    await recevoir.waitFor();
    ok("page : rien du dossier avant le code", !/Garnier|Inès|Lumière|ecran@/.test(await tel.content()));
    await vue(tel, "1 demande");
    await recevoir.dblclick();
    const champ = tel.getByLabel("Code à 6 chiffres");
    await champ.waitFor();
    await courrier.calme();
    ok("double appui : un seul code", recus(D).length === 1, recus(D).length);
    await vue(tel, "2 saisie");
    await champ.pressSequentially("12a34 56789");
    ok("saisie : six chiffres au plus, rien d'autre", (await champ.inputValue()) === "123456", await champ.inputValue());
    await champ.fill("12");
    await tel.getByRole("button", { name: "Ouvrir ma formalité" }).click();
    await tel.getByText("Le code comporte 6 chiffres").waitFor();
    await champ.fill(faux(lire(recus(D)[0])));
    await tel.getByRole("button", { name: "Ouvrir ma formalité" }).click();
    await tel.getByText("Il vous reste 4 essais").waitFor();
    await vue(tel, "3 code faux");
    ok("renvoi impossible avant une minute", await tel.getByRole("button", { name: /Renvoyer un code dans/ }).isDisabled());
    sql(`update interne.codes_portail set demande_le = demande_le - interval '2 minutes' where lien_id in (select id from public.liens_client where dossier_id = '${idD}')`);
    await tel.reload();
    ok("page rechargée : la saisie est toujours là", await champ.isVisible());
    await tel.getByRole("button", { name: "Renvoyer un code", exact: true }).click();
    await tel.getByText("Nous vous envoyons un nouveau code").waitFor();
    await courrier.calme();
    await vue(tel, "4 renvoi");
    const dernier = lire(recus(D)[1]);
    await champ.fill(` ${dernier.slice(0, 3)} ${dernier.slice(3)} `);
    ok("code collé avec un espace : complet", (await champ.inputValue()) === dernier);
    await tel.getByRole("button", { name: "Ouvrir ma formalité" }).click();
    await tel.getByText("Inès").first().waitFor();
    await vue(tel, "5 ouvert");
    await tel.goto("about:blank");
    await tel.goto(lien);
    await tel.getByText("Inès").first().waitFor();
    ok("retour par le lien : plus aucun code demandé", recus(D).length === 2 && !(await champ.isVisible()));
    ok("secrets illisibles par la page", (await tel.evaluate(() => document.cookie)) === "");
    sql(`update interne.codes_portail set demande_le = demande_le - interval '2 minutes'`);
    const ami = await page({ viewport: { width: 1280, height: 800 } });
    await ami.goto(lien);
    await ami.getByRole("button", { name: "Recevoir mon code" }).waitFor();
    ok("lien transféré : l'autre ordinateur s'arrête au code", !/Garnier|Inès|Lumière/.test(await ami.content()));
    await vue(ami, "6 ordinateur");
    courrier.comportements.set(D, "invalide");
    await ami.getByRole("button", { name: "Recevoir mon code" }).click();
    await ami.getByText("n'a pas pu être envoyé").waitFor();
    ok("envoi raté : la page le dit et propose de réessayer", await ami.getByRole("button", { name: "Recevoir un nouveau code" }).isEnabled());
    await vue(ami, "7 envoi raté");
    const mail = await page({ viewport: { width: 390, height: 640 } });
    await mail.setContent(recus(D)[1].html);
    await vue(mail, "8 e-mail");
    ok("aucune erreur dans les navigateurs", erreurs.length === 0, erreurs.join(" | "));
    ok("empreintes seulement en base", sql(`select count(*) from interne.appareils_portail where appareil = '${moi.appareil}'`) === "0" && sql(`select count(*) from interne.appareils_portail where appareil = '${createHash("sha256").update(moi.appareil).digest("hex")}'`) === "1");
  } finally {
    await b.close();
    await courrier.fermer();
  }
  process.exit(rates > 0 ? 1 : 0);
})().catch((erreur) => {
  console.log(`FATAL ${erreur.stack ?? JSON.stringify(erreur)}`);
  process.exit(1);
});
