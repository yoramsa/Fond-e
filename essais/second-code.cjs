// Le téléphone des comptes d'essai de l'équipe et de l'administration : il donne les mêmes codes que l'application réelle (RFC 6238).
const { createHmac } = require("node:crypto");

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** Code à six chiffres d'une clé, à l'instant donné. */
function codeDe(cle, instant = Date.now()) {
  const bits = [...cle].map((lettre) => ALPHABET.indexOf(lettre).toString(2).padStart(5, "0")).join("");
  const octets = Buffer.from(bits.match(/.{8}/g).map((octet) => parseInt(octet, 2)));
  const pas = Buffer.alloc(8);
  pas.writeBigUInt64BE(BigInt(Math.floor(instant / 30000)));
  const h = createHmac("sha1", octets).update(pas).digest();
  return String((h.readUInt32BE(h.at(-1) & 15) & 0x7fffffff) % 1e6).padStart(6, "0");
}

/** Clé commune aux comptes d'essai, tirée du mot de passe du passage : elle change donc à chaque fois. */
const cleDe = (motDePasse) => [...createHmac("sha256", "second-code").update(motDePasse).digest()].map((octet) => ALPHABET[octet & 31]).join("");

// Quand une session donne son code, Supabase ferme les autres sessions du compte qui n'ont que le mot de passe. Des suites
// simultanées partagent un compte : celle dont la connexion est ainsi coupée recommence, comme le ferait une personne.
const ESSAIS = 6;

/** Donne le second code d'une session ouverte par mot de passe, si son compte a un téléphone. */
async function donnerCode(client, motDePasse) {
  const { email } = (await client.auth.getSession()).data.session.user;
  for (let essai = 1; ; essai += 1) {
    const { data, error } = await client.auth.mfa.listFactors();
    if (!error && !data.totp[0]) return;
    const refus = error ?? (await client.auth.mfa.challengeAndVerify({ factorId: data.totp[0].id, code: codeDe(cleDe(motDePasse)) })).error;
    if (!refus) return;
    // Deux connexions du même compte à la même seconde peuvent se bloquer l'une l'autre : ce n'est pas un refus du code.
    if (refus.status >= 500 && essai < ESSAIS) continue;
    const coupee = !(await client.auth.getUser()).data.user;
    if (!coupee || essai === ESSAIS) throw refus;
    const reprise = await client.auth.signInWithPassword({ email, password: motDePasse });
    if (reprise.error) throw reprise.error;
  }
}

/** Même chose à l'écran, juste après « Se connecter ». Les comptes sans téléphone passent directement. */
async function passerCode(page, motDePasse, email) {
  const chemin = () => new URL(page.url()).pathname;
  for (let essai = 1; ; essai += 1) {
    const partie = await page.waitForURL(({ pathname }) => pathname !== "/connexion", { timeout: 15000 }).then(() => true, () => false);
    if (partie && chemin() !== "/verification") return;
    if (partie) {
      await page.getByLabel("Code à 6 chiffres").fill(codeDe(cleDe(motDePasse)));
      await page.getByRole("button", { name: "Continuer" }).click();
      const blocage = page.getByText("Vérification impossible. Réessayez.");
      await Promise.race([page.waitForURL(({ pathname }) => pathname !== "/verification"), blocage.waitFor()]);
      if (chemin() === "/verification") {
        if (essai === ESSAIS) throw new Error(`Code de ${email} bloqué ${ESSAIS} fois.`);
        await page.goto(page.url());
        continue;
      }
      if (chemin() !== "/connexion") return;
    }
    if (essai === ESSAIS) throw new Error(`Connexion de ${email} coupée ${ESSAIS} fois.`);
    await page.fill("#email", email);
    await page.fill("#password", motDePasse);
    await page.locator("button[type=submit]").click();
  }
}

module.exports = { codeDe, cleDe, donnerCode, passerCode };
