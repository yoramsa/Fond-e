// Double authentification de l'équipe et de l'administration : sans le code du téléphone, un mot de passe n'ouvre rien, ni à l'écran ni dans la base.
const { chromium, devices } = require("playwright");
const { createHash, randomBytes } = require("node:crypto");
const { createClient } = require("@supabase/supabase-js");
const { BASE, url, key, pw, DIR, navigateur } = require("../outils.cjs");
const { codeDe, passerCode } = require("../second-code.cjs");

let rates = 0;
const ok = (nom, vrai, detail = "") => {
  if (!vrai) rates += 1;
  console.log(`${vrai ? "PASS" : "FAIL"} ${nom}${vrai || detail === "" ? "" : ` -> ${(typeof detail === "string" ? detail : JSON.stringify(detail) ?? "").replace(/\s+/g, " ").slice(0, 500)}`}`);
};
const refus = (r) => r.error?.code === "42501";
const NINA = "essai.code.nina@legalgo-test.local";
const ALICE = "test.cabinet.alpha@legalgo-test.local";

(async () => {
  const { sql, connecter } = await import("../base.mjs");
  // Même précaution que la suite « comptes » : le journal garde ses lignes, sans leur auteur, sur cette machine seulement.
  const effacer = () =>
    sql(`begin;
      create temp table partis on commit drop as select id from auth.users where email like 'essai.code.%';
      set local session_replication_role = replica;
      update public.dossier_events set actor_user_id = null where actor_user_id in (select id from partis);
      set local session_replication_role = origin;
      delete from public.invitations where email like 'essai.code.%';
      delete from auth.users where id in (select id from partis);
      commit;`);
  effacer();
  const b = await chromium.launch(navigateur);
  try {
    // Une personne entre dans l'équipe par une vraie invitation.
    const jeton = randomBytes(32).toString("hex");
    sql(`insert into public.invitations (type, email, empreinte, invite_par, expire_le)
      select 'equipe', '${NINA}', '${createHash("sha256").update(jeton).digest("hex")}', id, now() + interval '1 day' from auth.users where email = 'origine@legalgo-test.local'`);
    const nouveau = () => createClient(url, key, { auth: { persistSession: false } });
    const { error: inscription } = await nouveau().auth.signUp({ email: NINA, password: pw, options: { data: { invitation: jeton, full_name: "Nina Essai" } } });
    if (inscription) throw inscription;
    /** Le mot de passe seul, comme quelqu'un qui l'aurait volé et parlerait directement à la base. */
    const motDePasseSeul = async (email, password = pw) => {
      const client = nouveau();
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return { client, id: data.user.id };
    };
    const [admin, lea, delta] = await Promise.all([ALICE, "test.equipe.lea@legalgo-test.local", "test.cabinet.delta@legalgo-test.local"].map((e) => connecter({ url, cle: key }, e, pw)));
    const nombre = async ({ client }, table) => (await client.from(table).select("*").limit(5)).data?.length ?? 0;
    const requis = async ({ client }) => (await client.rpc("second_facteur_requis")).data;
    const TABLES = ["dossiers", "documents", "cabinets", "cabinet_members", "dossier_events", "suivi_dossiers", "informations", "invitations", "communications", "equipe_legalgo", "liens_client"];
    const vues = async (qui) => (await Promise.all(TABLES.map(async (t) => [t, await nombre(qui, t)]))).filter(([, n]) => n > 0);

    // 1. La base, sans passer par le site.
    const nina = await motDePasseSeul(NINA);
    ok("équipe, mot de passe seul : aucune ligne d'aucune table", (await vues(nina)).length === 0, await vues(nina));
    ok("la base dit quoi demander : installer", (await requis(nina)) === "installer", await requis(nina));
    const chemin = sql("select name from storage.objects where bucket_id = 'documents' limit 1");
    ok("équipe, mot de passe seul : aucun fichier", !!(await nina.client.storage.from("documents").download(chemin)).error);
    ok("témoin : avec son code, l'équipe lit ce fichier", !(await lea.client.storage.from("documents").download(chemin)).error);
    const alice = await motDePasseSeul(ALICE);
    const vuesAlice = await vues(alice);
    ok("administration, mot de passe seul : rien, pas même son propre cabinet", vuesAlice.length === 0, vuesAlice);
    ok("témoin : avec son code, elle voit le journal et son cabinet", (await nombre(admin, "dossier_events")) > 0 && (await nombre(admin, "cabinet_members")) > 0);
    ok("la base dit quoi demander : saisir, puis fait", (await requis(alice)) === "saisir" && (await requis(admin)) === "fait");
    const actions = await Promise.all([
      nina.client.rpc("creer_invitation", { p_type: "cabinet", p_email: "x@exemple.fr", p_cabinet_nom: "X" }),
      alice.client.rpc("activer_membre_equipe", { p_user_id: nina.id, p_actif: false }),
      alice.client.rpc("comptes_internes"),
      alice.client.rpc("debloquer_second_facteur", { p_user_id: lea.id }),
    ]);
    ok("mot de passe seul : aucune action d'équipe ou d'administration", actions.every((r) => !!r.error), actions.map((r) => r.error?.code));
    ok("un compte protégé n'accepte pas un second téléphone sans son code", !!(await alice.client.auth.mfa.enroll({ factorType: "totp", friendlyName: "Intrus" })).error);
    const { data: telephones } = await alice.client.auth.mfa.listFactors();
    ok("ni le retrait du sien", !!(await alice.client.auth.mfa.unenroll({ factorId: telephones.totp[0].id })).error);
    ok("ni un nouveau mot de passe", !!(await alice.client.auth.updateUser({ password: randomBytes(12).toString("hex") })).error);
    ok("cabinet : rien à fournir, ses dossiers sont là", (await requis(delta)) === "non" && (await nombre(delta, "dossiers")) > 0);
    ok("débloquer : refusé à l'équipe, au cabinet et au visiteur", refus(await lea.client.rpc("debloquer_second_facteur", { p_user_id: nina.id })) && refus(await delta.client.rpc("debloquer_second_facteur", { p_user_id: nina.id })) && !!(await nouveau().rpc("debloquer_second_facteur", { p_user_id: nina.id })).error);
    ok("débloquer : refusé sans téléphone, et hors de l'équipe", /Aucun téléphone/.test((await admin.client.rpc("debloquer_second_facteur", { p_user_id: nina.id })).error?.message) && /ni dans l'équipe/.test((await admin.client.rpc("debloquer_second_facteur", { p_user_id: delta.id })).error?.message));

    // 2. L'installation, sur téléphone.
    const erreurs = [];
    const ouvrir = async (options) => {
      const contexte = await b.newContext({ ...options, locale: "fr-FR" });
      contexte.setDefaultTimeout(20000);
      const page = await contexte.newPage();
      page.on("pageerror", (e) => erreurs.push(String(e)));
      page.on("console", (m) => m.type() === "error" && /Content Security|hydrat/i.test(m.text()) && erreurs.push(m.text().slice(0, 200)));
      return page;
    };
    const large = (p) => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    const mobile = await ouvrir(devices["iPhone 13"]);
    const seConnecter = async (p, suite = "", password = pw) => {
      await p.goto(`${BASE}/connexion${suite}`);
      await p.fill("#email", NINA);
      await p.fill("#password", password);
      await p.getByRole("button", { name: "Se connecter" }).click();
      await p.waitForURL("**/verification**");
    };
    const saisir = async (p, code) => {
      await p.locator("#code").fill(code);
      await p.getByRole("button", { name: "Continuer" }).click();
    };
    const faux = (cle) => String((Number(codeDe(cle)) + 500000) % 1e6).padStart(6, "0");
    await seConnecter(mobile, `?next=${encodeURIComponent("/equipe/cabinets")}`);
    await mobile.getByRole("heading", { name: "Protégez votre compte" }).waitFor();
    ok("installation : sans débordement", await large(mobile));
    await mobile.screenshot({ path: `${DIR}/code-01-avant.png`, fullPage: true });
    const fermees = [];
    for (const adresse of ["/equipe", "/equipe/cabinets", "/equipe/dossiers", "/console", "/cabinet", "/"]) {
      const r = await mobile.request.get(BASE + adresse);
      if (!r.url().includes("/verification")) fermees.push([adresse, r.url()]);
    }
    ok("avant le code : chaque page ramène à la vérification", fermees.length === 0, fermees);
    const lecture = await mobile.request.post(`${BASE}/api/lecture`, { headers: { origin: BASE }, data: { documentId: nina.id, mode: "locale" } });
    ok("avant le code : lecture d'un document refusée", lecture.status() === 401, lecture.status());
    await mobile.getByRole("button", { name: "J'ai une application" }).click();
    const dessin = mobile.getByAltText("Dessin à scanner");
    await dessin.waitFor();
    ok("le dessin à scanner s'affiche", await dessin.evaluate(async (i) => (await i.decode(), i.naturalWidth > 0)));
    const cleAffichee = async (p) => (await p.locator("p", { hasText: /^([A-Z2-7]{1,4} ?){6,}$/ }).innerText()).replace(/\s/g, "");
    const cle = await cleAffichee(mobile);
    ok("la clé, le lien et le dessin parlent du même compte", (await mobile.getByRole("link", { name: "Ouvrir l'application" }).getAttribute("href")).includes(cle));
    await mobile.screenshot({ path: `${DIR}/code-02-dessin.png`, fullPage: true });
    ok("dessin : sans débordement", await large(mobile));
    await saisir(mobile, faux(cle));
    await mobile.getByRole("alert").filter({ hasText: "pas le bon" }).waitFor();
    ok("installation : un code faux est refusé, le dessin reste", (await dessin.isVisible()) && (await requis(nina)) === "installer");
    // Une installation abandonnée puis reprise repart d'une nouvelle clé.
    await mobile.reload();
    await mobile.getByRole("button", { name: "J'ai une application" }).click();
    await dessin.waitFor();
    const cle2 = await cleAffichee(mobile);
    ok("installation reprise : une nouvelle clé, une seule en attente", cle2 !== cle && sql(`select count(*) from auth.mfa_factors where user_id = '${nina.id}'`) === "1");
    await mobile.goto(`${BASE}/verification?next=${encodeURIComponent("/equipe/cabinets")}`);
    await mobile.getByRole("button", { name: "J'ai une application" }).click();
    await dessin.waitFor();
    const bonne = await cleAffichee(mobile);
    await saisir(mobile, codeDe(bonne));
    await mobile.waitForURL("**/equipe/cabinets");
    ok("le bon code ouvre la page demandée au départ", await mobile.getByRole("heading", { level: 1 }).first().isVisible());
    ok("la session d'à côté, mot de passe seul, reste fermée", (await vues(nina)).length === 0 && (await requis(nina)) === "saisir");

    // 3. Les connexions suivantes.
    const page = await ouvrir({ viewport: { width: 1280, height: 900 } });
    await seConnecter(page);
    await page.getByRole("heading", { name: "Votre code" }).waitFor();
    await page.screenshot({ path: `${DIR}/code-03-saisir.png`, fullPage: true });
    ok("saisie : aucune clé ni dessin réaffichés", !(await page.locator("main").innerText()).includes(bonne.slice(0, 4)) && (await page.locator("main img").count()) === 0);
    await saisir(page, faux(bonne));
    await page.getByRole("alert").filter({ hasText: "pas le bon" }).waitFor();
    ok("connexion : un code faux est refusé", page.url().includes("/verification"));
    // L'erreur précédente est encore affichée : c'est la réponse à cet envoi-ci qui compte.
    const reponse = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/verification"));
    await saisir(page, codeDe(bonne, Date.now() - 10 * 60000));
    await (await reponse).finished();
    await page.getByRole("alert").filter({ hasText: "pas le bon" }).waitFor();
    ok("connexion : un ancien code est refusé", page.url().includes("/verification"));
    const bon = codeDe(bonne);
    await saisir(page, `${bon.slice(0, 3)} ${bon.slice(3)}`);
    await page.waitForURL("**/equipe");
    ok("connexion : le bon code ouvre l'espace, même collé avec une espace", true);
    await page.goto(`${BASE}/verification?next=${encodeURIComponent("https://exemple.fr")}`);
    await page.waitForURL("**/equipe");
    ok("une fois vérifié, la page ne sert plus, et ne mène jamais hors du site", true);

    // Deux connexions du même compte : celle qui n'a pas donné son code est fermée, et l'écran ramène à la connexion.
    const retard = await ouvrir({ viewport: { width: 1280, height: 900 } });
    await seConnecter(retard);
    await retard.getByRole("heading", { name: "Votre code" }).waitFor();
    sql(`delete from auth.sessions where user_id = '${nina.id}' and aal = 'aal1'`);
    await saisir(retard, codeDe(bonne));
    await retard.waitForURL("**/connexion");
    ok("session fermée pendant la saisie : retour à la connexion", await retard.locator("#password").isVisible());
    ok("et la session vérifiée n'est pas touchée", (await page.request.get(`${BASE}/equipe`)).url().endsWith("/equipe"));

    // 4. Mot de passe oublié : le lien reçu par e-mail ne suffit pas.
    const secret = randomBytes(28).toString("hex");
    sql(`insert into auth.one_time_tokens (id, user_id, token_type, token_hash, relates_to, created_at, updated_at)
      select gen_random_uuid(), id, 'recovery_token', '${secret}', email, now(), now() from auth.users where email = '${NINA}';
      update auth.users set recovery_token = '${secret}', recovery_sent_at = now() where email = '${NINA}'`);
    const neuf = randomBytes(12).toString("base64url");
    const perdu = await ouvrir(devices["iPhone 13"]);
    await perdu.goto(`${BASE}/mot-de-passe#${secret}`);
    const ouvre = async (password) => !(await nouveau().auth.signInWithPassword({ email: NINA, password })).error;
    await perdu.fill("#password", neuf);
    await perdu.fill("#confirmation", neuf);
    await perdu.getByRole("button", { name: "Enregistrer" }).click();
    await perdu.locator("#code").waitFor();
    ok("mot de passe oublié : le code est demandé, rien n'est changé", !(await ouvre(neuf)) && (await ouvre(pw)));
    await perdu.locator("#code").fill(faux(bonne));
    await perdu.getByRole("button", { name: "Enregistrer" }).click();
    await perdu.getByRole("alert").filter({ hasText: "pas le bon" }).waitFor();
    ok("mot de passe oublié : un code faux est refusé", !(await ouvre(neuf)));
    await perdu.screenshot({ path: `${DIR}/code-04-oubli.png`, fullPage: true });
    ok("mot de passe oublié : sans débordement", await large(perdu));
    await perdu.locator("#code").fill(codeDe(bonne));
    await perdu.getByRole("button", { name: "Enregistrer" }).click();
    await perdu.getByText("C'est enregistré").waitFor();
    ok("mot de passe oublié : le bon code l'enregistre", (await ouvre(neuf)) && !(await ouvre(pw)));

    // 5. Téléphone perdu : l'administration débloque.
    const session = await motDePasseSeul(NINA, neuf);
    const { data: siens } = await session.client.auth.mfa.listFactors();
    await session.client.auth.mfa.challengeAndVerify({ factorId: siens.totp[0].id, code: codeDe(bonne) });
    ok("témoin : session complète avant le déblocage", (await nombre(session, "dossiers")) > 0);
    const console_ = await ouvrir({ viewport: { width: 1280, height: 900 } });
    await console_.goto(`${BASE}/connexion`);
    await console_.fill("#email", ALICE);
    await console_.fill("#password", pw);
    await console_.getByRole("button", { name: "Se connecter" }).click();
    await passerCode(console_, pw, ALICE);
    await console_.goto(`${BASE}/console/equipe`);
    const ligne = console_.locator("li", { hasText: "Nina Essai" });
    ok("l'administration voit qui est protégé, et depuis quand", /Téléphone installé le \d/.test(await ligne.innerText()), await ligne.innerText());
    ok("les administrateurs sont listés aussi", (await console_.locator("li", { hasText: "Alice Alpha (vous)" }).count()) === 1);
    await ligne.getByRole("button", { name: /Téléphone perdu/ }).click();
    ok("rien n'est retiré avant la confirmation", (await requis(session)) === "fait");
    await console_.screenshot({ path: `${DIR}/code-05-console.png`, fullPage: true });
    await console_.setViewportSize({ width: 390, height: 844 });
    ok("membres sur téléphone : sans débordement", await large(console_));
    await console_.screenshot({ path: `${DIR}/code-06-console-mobile.png`, fullPage: true });
    await ligne.getByRole("button", { name: "Retirer ce téléphone" }).click();
    await ligne.getByText("Téléphone pas encore installé").waitFor();
    ok("déblocage : la session déjà ouverte ne lit plus rien, aussitôt", (await vues(session)).length === 0);
    ok("déblocage : l'écran ouvert est fermé aussi", /\/connexion/.test((await mobile.request.get(`${BASE}/equipe`)).url()));
    const trace = sql("select message_human from public.dossier_events where event_type = 'second_facteur_retire' order by created_at desc limit 1");
    ok("déblocage : noté au journal, avec le nom", trace === "Téléphone retiré du compte de Nina Essai.", trace);
    await seConnecter(mobile, "", neuf);
    await mobile.getByRole("heading", { name: "Protégez votre compte" }).waitFor();
    ok("à la connexion suivante, elle installe un autre téléphone", true);
    ok("aucune erreur dans les pages", erreurs.length === 0, erreurs);
  } catch (erreur) {
    rates += 1;
    console.log("FATAL", String(erreur?.message ?? erreur).split("\n")[0], String(erreur?.stack).match(/second-code\.cjs:\d+/)?.[0]);
  } finally {
    await b.close();
    effacer();
  }
  console.log(rates ? `${rates} ÉCHEC(S)` : "TOUT PASSE");
  process.exit(rates ? 1 : 0);
})();
