// Le vrai connecteur Resend et le mode essai, face à un faux Resend sur cette machine. Aucun e-mail réel.
const { randomUUID, createHmac } = require("node:crypto");
const { url, key, pw, BASE } = require("../outils.cjs");

let rates = 0;
const ok = (nom, vrai, detail = "") => {
  if (!vrai) rates += 1;
  console.log(`${vrai ? "PASS" : "FAIL"} ${nom}${vrai || detail === "" ? "" : ` -> ${String(detail).replace(/\s+/g, " ").slice(0, 300)}`}`);
};

(async () => {
  const { sql, connecter } = await import("../base.mjs");
  const { ouvrirCourrier } = await import("../courrier.mjs");
  const courrier = await ouvrirCourrier({ url, cle: key, site: BASE, prestataire: "resend", essai: true });
  const { messages, comportements, appels, calme, battre, placer, evenementResend } = courrier;
  try {
    const session = (email) => connecter({ url, cle: key }, email, pw);
    const [alice, lea, beta] = await Promise.all(["test.cabinet.alpha", "test.equipe.lea", "test.cabinet.beta"].map((n) => session(`${n}@legalgo-test.local`)));
    const cabinet = (await alice.client.from("cabinet_members").select("cabinet_id").eq("user_id", alice.id).single()).data.cabinet_id;
    const ouvrir = async (email) => {
      const id = randomUUID();
      const { error } = await alice.client.from("dossiers").insert({
        id, cabinet_id: cabinet, formality_type: "creation_sasu", client_full_name: "Nour Essai", client_email: email, created_by: alice.id, contact_autorise: true,
      });
      if (error) throw error;
      return id;
    };
    const demander = async (dossier) => {
      const id = randomUUID();
      const { error } = await lea.client.rpc("creer_demande", {
        p_id: id, p_dossier_id: dossier, p_destinataire: "client", p_message: "Privé", p_elements: [{ genre: "document", code: "piece_identite", libelle: "Pièce d'identité", provisoire: false }],
      });
      if (error) throw error;
      return id;
    };
    const ecrire = async (email) => {
      const dossier = await ouvrir(email);
      return { dossier, demande: await demander(dossier) };
    };
    const lire = (demande, quoi = "etat || '|' || coalesce(motif, '')") =>
      sql(`select ${quoi} from public.communications c where id = (select communication_id from public.communication_demandes where demande_id = '${demande}' order by reprise desc, rang desc limit 1)`);
    const alertes = (dossier) => sql(`select string_agg(genre, ',' order by genre) from public.alertes_courrier where dossier_id = '${dossier}' and reglee_le is null`);
    const vers = (adresse) => messages.filter(({ destinataire }) => destinataire === adresse);
    const tentatives = (adresse) => appels.filter(({ destinataire }) => destinataire === adresse).length;
    const regler = (qui, adresses, plafond) => qui.client.rpc("regler_essai", { p_adresses: adresses, p_plafond: plafond });
    const refuse = ({ error }) => Boolean(error) && /^(42501|22023|P0001)$/.test(error.code);
    const evenement = (type, communication, plus = {}) => ({ type, created_at: new Date().toISOString(), data: { email_id: "re-x", tags: { communication }, ...plus } });

    // 1. Au départ : mode essai, liste vide. Rien ne peut partir.
    placer("2027-03-02 10:00");
    ok("départ : mode essai, aucune adresse, 10 par jour", sql("select essai || '|' || cardinality(adresses_essai) || '|' || plafond_jour from public.reglages_courrier") === "true|0|10");
    ok("mise en service", !(await alice.client.rpc("regler_courrier", { p_mode: "actif" })).error);
    const a = await ecrire("inconnu@exemple.fr");
    await calme();
    ok("adresse absente de la liste : aucun appel à Resend", appels.length === 0 && lire(a.demande) === "annulee|hors_essai", lire(a.demande));
    ok("adresse absente : l'équipe est prévenue, aucune relance", alertes(a.dossier) === "hors_essai");
    ok("liste refusée à l'équipe et aux cabinets", refuse(await regler(lea, ["x@exemple.fr"], 5)) && refuse(await regler(beta, ["x@exemple.fr"], 5)));
    ok("adresse mal formée ou plafond excessif refusés", refuse(await regler(alice, ["pas une adresse"], 5)) && refuse(await regler(alice, ["x@exemple.fr"], 5000)));
    ok("personne ne quitte le mode essai depuis l'application", Boolean((await alice.client.from("reglages_courrier").update({ essai: false }).eq("id", true).select()).error) && sql("select essai from public.reglages_courrier") === "t");
    const permises = ["un@exemple.fr", "deux@exemple.fr", "trois@exemple.fr", "quatre@exemple.fr", "coupe@exemple.fr", "faux@exemple.fr", "plein@exemple.fr"];
    ok("liste enregistrée, sans adresse dans le journal", !(await regler(alice, [" UN@exemple.fr ", ...permises], 3)).error && sql("select count(*) from public.dossier_events where event_type = 'essai_regle' and (detail::text || message_human) like '%@%'") === "0");

    // 2. Un essai réel : marqué, une fois.
    const b = await ecrire("un@exemple.fr");
    await calme();
    ok("adresse permise : un e-mail, marqué [ESSAI]", vers("un@exemple.fr").length === 1 && /^\[ESSAI\]/.test(vers("un@exemple.fr")[0].sujet) && lire(b.demande) === "envoyee|", lire(b.demande));
    ok("l'envoi reste marqué comme essai", lire(b.demande, "essai") === "t");
    courrier.reglages.autorisees = ["autre@exemple.fr"];
    const verrou = await ecrire("deux@exemple.fr");
    await calme();
    ok("second verrou, dans la fonction : bloque même si la base permet", tentatives("deux@exemple.fr") === 0 && lire(verrou.demande) === "echec|hors_essai" && alertes(verrou.dossier) === "hors_essai", lire(verrou.demande) + alertes(verrou.dossier));
    courrier.reglages.autorisees = null;

    // 3. Plafond du jour, même avec deux appels en même temps.
    sql("update public.reglages_courrier set mode = 'suspendu'");
    const file = [];
    for (const adresse of ["trois@exemple.fr", "quatre@exemple.fr", "deux@exemple.fr"]) file.push(await ecrire(adresse));
    ok("suspendu : rien ne part", ["trois@exemple.fr", "quatre@exemple.fr"].every((x) => tentatives(x) === 0));
    sql("update public.reglages_courrier set mode = 'actif'");
    await Promise.all([courrier.reveiller(), courrier.reveiller(), courrier.reveiller()]);
    await calme();
    const etats = () => file.map(({ demande }) => lire(demande)).sort().join(" ");
    ok("plafond de 3 : un seul des trois part, les autres attendent", etats() === "envoyee| preparee|plafond_atteint preparee|plafond_atteint", etats());
    ok("aucune alerte pour une simple attente", file.every(({ dossier }) => alertes(dossier) === ""));
    placer("2027-03-03 09:01");
    await battre();
    ok("le lendemain : le reste part", etats() === "envoyee| envoyee| envoyee|", etats());

    // 4. Quota de Resend épuisé : un seul appel, puis toute la file attend.
    await regler(alice, permises, 50);
    const quota = { statut: 429, nom: "daily_quota_exceeded" };
    comportements.set("plein@exemple.fr", quota);
    comportements.set("trois@exemple.fr", quota);
    sql("update public.reglages_courrier set mode = 'suspendu'");
    const p1 = await ecrire("plein@exemple.fr");
    const p2 = await ecrire("trois@exemple.fr");
    sql("update public.reglages_courrier set mode = 'actif'");
    const avant = appels.length;
    await courrier.reveiller();
    await calme();
    await battre();
    ok("quota épuisé : un seul appel pour toute la file", appels.length === avant + 1, appels.length - avant);
    ok("quota épuisé : gardé, ni échec ni alerte", [p1, p2].every(({ demande, dossier }) => lire(demande, "etat") === "preparee" && alertes(dossier) === ""));
    comportements.clear();
    placer("2027-03-04 09:01");
    await battre();
    ok("quota remis à zéro : parti une fois", [p1, p2].every(({ demande }) => lire(demande) === "envoyee|") && vers("plein@exemple.fr").length === 1, lire(p1.demande) + lire(p2.demande));

    // 5. Réponse perdue, puis longue suspension : jamais renvoyé une fois que Resend a oublié.
    comportements.set("coupe@exemple.fr", "coupure");
    const c = await ecrire("coupe@exemple.fr");
    await calme();
    ok("réponse perdue : en doute, pas annoncé envoyé", lire(c.demande, "etat || douteux") === "prepareetrue", lire(c.demande, "etat || douteux"));
    sql("update public.reglages_courrier set mode = 'suspendu'");
    placer("2027-03-09 10:00");
    sql("update public.reglages_courrier set mode = 'actif'");
    comportements.clear();
    await battre();
    ok("repris cinq jours après : aucun second appel, l'équipe tranche", tentatives("coupe@exemple.fr") === 1 && lire(c.demande, "etat") === "incertaine" && alertes(c.dossier) === "envoi_incertain", lire(c.demande) + alertes(c.dossier));
    const idC = lire(c.demande, "id");
    ok("Resend confirme l'avoir accepté : doute levé", (await evenementResend(evenement("email.sent", idC))).status === 204 && lire(c.demande, "etat") === "envoyee" && alertes(c.dossier) === "", lire(c.demande) + alertes(c.dossier));

    // Même clé en cours, contenu différent, panne : on garde le doute et la même clé.
    for (const [nom, conduite] of [["requête en cours", { statut: 409, nom: "concurrent_idempotent_requests" }], ["contenu différent", { statut: 409, nom: "invalid_idempotent_request" }], ["panne de Resend", { statut: 500, nom: "internal_server_error" }]]) {
      comportements.set("un@exemple.fr", conduite);
      const debut = appels.length;
      const x = await ecrire("un@exemple.fr");
      await calme();
      ok(`${nom} : en doute, à reprendre avec la même clé`, lire(x.demande, "etat || douteux") === "prepareetrue");
      comportements.clear();
      sql(`update public.communications set pas_avant = pas_avant - interval '10 minutes' where id = '${lire(x.demande, "id")}'`);
      await courrier.reveiller();
      await calme();
      ok(`${nom} : reprise avec la même clé, un seul message`, lire(x.demande, "etat") === "envoyee" && new Set(appels.slice(debut).map(({ id }) => id)).size === 1 && appels.length === debut + 2);
    }

    // 6. Clé refusée : l'adresse n'est pas mise en cause. Adresse refusée : la correction est proposée.
    comportements.set("quatre@exemple.fr", { statut: 403, nom: "restricted_api_key", message: "secret quatre@exemple.fr" });
    const acces = await ecrire("quatre@exemple.fr");
    await calme();
    ok("clé refusée : gardé, motif clair", lire(acces.demande) === "preparee|acces_refuse", lire(acces.demande));
    comportements.set("faux@exemple.fr", { statut: 422, nom: "validation_error", message: "Invalid `to` field: faux@exemple.fr" });
    const faux = await ecrire("faux@exemple.fr");
    await calme();
    ok("adresse refusée à l'envoi : correction demandée, aucun nouvel essai", lire(faux.demande) === "echec|adresse_invalide" && alertes(faux.dossier) === "adresse_refusee" && tentatives("faux@exemple.fr") === 1);
    ok("aucun texte de Resend dans la base", sql("select count(*) from public.communications where motif like '%@%' or motif like '%secret%'") === "0");
    comportements.clear();

    // 7. Événements : signature, doublon, désordre, autre projet.
    const idB = lire(b.demande, "id");
    const compte = () => sql("select count(*) from interne.evenements_courrier");
    ok("signature fausse ou ancienne : refusée", (await evenementResend(evenement("email.bounced", idB), { secret: `whsec_${Buffer.from("autre").toString("base64")}` })).status === 401 && (await evenementResend(evenement("email.bounced", idB), { heure: "1700000000" })).status === 401);
    const n = compte();
    ok("événement d'un autre projet : accepté, ignoré, rien noté", (await evenementResend({ type: "email.bounced", created_at: new Date().toISOString(), data: { email_id: "ailleurs", to: ["prive@ailleurs.fr"] } })).status === 204 && (await evenementResend(evenement("email.bounced", "site-vitrine"))).status === 204 && compte() === n);
    await Promise.all([1, 2, 3].map(() => evenementResend(evenement("email.delivered", idB), { id: "msg_meme" })));
    ok("même événement trois fois : noté une fois", lire(b.demande, "etat") === "remise" && sql("select count(*) from interne.evenements_courrier where evenement_id = 'msg_meme'") === "1" && sql(`select count(*) from public.dossier_events where dossier_id = '${b.dossier}' and event_type = 'courriel_remis'`) === "1");
    const idP = lire(p1.demande, "id");
    await evenementResend(evenement("email.bounced", idP, { bounce: { type: "Transient" } }));
    await evenementResend(evenement("email.delivered", idP));
    ok("boîte pleine : signalé, l'adresse n'est pas accusée", lire(p1.demande) === "echec|boite_indisponible" && alertes(p1.dossier) === "envoi_impossible", lire(p1.demande) + alertes(p1.dossier));
    await evenementResend(evenement("email.bounced", lire(p2.demande, "id"), { bounce: { type: "Permanent" } }));
    ok("adresse inexistante : relances arrêtées", alertes(p2.dossier) === "adresse_refusee");
    await evenementResend(evenement("email.complained", idB));
    ok("indésirable : relances arrêtées", alertes(b.dossier) === "indesirable" && sql(`select etat from public.relances where demande_id = '${b.demande}'`) === "arretee");
    const arretees = `'${b.demande}', '${p1.demande}', '${p2.demande}', '${faux.demande}'`;
    const envois = () => sql(`select count(*) from public.communication_demandes where demande_id in (${arretees})`);
    const nombre = envois();
    placer("2027-06-01 10:00");
    await battre();
    ok("trois mois après un refus ou une plainte : aucune relance", envois() === nombre, `${nombre} puis ${envois()}`);

    // 8. L'appel de la base à la fonction ne peut pas être imité.
    const heure = String(Math.floor(Date.now() / 1000));
    const faussaire = await fetch(`${courrier.adresse}/envoyer`, { method: "POST", headers: { "x-legalgo-heure": heure, "x-legalgo-signature": createHmac("sha256", "devine").update(`reveil:${heure}`).digest("hex") } });
    ok("réveil imité : refusé", faussaire.status === 401);
  } finally {
    await courrier.fermer();
  }
  ok("après les essais : mode essai, liste vide, envois arrêtés", sql("select mode || essai || cardinality(adresses_essai) from public.reglages_courrier") === "manueltrue0");
  process.exit(rates === 0 ? 0 : 1);
})().catch((erreur) => {
  console.log(`FATAL ${erreur.stack}`);
  process.exit(1);
});
