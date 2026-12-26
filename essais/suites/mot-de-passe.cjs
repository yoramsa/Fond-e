// Un lien de réinitialisation : choisi par la personne, utilisable une fois, pour un seul compte.
const { randomBytes } = require("crypto");
const { createClient } = require("@supabase/supabase-js");
const { chromium } = require("playwright");
const { BASE, url, key, pw, DIR, navigateur } = require("../outils.cjs");
const MODE = process.env.MODE ?? "iPhone";
const COMPTE = "test.cabinet.beta@legalgo-test.local";
const ok = (l, p, x) => {
  if (!p) process.exitCode = 1;
  console.log(p ? "PASS" : "FAIL", l, p ? "" : JSON.stringify(x)?.slice(0, 300));
};
const entrer = async (password) =>
  !(await createClient(url, key, { auth: { persistSession: false } }).auth.signInWithPassword({ email: COMPTE, password }))
    .error;

(async () => {
  const { sql } = await import("../base.mjs");
  const lien = (age = "0 minutes") => {
    const jeton = randomBytes(28).toString("hex");
    sql(`with u as (update auth.users set recovery_token = '${jeton}', recovery_sent_at = now() - interval '${age}'
        where email = '${COMPTE}' returning id),
      s as (delete from auth.one_time_tokens where token_type = 'recovery_token' and user_id in (select id from u))
      insert into auth.one_time_tokens (id, user_id, token_type, token_hash, relates_to, created_at, updated_at)
      select gen_random_uuid(), id, 'recovery_token', '${jeton}', '${COMPTE}', now() - interval '${age}', now() - interval '${age}'
      from u`);
    return `${BASE}/mot-de-passe#${jeton}`;
  };
  const autres = () => sql(`select md5(string_agg(id::text || encrypted_password, '' order by id)) from auth.users where email <> '${COMPTE}'`);
  const avant = autres();
  const nouveau = randomBytes(12).toString("base64url");
  const b = await chromium.launch(navigateur);
  const c = await b.newContext({ viewport: MODE === "iPhone" ? { width: 390, height: 844 } : { width: 1280, height: 900 } });
  c.setDefaultTimeout(15000);
  const p = await c.newPage();
  const problemes = [];
  const demandes = [];
  p.on("pageerror", (e) => problemes.push(String(e)));
  p.on("request", (r) => demandes.push(r.url()));
  const saisir = async (a, b = a) => {
    await p.fill("#password", a);
    await p.fill("#confirmation", b);
    await p.getByRole("button", { name: "Enregistrer" }).click();
  };
  const alerte = () => p.locator("main [role=alert]").innerText();
  try {
    const premier = lien();
    await p.goto(premier);
    await saisir(nouveau, `${nouveau}x`);
    ok("deux saisies différentes : refusées", /différents/.test(await alerte()), await alerte());
    await p.screenshot({ path: `${DIR}/mdp-${MODE}-erreur.png` });
    await saisir(nouveau);
    await p.getByText("C'est enregistré").waitFor();
    ok("le compte concerné est nommé", (await p.locator("main").innerText()).includes(COMPTE));
    await p.screenshot({ path: `${DIR}/mdp-${MODE}-fin.png` });
    ok("le lien disparaît de l'adresse", !p.url().includes("#"), p.url());
    ok("le jeton n'est dans aucune adresse demandée", !demandes.some((u) => u.includes(premier.split("#")[1])));
    ok("le nouveau mot de passe ouvre le compte", await entrer(nouveau));
    ok("l'ancien ne l'ouvre plus", !(await entrer(pw)));

    await p.goto("about:blank");
    await p.goto(premier);
    await saisir(`${nouveau}-2`);
    await p.locator("main [role=alert]").waitFor();
    ok("un lien ne sert qu'une fois", /déjà servi/.test(await alerte()) && (await entrer(nouveau)), await alerte());

    await p.goto("about:blank");
    await p.goto(lien("61 minutes"));
    await saisir(`${nouveau}-3`);
    await p.locator("main [role=alert]").waitFor();
    ok("un lien expiré est refusé", /expiré/.test(await alerte()) && (await entrer(nouveau)), await alerte());

    await p.goto("about:blank");
    await p.goto(`${BASE}/mot-de-passe`);
    await saisir(nouveau);
    await p.locator("main [role=alert]").waitFor();
    ok("sans jeton, rien n'est possible", /Demandez-en/.test(await alerte()), await alerte());
    ok("aucun autre compte modifié", autres() === avant);
    ok("rien ne déborde", await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    ok("aucune erreur dans la page", problemes.length === 0, problemes);
  } finally {
    sql(`update auth.users set encrypted_password = extensions.crypt('${pw}', extensions.gen_salt('bf')), recovery_token = '' where email = '${COMPTE}';
      delete from auth.one_time_tokens where relates_to = '${COMPTE}'`);
    await b.close();
  }
})().catch((e) => {
  console.log("FATAL", String(e).slice(0, 600));
  process.exitCode = 1;
});
