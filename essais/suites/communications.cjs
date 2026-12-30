// Communications : la vraie base et la vraie fonction d'envoi, avec un faux prestataire local. Aucun e-mail réel.
const { randomUUID, createHmac } = require("node:crypto");
const { url, key, CLE, pw, BASE } = require("../outils.cjs");

let rates = 0;
const ok = (nom, vrai, detail = "") => {
  if (!vrai) rates += 1;
  console.log(`${vrai ? "PASS" : "FAIL"} ${nom}${vrai || detail === "" ? "" : ` -> ${String(detail).replace(/\s+/g, " ").slice(0, 300)}`}`);
};

(async () => {
  const { sql, connecter } = await import("../base.mjs");
  const { ouvrirCourrier } = await import("../courrier.mjs");
  const courrier = await ouvrirCourrier({ url, cle: key, site: BASE });
  const { messages, comportements, calme, battre, placer } = courrier;
  try {
    const session = (email) => connecter({ url, cle: key }, email, pw);
    const [alice, lea, beta, delta] = await Promise.all(
      ["test.cabinet.alpha", "test.equipe.lea", "test.cabinet.beta", "test.cabinet.delta"].map((n) => session(`${n}@legalgo-test.local`)),
    );
    const cabinetDe = async ({ client, id }) => (await client.from("cabinet_members").select("cabinet_id").eq("user_id", id).single()).data.cabinet_id;
    const cabinets = { alice: await cabinetDe(alice), beta: await cabinetDe(beta), delta: await cabinetDe(delta) };

    const ouvrir = async (qui, cabinet, email, autorise = true) => {
      const id = randomUUID();
      const { error } = await qui.client.from("dossiers").insert({
        id, cabinet_id: cabinet, formality_type: "creation_sasu", client_full_name: "Nour Essai", client_email: email, created_by: qui.id, contact_autorise: autorise,
      });
      if (error) throw error;
      return id;
    };
    const ELEMENTS = [
      { genre: "document", code: "piece_identite", libelle: "Pièce d'identité", provisoire: false },
      { genre: "information", code: "capital", libelle: "Capital de la société", provisoire: false },
      { genre: "question", libelle: "Votre frère Karim vit-il chez vous ?", provisoire: false },
    ];
    const demander = async (dossier, destinataire = "client", elements = ELEMENTS, id = randomUUID()) => {
      const { error } = await lea.client.rpc("creer_demande", { p_id: id, p_dossier_id: dossier, p_destinataire: destinataire, p_message: "Message privé", p_elements: elements });
      if (error) throw error;
      return id;
    };
    const etat = (demande) => sql(`select etat || '|' || coalesce(motif, '') || '|' || rang from public.relances where demande_id = '${demande}'`);
    const envoi = (demande) =>
      sql(`select c.etat from public.communications c join public.communication_demandes k on k.communication_id = c.id where k.demande_id = '${demande}' order by c.preparee_le desc, k.rang desc limit 1`);
    const idEnvoi = (demande) =>
      sql(`select c.id from public.communications c join public.communication_demandes k on k.communication_id = c.id where k.demande_id = '${demande}' order by c.preparee_le desc, k.rang desc limit 1`);
    const prochaine = (demande) => sql(`select to_char(prochaine_le at time zone 'Europe/Paris', 'YYYY-MM-DD HH24:MI') from public.relances where demande_id = '${demande}'`);
    const vers = (adresse) => messages.filter(({ destinataire }) => destinataire === adresse);
    const alertes = (dossier) => sql(`select string_agg(genre, ',' order by genre) from public.alertes_courrier where dossier_id = '${dossier}' and reglee_le is null`);
    const jeton = (message) => message.texte.match(/\/portail#([0-9a-f]{64})/)?.[1];
    const signer = (operation, contenu, cle = CLE) => {
      const p_ordre = JSON.stringify({ ...contenu, operation, utilisateur: null, emis_le: Math.floor(Date.now() / 1000) });
      return { p_ordre, p_signature: createHmac("sha256", cle).update(p_ordre).digest("hex") };
    };
    const { createClient } = require("@supabase/supabase-js");
    const anonyme = createClient(url, key, { auth: { persistSession: false } });
    // Le code reçu par e-mail a sa propre suite : ici, le navigateur du client est déjà reconnu.
    const appareil = "c".repeat(64);
    const portail = async (operation, contenu) => {
      sql(`insert into interne.appareils_portail select id, interne.empreinte('${appareil}'), now() from public.liens_client where empreinte = interne.empreinte('${contenu.jeton}') on conflict do nothing`);
      return anonyme.rpc(operation, signer(operation, { ...contenu, appareil }));
    };
    const refuse = ({ error }) => {
      // Un droit refusé ou une saisie refusée, pas une erreur de programmation.
      if (error && !/^(42501|22023|P0001)$/.test(error.code)) console.log(`INATTENDU ${error.code} ${error.message}`);
      return Boolean(error);
    };
    const depuis = (type, communication_id, plus = {}) => ({
      evenement_id: randomUUID(), communication_id, reference: null, type, motif: null, survenu_le: new Date().toISOString(), ...plus,
    });

    // 1. Mode manuel : rien ne change pour l'équipe, et rien n'est gardé pour plus tard.
    placer("2027-03-02 10:00"); // un mardi
    const ancien = await ouvrir(alice, cabinets.alice, "ancien@exemple.fr");
    const demandeAncienne = await demander(ancien);
    await calme();
    ok("manuel : aucun e-mail ni relance", messages.length === 0 && sql("select count(*) from public.relances") === "0" && sql("select count(*) from public.communications") === "0");
    ok("manuel : aucune tâche programmée", sql("select count(*) from cron.job where jobname like 'courrier-%'") === "0");
    ok("mise en service refusée à l'équipe", refuse(await lea.client.rpc("regler_courrier", { p_mode: "actif" })));
    ok("mise en service refusée à un cabinet", refuse(await beta.client.rpc("regler_courrier", { p_mode: "actif" })));
    ok("mise en service par l'administration", !refuse(await alice.client.rpc("regler_courrier", { p_mode: "actif" })));
    placer("2027-05-04 10:00");
    await battre();
    ok("aucune rétroactivité : l'ancienne demande ne déclenche rien", messages.length === 0 && etat(demandeAncienne) === "");

    // 2. Demande validée : un seul e-mail, sans rien de confidentiel.
    placer("2027-03-02 10:00");
    const d1 = await ouvrir(alice, cabinets.alice, "un@exemple.fr");
    const q1 = randomUUID();
    await Promise.all([demander(d1, "client", ELEMENTS, q1), demander(d1, "client", ELEMENTS, q1), demander(d1, "client", ELEMENTS, q1)].map((p) => p.catch(() => null)));
    await calme();
    const m1 = vers("un@exemple.fr");
    ok("triple clic : un seul e-mail", m1.length === 1, m1.length);
    ok("expéditeur : Légalgo, pour le compte du cabinet", m1[0]?.expediteur.nom === "Légalgo, pour le compte de Cabinet Alpha Test", m1[0]?.expediteur.nom);
    ok("contenu : éléments génériques, ni question libre ni message", /Pièce d'identité/.test(m1[0].texte) && !/Karim|Message privé|Nour Essai/.test(m1[0].texte + m1[0].html + m1[0].sujet), m1[0].texte);
    ok("aucune pièce jointe", !Object.keys(m1[0]).some((cle) => /joint|attach/i.test(cle)));
    ok("envoyée, et pas « remise »", envoi(q1) === "envoyee");
    ok("première relance à J+3", prochaine(q1) === "2027-03-05 10:00", prochaine(q1));

    // 3. Le lien.
    const j1 = jeton(m1[0]);
    ok("lien : dans la partie de l'adresse que le navigateur ne transmet pas", Boolean(j1));
    ok("lien : la base n'en garde que l'empreinte", sql(`select count(*) from public.liens_client where empreinte = encode(extensions.digest('${j1}', 'sha256'), 'hex')`) === "1" && sql(`select count(*) from public.liens_client where empreinte = '${j1}'`) === "0");
    ok("lien : sans rapport avec l'identifiant du dossier", !j1.includes(d1.slice(0, 8)));
    const visites = () => sql(`select count(*) from public.liens_client where dossier_id = '${d1}' and premier_acces is not null`);
    const evenementsAvant = sql(`select count(*) from public.dossier_events where dossier_id = '${d1}'`);
    const o1 = await portail("portail_ouvrir", { jeton: j1 });
    ok("ouvrir le lien ne change aucune donnée", o1.data?.etat === "ouvert" && visites() === "0" && sql(`select count(*) from public.dossier_events where dossier_id = '${d1}'`) === evenementsAvant);
    ok("lien absent des journaux et des réponses réseau", sql(`select count(*) from public.dossier_events where detail::text || message_human like '%${j1}%'`) === "0" && sql(`select count(*) from net._http_response r where r::text like '%${j1}%'`) === "0");
    sql("select interne.tourner_cle_lien()");
    ok("nouvelle clé : le lien déjà donné fonctionne", (await portail("portail_ouvrir", { jeton: j1 })).data?.etat === "ouvert");

    // 4. Remise, doublons, désordre, appels non authentifiés.
    const c1 = idEnvoi(q1);
    const remise = depuis("remise", c1);
    await courrier.evenements([remise]);
    await courrier.evenements([remise]);
    await Promise.all([courrier.evenements([remise]), courrier.evenements([remise])]);
    ok("remise reçue quatre fois : comptée une fois", envoi(q1) === "remise" && sql(`select count(*) from public.dossier_events where dossier_id = '${d1}' and event_type = 'courriel_remis'`) === "1");
    ok("webhook à la mauvaise signature : refusé", (await courrier.evenements([depuis("refusee", c1)], { secret: "autre" })).status === 401 && envoi(q1) === "remise");
    ok("webhook rejoué plus tard : refusé", (await courrier.evenements([depuis("refusee", c1)], { heure: String(Math.floor(Date.now() / 1000) - 900) })).status === 401);
    ok("webhook inconnu : ignoré", (await courrier.evenements([depuis("refusee", randomUUID())])).status === 204);
    ok("réveil sans signature : refusé", (await courrier.reveiller({ "x-legalgo-signature": "0".repeat(64) })).status === 401);
    ok("fonctions d'envoi fermées sans la clé du courrier", refuse(await anonyme.rpc("courrier_prendre", signer("courrier_prendre", {}))) && refuse(await lea.client.rpc("courrier_prendre", signer("courrier_prendre", {}, "cle-locale-du-courrier"))));

    // 5. Heures ouvrées, réponse partielle, relances, puis alerte.
    placer("2027-03-05 08:30");
    await battre();
    ok("avant 9 h : rien", vers("un@exemple.fr").length === 1);
    await portail("portail_repondre", { jeton: j1, reponses: { capital: "1000" } });
    ok("réponse reçue : notée comme telle", sql(`select repondue_le is not null from public.relances where demande_id = '${q1}'`) === "t");
    placer("2027-03-05 10:05");
    await Promise.all([battre(), battre(), battre()]);
    const r1 = vers("un@exemple.fr")[1];
    ok("J+3 : une seule relance malgré trois passages simultanés", vers("un@exemple.fr").length === 2);
    ok("relance : seulement ce qui manque encore", /Pièce d'identité/.test(r1.texte) && !/Capital/.test(r1.texte), r1.texte);
    ok("relance : même lien, même après changement de clé", jeton(r1) === j1);
    ok("J+7 compté depuis le premier envoi", prochaine(q1) === "2027-03-09 10:00", prochaine(q1));
    placer("2027-03-09 10:07");
    await battre();
    ok("J+14 ensuite", prochaine(q1) === "2027-03-16 10:00", prochaine(q1));
    placer("2027-03-16 10:07");
    await battre();
    ok("trois relances en tout", vers("un@exemple.fr").length === 4 && etat(q1) === "active||3", etat(q1));
    placer("2027-03-17 12:00");
    await battre();
    ok("puis l'équipe est alertée, sans autre e-mail", vers("un@exemple.fr").length === 4 && etat(q1).startsWith("epuisee") && alertes(d1) === "relances_epuisees", alertes(d1));
    placer("2027-06-17 12:00");
    await battre();
    ok("et plus rien ne part ensuite", vers("un@exemple.fr").length === 4);

    // 6. Dernier élément reçu : arrêt immédiat.
    placer("2027-03-18 11:00");
    const d2 = await ouvrir(alice, cabinets.alice, "deux@exemple.fr");
    const q2 = await demander(d2, "client", [ELEMENTS[1]]);
    await calme();
    placer("2027-03-22 10:00");
    await portail("portail_repondre", { jeton: jeton(vers("deux@exemple.fr")[0]), reponses: { capital: "2000" } });
    ok("tout est reçu : relances terminées aussitôt", etat(q2).startsWith("terminee"));
    await battre();
    ok("aucune relance après une réponse complète", vers("deux@exemple.fr").length === 1);

    // 7. Autorisation retirée : avant l'envoi, et pendant les relances.
    placer("2027-03-18 11:00");
    const d3 = await ouvrir(alice, cabinets.alice, "trois@exemple.fr");
    const q3 = await demander(d3);
    await calme();
    await alice.client.rpc("autoriser_contact", { p_dossier_id: d3, p_autorise: false });
    ok("autorisation retirée : relances arrêtées aussitôt", etat(q3) === "arretee|autorisation_retiree|0", etat(q3));
    ok("autorisation retirée : lien suspendu aussitôt", (await portail("portail_ouvrir", { jeton: jeton(vers("trois@exemple.fr")[0]) })).data?.etat === "suspendu");
    placer("2027-03-25 11:00");
    await battre();
    ok("autorisation retirée : aucun e-mail au client", vers("trois@exemple.fr").length === 1);
    ok("sans autorisation : ni renvoi ni nouvelle demande", refuse(await lea.client.rpc("renvoyer_demandes", { p_dossier_id: d3, p_destinataire: "client" })) && (await demander(d3).then(() => false, () => true)));
    // Simultané : l'équipe valide pendant que le cabinet retire son autorisation.
    // Une heure de la base est celle du début d'une opération, pas de son effet : on compare donc au moment où le retrait est confirmé.
    const fuites = [];
    const courses = await Promise.all(
      Array.from({ length: 12 }, async (_, i) => {
        const id = await ouvrir(alice, cabinets.alice, `course${i}@exemple.fr`);
        const [, confirme] = await Promise.all([
          demander(id).catch(() => null),
          alice.client.rpc("autoriser_contact", { p_dossier_id: id, p_autorise: false }).then(() => Date.now()),
        ]);
        return { id, confirme };
      }),
    );
    await calme();
    for (const [i, { id, confirme }] of courses.entries()) {
      const parti = vers(`course${i}@exemple.fr`).length;
      const reste = sql(`select count(*) from public.relances where dossier_id = '${id}' and etat in ('active', 'attente')`);
      const prise = Number(sql(`select coalesce(max(extract(epoch from pris_le - (select decalage from interne.temps_essais)) * 1000), 0) from public.communications c join public.communication_demandes k on k.communication_id = c.id where k.dossier_id = '${id}'`));
      if (reste !== "0" || (parti > 0 && prise > confirme)) fuites.push({ i, parti, reste, ecart: prise - confirme });
    }
    ok("retrait simultané, douze fois : rien n'est pris en charge après le retrait", fuites.length === 0, JSON.stringify(fuites));
    // La preuve directe : le retrait est commencé, pas encore confirmé, et l'envoi essaie de passer.
    await lea.client.rpc("regler_courrier", { p_mode: "suspendu" });
    const dr = await ouvrir(alice, cabinets.alice, "retenu@exemple.fr");
    const qr = await demander(dr);
    const { execFile } = require("node:child_process");
    const { CONTENEUR } = await import("../base.mjs");
    const lent = new Promise((resolve, reject) =>
      execFile("docker", ["exec", CONTENEUR, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q",
        "-c", `begin; update public.dossiers set contact_autorise = false where id = '${dr}'; select pg_sleep(3); commit;`], (e) => (e ? reject(e) : resolve(Date.now()))));
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await lea.client.rpc("regler_courrier", { p_mode: "actif" });
    await new Promise((resolve) => setTimeout(resolve, 1000));
    ok("retrait en cours : l'envoi attend", vers("retenu@exemple.fr").length === 0 && envoi(qr) === "preparee", envoi(qr));
    await lent;
    await calme();
    ok("retrait confirmé : l'envoi qui attendait est annulé", vers("retenu@exemple.fr").length === 0 && envoi(qr) === "annulee" && etat(qr).startsWith("arretee"), `${envoi(qr)} ${etat(qr)}`);

    // 8. Pannes et interruptions.
    placer("2027-03-18 11:00");
    comportements.set("panne@exemple.fr", "panne");
    const d4 = await ouvrir(alice, cabinets.alice, "panne@exemple.fr");
    const q4 = await demander(d4);
    await calme();
    ok("prestataire en panne : l'envoi attend, le délai ne court pas", envoi(q4) === "preparee" && etat(q4).startsWith("attente") && prochaine(q4) === "");
    comportements.delete("panne@exemple.fr");
    placer("2027-03-18 11:06");
    await battre();
    ok("panne finie : envoyé une fois", vers("panne@exemple.fr").length === 1 && envoi(q4) === "envoyee");

    comportements.set("coupure@exemple.fr", "coupure");
    const d5 = await ouvrir(alice, cabinets.alice, "coupure@exemple.fr");
    const q5 = await demander(d5);
    await calme();
    ok("réponse perdue : rien n'est annoncé comme envoyé", envoi(q5) === "preparee");
    comportements.delete("coupure@exemple.fr");
    placer("2027-03-18 11:13");
    await battre();
    ok("réponse perdue : repris avec la même clé, un seul message", vers("coupure@exemple.fr").length === 1 && envoi(q5) === "envoyee" && courrier.appels.filter(({ destinataire }) => destinataire === "coupure@exemple.fr").length === 2);

    // La fonction s'arrête net entre la prise et l'envoi, longtemps.
    const arreter = async (email, minutes) => {
      sql("update public.reglages_courrier set mode = 'suspendu'");
      const dossier = await ouvrir(alice, cabinets.alice, email);
      const demande = await demander(dossier);
      sql("update public.reglages_courrier set mode = 'actif'");
      await anonyme.rpc("courrier_prendre", signer("courrier_prendre", { prestataire: "simulateur", memoire_minutes: 30 }, "cle-locale-du-courrier"));
      sql(`update public.communications set pris_le = pris_le - interval '${minutes} minutes', premier_essai_le = premier_essai_le - interval '${minutes} minutes' where id = '${idEnvoi(demande)}'`);
      await battre();
      return { dossier, demande };
    };
    const bref = await arreter("bref@exemple.fr", 5);
    ok("arrêt bref : repris tout seul, une fois", vers("bref@exemple.fr").length === 1 && envoi(bref.demande) === "envoyee");
    const long = await arreter("long@exemple.fr", 60);
    ok("arrêt long : jamais renvoyé à l'aveugle, l'équipe tranche", vers("long@exemple.fr").length === 0 && envoi(long.demande) === "incertaine" && alertes(long.dossier) === "envoi_incertain", envoi(long.demande) + alertes(long.dossier));
    await courrier.evenements([depuis("remise", idEnvoi(long.demande))]);
    ok("le prestataire confirme ensuite : doute levé, relances reprises", envoi(long.demande) === "remise" && etat(long.demande).startsWith("active") && alertes(long.dossier) === "", etat(long.demande));

    // 9. Adresse refusée, dans l'ordre et dans le désordre, puis corrigée.
    const d6 = await ouvrir(alice, cabinets.alice, "faux@exemple.fr");
    const q6 = await demander(d6);
    await calme();
    const lienFaux = jeton(vers("faux@exemple.fr")[0]);
    await courrier.evenements([depuis("refusee", idEnvoi(q6), { motif: "adresse_refusee" })]);
    await courrier.evenements([depuis("remise", idEnvoi(q6))]);
    ok("refus puis « remise » en retard : le refus l'emporte", envoi(q6) === "echec" && etat(q6).startsWith("arretee") && alertes(d6) === "adresse_refusee", envoi(q6) + etat(q6));
    ok("adresse mal formée : refusée avant enregistrement", refuse(await alice.client.rpc("corriger_email_client", { p_dossier_id: d6, p_email: "pas une adresse" })));
    ok("adresse : un autre cabinet ne peut pas la changer", refuse(await beta.client.rpc("corriger_email_client", { p_dossier_id: d6, p_email: "voleur@exemple.fr" })));
    await Promise.all([1, 2].map(() => alice.client.rpc("corriger_email_client", { p_dossier_id: d6, p_email: "bon@exemple.fr" })));
    await calme();
    ok("adresse corrigée, double clic : un seul nouvel e-mail, alerte levée", vers("bon@exemple.fr").length === 1 && alertes(d6) === "", vers("bon@exemple.fr").length + alertes(d6));
    ok("adresse corrigée : l'ancien lien est mort, le nouveau vit", (await portail("portail_ouvrir", { jeton: lienFaux })).data?.etat === "introuvable" && (await portail("portail_ouvrir", { jeton: jeton(vers("bon@exemple.fr")[0]) })).data?.etat === "ouvert");
    comportements.set("mal@exemple.fr", "invalide");
    const d7 = await ouvrir(alice, cabinets.alice, "mal@exemple.fr");
    const q7 = await demander(d7);
    await calme();
    ok("adresse refusée d'emblée : pas d'essais en boucle, alerte", envoi(q7) === "echec" && courrier.appels.filter(({ destinataire }) => destinataire === "mal@exemple.fr").length === 1 && alertes(d7) === "adresse_refusee");

    // 10. Cabinet : réunir sans mélanger.
    placer("2027-03-19 15:00"); // un vendredi
    const c = [await ouvrir(beta, cabinets.beta, "a@exemple.fr", false), await ouvrir(beta, cabinets.beta, "b@exemple.fr", false), await ouvrir(delta, cabinets.delta, "c@exemple.fr", false)];
    const qc = [await demander(c[0], "cabinet"), await demander(c[1], "cabinet"), await demander(c[2], "cabinet")];
    await calme();
    const deBeta = () => vers("test.cabinet.beta@legalgo-test.local");
    const deDelta = () => vers("test.cabinet.delta@legalgo-test.local");
    ok("cabinet : une demande, un e-mail au collaborateur du dossier", deBeta().length === 2 && deDelta().length === 1);
    ok("cabinet : pas de lien secret, il a son compte", !/portail/.test(deBeta()[0].texte) && deBeta()[0].texte.includes(`/cabinet/dossiers/${c[0]}/repondre`));
    ok("J+5 à 9 h", prochaine(qc[0]) === "2027-03-24 09:00", prochaine(qc[0]));
    placer("2027-03-24 09:07");
    await battre();
    ok("deux formalités, une seule relance par personne", deBeta().length === 3 && deDelta().length === 2, `${deBeta().length} ${deDelta().length}`);
    ok("aucun mélange entre cabinets", deBeta()[2].texte.includes(c[0]) && deBeta()[2].texte.includes(c[1]) && !deBeta()[2].texte.includes(c[2]) && !deDelta()[1].texte.includes(c[0]));
    await beta.client.rpc("renseigner", {}).then(() => null, () => null);
    ok("collaborateur d'un autre cabinet refusé", refuse(await beta.client.rpc("designer_collaborateur", { p_dossier_id: c[0], p_user_id: delta.id })) && refuse(await lea.client.rpc("designer_collaborateur", { p_dossier_id: c[0], p_user_id: delta.id })));
    // 23 h : Pâques. Vendredi 26 mars + 3 jours tombe le lundi férié 29 mars 2027.
    placer("2027-03-26 11:00");
    const d8 = await ouvrir(alice, cabinets.alice, "paques@exemple.fr");
    const q8 = await demander(d8);
    await calme();
    ok("lundi de Pâques : relance au mardi 9 h", prochaine(q8) === "2027-03-30 09:00", prochaine(q8));

    // 11. Pauses, réponse par e-mail, réglages.
    const pause = (dossier, demande, p) => lea.client.rpc("suspendre_relances", { p_dossier_id: dossier, p_demande_id: demande, p_pause: p });
    await pause(d8, q8, true);
    placer("2027-03-31 10:00");
    await battre();
    ok("demande en pause : aucune relance", vers("paques@exemple.fr").length === 1 && etat(q8) === "pause|demande|0");
    await pause(d8, q8, false);
    await battre();
    ok("reprise : une relance, pas un rattrapage en rafale", vers("paques@exemple.fr").length === 2 && prochaine(q8) >= "2027-04-02", prochaine(q8));
    await pause(d8, null, true);
    ok("dossier en pause", etat(q8) === "pause|dossier|1", etat(q8));
    await pause(d8, null, false);
    ok("cabinet : ne règle pas les relances", refuse(await alice.client.rpc("suspendre_relances", { p_dossier_id: d8, p_demande_id: null, p_pause: true })) && refuse(await alice.client.rpc("regler_relances", { p_client: [1], p_cabinet: [1] })));
    await courrier.evenements([depuis("reponse_automatique", idEnvoi(q8))]);
    ok("réponse automatique d'absence : relances gardées", etat(q8).startsWith("active"));
    await lea.client.rpc("noter_reponse_email", { p_demande_id: q8 });
    ok("a répondu par e-mail : relances suspendues, équipe alertée", etat(q8).startsWith("pause|reponse_email") && alertes(d8) === "reponse_email");
    await pause(d8, q8, false);
    ok("reprise : alerte levée", etat(q8).startsWith("active") && alertes(d8) === "");
    ok("délais invalides refusés", refuse(await lea.client.rpc("regler_relances", { p_client: [7, 3], p_cabinet: [5] })) && refuse(await lea.client.rpc("regler_relances", { p_client: [], p_cabinet: [5] })));
    await lea.client.rpc("regler_relances", { p_client: [3, 10, 20], p_cabinet: [5] });
    ok("nouveaux délais appliqués aux relances en cours", prochaine(q8) === "2027-04-05 11:00", prochaine(q8));

    // 12. Interrupteur général.
    placer("2027-04-06 10:00");
    ok("l'équipe suspend tout", !refuse(await lea.client.rpc("regler_courrier", { p_mode: "suspendu" })) && sql("select count(*) from cron.job where jobname like 'courrier-%'") === "0");
    const avant = messages.length;
    const d9 = await ouvrir(alice, cabinets.alice, "suspendu@exemple.fr");
    const q9 = await demander(d9);
    await battre();
    await courrier.reveiller();
    await calme();
    ok("suspendu : rien ne part, la demande est gardée", messages.length === avant && envoi(q9) === "preparee");
    ok("l'équipe reprend", !refuse(await lea.client.rpc("regler_courrier", { p_mode: "actif" })));
    await calme();
    ok("reprise : l'envoi en attente part", vers("suspendu@exemple.fr").length === 1);
    await lea.client.rpc("regler_courrier", { p_mode: "suspendu" });
    const d10 = await ouvrir(alice, cabinets.alice, "vieux@exemple.fr");
    const q10 = await demander(d10);
    sql(`update public.communications set preparee_le = preparee_le - interval '5 days' where id = '${idEnvoi(q10)}'`);
    sql("update public.communications set preparee_le = interne.horloge() - interval '5 days' where etat = 'preparee'");
    await lea.client.rpc("regler_courrier", { p_mode: "actif" });
    await calme();
    ok("longue suspension : l'équipe confirme avant tout envoi", vers("vieux@exemple.fr").length === 0 && alertes(d10) === "envoi_impossible", alertes(d10));
    const deux = await Promise.all([1, 2, 3].map(() => lea.client.rpc("renvoyer_demandes", { p_dossier_id: d10, p_destinataire: "client" })));
    await calme();
    ok("renvoi, triple clic : un seul e-mail", vers("vieux@exemple.fr").length === 1 && deux.filter(({ data }) => data === true).length === 1, vers("vieux@exemple.fr").length);

    // 12 bis. La fin : un seul e-mail, au cabinet, sans aucun document joint.
    const signe = (operation, contenu) => {
      const p_ordre = JSON.stringify({ ...contenu, operation, utilisateur: lea.id, emis_le: Math.floor(Date.now() / 1000) });
      return { p_ordre, p_signature: createHmac("sha256", CLE).update(p_ordre).digest("hex") };
    };
    const finir = async (dossier) => {
      const chemin = `${cabinets.delta}/${dossier}/${randomUUID()}-kbis.pdf`;
      const mis = await delta.client.storage.from("documents").upload(chemin, new Blob(["%PDF-1.4 x"], { type: "application/pdf" }), { contentType: "application/pdf" });
      if (mis.error) throw mis.error;
      const { data: piece, error } = await delta.client.from("documents").insert({ dossier_id: dossier, cabinet_id: cabinets.delta, storage_path: chemin, original_filename: "kbis.pdf", uploaded_by: delta.id }).select("id").single();
      if (error) throw error;
      sql(`insert into public.depots (id, dossier_id, cabinet_id, reference, depose_le, etat, decide_le) values (gen_random_uuid(), '${dossier}', '${cabinets.delta}', 'ESSAI-1', current_date, 'accepte', current_date)`);
      return () => lea.client.rpc("cloturer_dossier", signe("cloturer", { dossier_id: dossier, documents: [piece.id], revision: Number(sql(`select revision from public.suivi_dossiers where dossier_id = '${dossier}'`)) }));
    };
    const DELTA = "test.cabinet.delta@legalgo-test.local";
    const annonces = () => vers(DELTA).filter(({ sujet }) => sujet.includes("terminée"));
    const etatFin = (dossier) => sql(`select string_agg(etat || coalesce(':' || motif, ''), ',' order by preparee_le) from public.communications where dossier_id = '${dossier}' and genre = 'fin'`);
    const d11 = await ouvrir(delta, cabinets.delta, "fini@exemple.fr");
    const clore = await finir(d11);
    const closes = await Promise.all([clore(), clore(), clore()]);
    await calme();
    ok("clôture, triple clic : un seul e-mail au cabinet", closes.some(({ error }) => !error) && annonces().length === 1 && etatFin(d11) === "envoyee", `${JSON.stringify(closes.map(({ error }) => error?.message))} ${annonces().length} ${etatFin(d11)}`);
    ok("il mène au dossier, sans lien client ni pièce jointe", annonces()[0].texte.includes(`${BASE}/cabinet/dossiers/${d11}`) && !/portail/.test(annonces()[0].texte) && !annonces()[0].pieces, annonces()[0].texte);
    ok("le client ne reçoit rien", vers("fini@exemple.fr").length === 0);
    ok("journal : la fin est tracée", sql(`select count(*) from public.dossier_events where dossier_id = '${d11}' and message_human = 'E-mail de fin envoyé au cabinet.'`) === "1");
    await courrier.evenements([depuis("refusee", sql(`select id from public.communications where dossier_id = '${d11}'`))]);
    ok("refusé par la messagerie : l'équipe le voit", (await lea.client.from("communications").select("etat").eq("dossier_id", d11).single()).data.etat === "echec");
    await lea.client.rpc("regler_courrier", { p_mode: "suspendu" });
    const d12 = await ouvrir(delta, cabinets.delta, "rouvert@exemple.fr");
    const { error: refusClore } = await (await finir(d12))();
    ok("envois suspendus : l'annonce attend", !refusClore && etatFin(d12) === "preparee", refusClore?.message ?? etatFin(d12));
    await lea.client.rpc("rouvrir_dossier", { p_dossier_id: d12, p_motif: "Pièce manquante." });
    await lea.client.rpc("regler_courrier", { p_mode: "actif" });
    await calme();
    ok("dossier rouvert avant l'envoi : rien ne part", annonces().length === 1 && etatFin(d12) === "annulee:dossier_rouvert", etatFin(d12));

    // 13. Demande annulée, dossier supprimé, cloisonnement.
    await lea.client.rpc("annuler_demande", { p_id: q10 }).then(({ error }) => error && lea.client.rpc("annuler_demande", { p_demande_id: q10 }));
    ok("demande annulée : relances terminées", etat(q10).startsWith("terminee"), etat(q10));
    const tables = ["communications", "communication_demandes", "relances"];
    const vues = await Promise.all(tables.map((t) => alice.client.from(t).select("*").limit(5)));
    const autres = await Promise.all(tables.map((t) => beta.client.from(t).select("*").limit(5)));
    ok("cabinet : aucune table des envois", autres.every(({ data }) => (data ?? []).length === 0));
    ok("supervision : elle les lit", vues.every(({ data }) => (data ?? []).length > 0));
    const vuCabinet = (await alice.client.rpc("courriers_du_dossier", { p_dossier_id: d6 })).data;
    ok("cabinet : dates utiles, sans adresse ni motif technique", vuCabinet?.length === 1 && vuCabinet[0].adresse === null && vuCabinet[0].motif === null);
    ok("cabinet : rien des dossiers des autres", (await beta.client.rpc("courriers_du_dossier", { p_dossier_id: d6 })).data?.length === 0 && (await beta.client.from("alertes_courrier").select("*").eq("dossier_id", d7)).data.length === 0);
    ok("aucune écriture directe", refuse(await lea.client.from("relances").update({ etat: "pause" }).eq("demande_id", q8)) && refuse(await lea.client.from("reglages_courrier").update({ mode: "manuel" }).eq("id", true)));
    ok("journal : aucune adresse e-mail du client dans les événements d'envoi", sql("select count(*) from public.dossier_events where event_type in ('courriel_envoye', 'relance_envoyee', 'courriel_echec', 'courriel_remis', 'courriel_incertain', 'adresse_client_corrigee') and (message_human || coalesce(detail::text, '')) like '%@%'") === "0");
    ok("aucun message envoyé deux fois", new Set(messages.map(({ id }) => id)).size === messages.length);
    ok("retour au manuel : tout s'arrête", !refuse(await alice.client.rpc("regler_courrier", { p_mode: "manuel" })) && sql("select count(*) from public.relances where etat in ('active', 'attente', 'pause')") === "0");
  } finally {
    await courrier.fermer();
  }
  process.exit(rates > 0 ? 1 : 0);
})().catch((erreur) => {
  console.log(`FATAL ${erreur.stack ?? JSON.stringify(erreur)}`);
  process.exit(1);
});
