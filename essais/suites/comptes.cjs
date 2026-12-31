// Plusieurs personnes par cabinet, et le mot de passe oublié : l'invitation, les rôles, l'accès retiré, l'e-mail, les écrans.
const { chromium, devices } = require("playwright");
const { passerCode } = require("../second-code.cjs");
const { createHmac, randomBytes, randomUUID } = require("node:crypto");
const { createClient } = require("@supabase/supabase-js");
const { BASE, url, key, CLE, pw, DIR, navigateur } = require("../outils.cjs");

let rates = 0;
const ok = (nom, vrai, detail = "") => {
  if (!vrai) rates += 1;
  console.log(`${vrai ? "PASS" : "FAIL"} ${nom}${vrai || detail === "" ? "" : ` -> ${(typeof detail === "string" ? detail : JSON.stringify(detail)).replace(/\s+/g, " ").slice(0, 500)}`}`);
};
const refus = (r) => r.error?.code === "42501";
const EMAIL = (nom) => `essai.comptes.${nom}@legalgo-test.local`;

(async () => {
  const { sql, connecter } = await import("../base.mjs");
  const { ouvrirCourrier } = await import("../courrier.mjs");
  // Le journal ne laisse pas partir un compte qui y figure. Sur cette machine seulement, ses lignes perdent leur auteur.
  const effacer = () =>
    sql(`begin;
      create temp table partis on commit drop as select id from auth.users where email like 'essai.comptes.%';
      set local session_replication_role = replica;
      update public.dossier_events set actor_user_id = null where actor_user_id in (select id from partis);
      set local session_replication_role = origin;
      update public.dossiers set collaborateur = null where collaborateur in (select id from partis);
      delete from public.invitations where email like 'essai.comptes.%';
      delete from auth.users where id in (select id from partis);
      commit;`);
  effacer();
  const courrier = await ouvrirCourrier({ url, cle: key, site: BASE });
  const b = await chromium.launch(navigateur);
  try {
    const nouveau = () => createClient(url, key, { auth: { persistSession: false } });
    const anon = nouveau();
    const [claire, gamma, lea, alpha] = await Promise.all(["cabinet.epsilon", "cabinet.gamma", "equipe.lea", "cabinet.alpha"].map((n) => connecter({ url, cle: key }, `test.${n}@legalgo-test.local`, pw)));
    const { cabinet_id } = (await claire.client.from("cabinet_members").select("cabinet_id").eq("user_id", claire.id).single()).data;
    const inviter = (qui, nom, role = "agent") => qui.client.rpc("inviter_collaborateur", { p_email: EMAIL(nom), p_role: role });
    const inscrire = async (nom, jeton) => {
      const client = nouveau();
      const { data, error } = await client.auth.signUp({ email: EMAIL(nom), password: pw, options: { data: { invitation: jeton, full_name: `Essai ${nom}` } } });
      return { client, id: data.user?.id, error };
    };
    const modifier = (qui, id, p_role, p_actif) => qui.client.rpc("modifier_collaborateur", { p_user_id: id, p_role, p_actif });
    const voit = async ({ client }) => (await client.from("dossiers").select("id").eq("cabinet_id", cabinet_id)).data?.length ?? 0;

    // 1. Le parcours dans le navigateur : la responsable invite, la personne ouvre son accès.
    const contexte = async (options) => {
      const c = await b.newContext(options);
      c.setDefaultTimeout(20000);
      return c.newPage();
    };
    const erreurs = [];
    const page = await contexte({ viewport: { width: 1280, height: 900 } });
    page.on("pageerror", (e) => erreurs.push(String(e)));
    const entrer = async (p, email, password, suite = "**/cabinet") => {
      await p.goto(`${BASE}/connexion`);
      await p.fill("#email", email);
      await p.fill("#password", password);
      await p.getByRole("button", { name: "Se connecter" }).click();
      if (suite) await passerCode(p, password, email);
      if (suite) await p.waitForURL(suite);
    };
    const large = (p) => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    await entrer(page, "test.cabinet.epsilon@legalgo-test.local", pw);
    await page.locator('summary[aria-label^="Compte de"]:visible').click();
    await page.getByRole("link", { name: "Collaborateurs" }).click();
    await page.getByRole("heading", { name: "Collaborateurs" }).waitFor();
    ok("la responsable est seule, et ne peut pas se retirer elle-même", (await page.getByText("(vous)").count()) === 1 && (await page.getByRole("button", { name: /Retirer l'accès/ }).count()) === 0);
    await page.getByLabel("Son e-mail professionnel").fill(EMAIL("un"));
    await page.screenshot({ path: `${DIR}/comptes-01-inviter.png`, fullPage: true });
    await page.getByRole("button", { name: "Créer l'invitation" }).click();
    const lien = page.getByLabel("Lien à transmettre");
    await lien.waitFor();
    const adresse = await lien.inputValue();
    const mobile = await contexte(devices["iPhone 13"]);
    mobile.on("pageerror", (e) => erreurs.push(String(e)));
    await mobile.goto(adresse);
    ok("l'invitation nomme le cabinet", (await mobile.locator("main").innerText()).includes("Cabinet Lumière"));
    await mobile.fill("#nom", "Essai un");
    await mobile.fill("#password", "trop-court");
    await mobile.getByRole("button", { name: "Créer mon accès" }).click();
    ok("moins de 12 caractères : refusé", mobile.url() === adresse);
    await mobile.fill("#password", pw);
    await mobile.getByRole("button", { name: "Créer mon accès" }).click();
    await mobile.waitForURL("**/cabinet");
    ok("le collaborateur arrive dans l'espace du cabinet", (await mobile.locator("body").innerText()).includes("Cabinet Lumière"));
    await mobile.goto(`${BASE}/cabinet/collaborateurs`);
    ok("un collaborateur voit la liste, sans pouvoir inviter ni retirer", (await mobile.getByText("Claire Lumière").count()) > 0 && (await mobile.getByRole("button", { name: /l'accès|Créer l'invitation|Nommer/ }).count()) === 0);
    await mobile.screenshot({ path: `${DIR}/comptes-02-collaborateur.png`, fullPage: true });
    ok("aucun débordement", (await large(mobile)) && (await large(page)));
    ok("l'invitation ne sert qu'une fois", !!(await inscrire("autre", adresse.split("/").pop())).error);
    const un = await connecter({ url, cle: key }, EMAIL("un"), pw);

    // 2. Ce qu'un collaborateur peut, et ne peut pas.
    ok("il voit les formalités de son cabinet", (await voit(un)) > 0);
    ok("il ne voit aucun autre cabinet", (await un.client.from("dossiers").select("cabinet_id")).data.every((d) => d.cabinet_id === cabinet_id));
    ok("il n'invite personne", refus(await inviter(un, "intrus")));
    ok("il ne change aucun accès", refus(await modifier(un, claire.id, "agent", false)));
    ok("il ne se nomme pas responsable", refus(await modifier(un, un.id, "admin", true)) && ((await un.client.from("cabinet_members").update({ role: "admin" }).eq("user_id", un.id).select()).data ?? []).length === 0);
    ok("il ne lit pas les invitations", ((await un.client.from("invitations").select("id")).data ?? []).length === 0);

    // 3. Entre cabinets.
    ok("un autre cabinet ne touche pas à ses collaborateurs", refus(await modifier(gamma, un.id, "agent", false)));
    const { data: jetonDeux } = await inviter(claire, "deux", "admin");
    const enAttente = (await claire.client.from("invitations").select("id,type,email")).data;
    ok("la responsable voit ses invitations, et elles seules", enAttente.length > 0 && enAttente.every((i) => i.type === "collaborateur" && i.email.startsWith("essai.comptes.")), enAttente);
    ok("un autre cabinet ne voit ni n'annule cette invitation", ((await gamma.client.from("invitations").select("id")).data ?? []).length === 0 && refus(await gamma.client.rpc("revoquer_invitation", { p_id: enAttente[0].id })));
    ok("un autre cabinet ne remplace pas une invitation en attente", (await inviter(gamma, "deux")).error?.code === "23505");
    ok("une adresse qui a déjà un compte est refusée", (await claire.client.rpc("inviter_collaborateur", { p_email: "test.cabinet.gamma@legalgo-test.local", p_role: "agent" })).error?.code === "23505");
    ok("l'équipe Légalgo n'invite pas à la place du cabinet", refus(await inviter(lea, "trois")));
    ok("un visiteur n'invite pas", !!(await anon.rpc("inviter_collaborateur", { p_email: EMAIL("x"), p_role: "admin" })).error);
    ok("un rôle inconnu est refusé", !!(await inviter(claire, "quatre", "patron")).error);

    // 4. Deux responsables.
    const deux = await inscrire("deux", jetonDeux);
    ok("un second responsable entre", !deux.error, deux.error?.message);
    ok("personne ne retire son propre accès", (await modifier(deux, deux.id, "admin", false)).error?.code === "P0001");
    await Promise.all([modifier(claire, deux.id, "agent", true), modifier(deux, claire.id, "agent", true)]);
    ok("deux responsables qui se retirent ensemble : il en reste un", sql(`select count(*) from public.cabinet_members where cabinet_id = '${cabinet_id}' and role = 'admin' and actif`) === "1");
    sql(`update public.cabinet_members set role = 'admin' where user_id in ('${claire.id}', '${deux.id}')`);

    // 5. Retirer un accès : tout de suite, partout.
    const dossier = randomUUID();
    await claire.client.from("dossiers").insert({ id: dossier, cabinet_id, formality_type: "creation_sasu", client_full_name: "Essai Comptes", client_email: "client@exemple.fr", created_by: claire.id, contact_autorise: false });
    ok("un collaborateur peut recevoir les messages d'une formalité", !(await claire.client.rpc("designer_collaborateur", { p_dossier_id: dossier, p_user_id: un.id })).error);
    const chez = () => sql(`select (interne.collaborateur(d)).user_id from public.dossiers d where id = '${dossier}'`);
    ok("les messages vont à lui", chez() === un.id);
    await page.reload();
    await page.getByRole("button", { name: "Retirer l'accès de Essai un" }).click();
    await page.getByText("Accès retiré").waitFor();
    await page.screenshot({ path: `${DIR}/comptes-03-retire.png`, fullPage: true });
    ok("accès retiré : plus aucune formalité, même avec une session ouverte", (await voit(un)) === 0);
    await mobile.goto(`${BASE}/cabinet`);
    ok("accès retiré : l'espace du cabinet est fermé", !new URL(mobile.url()).pathname.startsWith("/cabinet"), mobile.url());
    await entrer(mobile, EMAIL("un"), pw, null);
    await mobile.getByRole("heading", { name: "Aucun espace ouvert" }).waitFor();
    await mobile.screenshot({ path: `${DIR}/comptes-05-sans-acces.png` });
    ok("accès retiré : une nouvelle connexion n'ouvre rien, et le dit", !/Cabinet Lumière/.test(await mobile.locator("body").innerText()));
    ok("accès retiré : aucun document, même par son adresse", ((await un.client.storage.from("documents").list(cabinet_id)).data ?? []).length === 0);
    ok("accès retiré : les messages reviennent à un responsable", chez() === claire.id);
    ok("accès retiré : ne peut plus être désigné", refus(await claire.client.rpc("designer_collaborateur", { p_dossier_id: dossier, p_user_id: un.id })));
    ok("accès retiré : ne peut rien créer", !!(await un.client.from("dossiers").insert({ cabinet_id, formality_type: "creation_sasu", client_full_name: "X", client_email: "x@exemple.fr", created_by: un.id })).error);
    const { data: orpheline } = await inviter(deux, "cinq");
    await modifier(claire, deux.id, "agent", true);
    ok("l'invitation d'une personne qui n'est plus responsable ne vaut plus", !!(await inscrire("cinq", orpheline)).error);

    // 6. Mot de passe oublié.
    const demander = async (email, plus = {}) => {
      const p_ordre = JSON.stringify({ email, operation: "demander_mot_de_passe", utilisateur: null, emis_le: Math.floor(Date.now() / 1000), ...plus });
      return anon.rpc("demander_mot_de_passe", { p_ordre, p_signature: createHmac("sha256", CLE).update(p_ordre).digest("hex") });
    };
    const oublies = (email) => courrier.messages.filter(({ destinataire, sujet }) => destinataire === email && sujet.includes("mot de passe"));
    const GAMMA = "test.cabinet.gamma@legalgo-test.local";
    await demander(GAMMA);
    await courrier.calme();
    ok("envois arrêtés : aucun e-mail", oublies(GAMMA).length === 0);
    await alpha.client.rpc("regler_courrier", { p_mode: "actif" });
    ok("la demande doit venir de notre serveur", !!(await anon.rpc("demander_mot_de_passe", { p_ordre: JSON.stringify({ email: GAMMA, operation: "demander_mot_de_passe" }), p_signature: "0".repeat(64) })).error);

    const perdu = await contexte(devices["iPhone 13"]);
    perdu.on("pageerror", (e) => erreurs.push(String(e)));
    const parLaPage = async (email) => {
      await perdu.goto(`${BASE}/connexion`);
      await perdu.getByRole("link", { name: "Mot de passe oublié ?" }).click();
      await perdu.waitForURL("**/mot-de-passe/oublie");
      await perdu.fill("#email", email);
      await perdu.getByRole("button", { name: "Recevoir le lien" }).click();
      await perdu.getByRole("status").waitFor();
      return perdu.locator("main").innerText();
    };
    const inconnu = await parLaPage("personne@exemple.fr");
    const connu = await parLaPage(GAMMA);
    await perdu.screenshot({ path: `${DIR}/comptes-04-oubli.png` });
    await courrier.calme();
    ok("la page répond la même chose, que le compte existe ou non", inconnu === connu);
    ok("une adresse inconnue ne reçoit rien", !courrier.messages.some(({ destinataire }) => destinataire === "personne@exemple.fr"));
    const message = oublies(GAMMA)[0];
    ok("le compte reçoit son lien", oublies(GAMMA).length === 1 && /mot-de-passe#/.test(message.texte), courrier.messages.map((m) => m.sujet));
    ok("l'e-mail ne dit rien du cabinet ni du compte", !/Gamma|cabinet/i.test(message.texte), message.texte);
    await demander(GAMMA);
    await courrier.calme();
    ok("une seconde demande aussitôt n'envoie pas un second e-mail", oublies(GAMMA).length === 1);
    await demander(EMAIL("un"));
    await courrier.calme();
    ok("un accès retiré ne reçoit rien", oublies(EMAIL("un")).length === 0);

    const neuf = randomBytes(12).toString("base64url");
    await perdu.goto("about:blank");
    await perdu.goto(message.texte.match(/https?:\/\/\S+/)[0]);
    await perdu.fill("#password", neuf);
    await perdu.fill("#confirmation", neuf);
    await perdu.getByRole("button", { name: "Enregistrer" }).click();
    await perdu.getByText("C'est enregistré").waitFor();
    ok("les connexions ouvertes avec l'ancien mot de passe sont fermées", !!(await gamma.client.auth.getUser()).error);
    await entrer(perdu, GAMMA, neuf);
    ok("le nouveau mot de passe ouvre l'espace", perdu.url().endsWith("/cabinet"));

    // Un abus ne remplit pas une boîte : cinq demandes par jour, pas plus.
    for (let i = 1; i <= 7; i += 1) {
      courrier.placer(new Date(Date.now() + i * 5 * 60000).toLocaleString("sv-SE", { timeZone: "Europe/Paris" }));
      await demander(GAMMA);
      await courrier.calme();
    }
    ok("cinq e-mails par jour au plus pour un compte", oublies(GAMMA).length === 5, String(oublies(GAMMA).length));
    courrier.placer(null);
    sql("update public.reglages_courrier set essai = true, adresses_essai = '{autorisee@exemple.fr}'; truncate interne.mots_de_passe");
    await demander(GAMMA);
    await courrier.calme();
    ok("mode essai : une adresse hors liste ne reçoit rien", oublies(GAMMA).length === 5);

    const journal = sql(`select string_agg(message_human, ' | ') from public.dossier_events where cabinet_id = '${cabinet_id}' and created_at > now() - interval '10 minutes' and dossier_id is null`);
    ok("le journal garde l'arrivée et le retrait, sans adresse", journal.includes("a rejoint le cabinet") && journal.includes("Accès retiré à un collaborateur") && !journal.includes("@"), journal);
    ok("aucune erreur dans les pages", erreurs.length === 0, erreurs);
  } finally {
    await b.close();
    await courrier.fermer();
    effacer();
    sql(`update auth.users set encrypted_password = extensions.crypt('${pw}', extensions.gen_salt('bf')) where email = 'test.cabinet.gamma@legalgo-test.local';
      update public.cabinet_members set role = 'admin', actif = true`);
  }
  if (rates) process.exitCode = 1;
})().catch((e) => {
  console.log("FATAL", String(e.stack ?? e).slice(0, 900));
  process.exitCode = 1;
});
