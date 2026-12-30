// Le courrier des essais : la vraie fonction d'envoi, reliée à un faux prestataire sur cette machine.
// Aucun e-mail ne peut sortir d'ici. L'horloge de la base peut être avancée, puis elle est remise.
import { execFileSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { simulateur } from "../supabase/functions/courrier/simulateur.ts";
import { resend } from "../supabase/functions/courrier/resend.ts";
import { traiter } from "../supabase/functions/courrier/traitement.ts";
import { CONTENEUR, exigerLocale, sql } from "./base.mjs";

const SECRET = "cle-locale-du-courrier";
const SECRET_EVENEMENTS = "cle-locale-des-evenements";
const SECRET_RESEND = `whsec_${Buffer.from("cle-locale-de-resend-pour-essais").toString("base64")}`;

const corps = async (demande) => {
  let texte = "";
  for await (const morceau of demande) texte += morceau;
  return texte;
};
const ecouter = (repondre) =>
  new Promise((resolve) => {
    const serveur = createServer(repondre);
    serveur.listen(0, "0.0.0.0", () => resolve({ serveur, port: serveur.address().port }));
  });

/** Remet la base des essais comme avant : mode manuel, file vide, horloge réelle, aucune tâche programmée. */
export function reposerCourrier() {
  sql(`create or replace function interne.horloge() returns timestamptz language sql stable set search_path = '' as $$ select now(); $$;
    drop table if exists interne.temps_essais;
    select cron.unschedule(jobid) from cron.job where jobname like 'courrier-%';
    delete from vault.secrets where name in ('legalgo_courrier', 'legalgo_courrier_url');
    update public.reglages_courrier set mode = 'manuel', essai = default, adresses_essai = default, plafond_jour = default, relances_client = default, relances_cabinet = default;
    truncate interne.mots_de_passe, public.communications, public.communication_demandes, public.relances, public.alertes_courrier, interne.evenements_courrier;
    truncate net._http_response, net.http_request_queue;`);
}

/** `prestataire: "resend"` : le vrai connecteur, face à un faux Resend sur cette machine. */
/** Clé locale du service d'identité : elle ne vaut que sur cette machine. */
const cleService = () =>
  JSON.parse(execFileSync("npx", ["--yes", "supabase@3.8.0", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, DO_NOT_TRACK: "1" } })).SERVICE_ROLE_KEY;

export async function ouvrirCourrier({ url, cle, site, prestataire = "simulateur", essai = false }) {
  exigerLocale(url);
  reposerCourrier();
  // Hors des essais du mode essai lui-même, toutes les adresses inventées sont permises.
  if (!essai) sql("update public.reglages_courrier set essai = false, plafond_jour = 10000");
  const vraiConnecteur = prestataire === "resend";
  const messages = [];
  /** Comment le faux prestataire traite une adresse. Par défaut : il accepte. */
  const comportements = new Map();
  const appels = [];
  const faux = await ecouter(async (demande, reponse) => {
    const recu = JSON.parse(await corps(demande));
    const courriel = vraiConnecteur ? { ...recu, id: demande.headers["idempotency-key"], destinataire: recu.to[0], sujet: recu.subject, texte: recu.text } : recu;
    const cleEnvoi = demande.headers["idempotency-key"];
    const connu = messages.find(({ id }) => id === cleEnvoi);
    const conduite = comportements.get(courriel.destinataire);
    appels.push({ id: cleEnvoi, destinataire: courriel.destinataire });
    if (vraiConnecteur && conduite?.statut) {
      return reponse.writeHead(conduite.statut, { "Content-Type": "application/json" }).end(JSON.stringify({ statusCode: conduite.statut, name: conduite.nom, message: conduite.message ?? "" }));
    }
    if (conduite === "invalide") return reponse.writeHead(400).end();
    if (conduite === "panne") return reponse.writeHead(503).end();
    if (!connu) messages.push({ ...courriel, reference: `sim-${randomUUID()}` });
    // Accepté, mais la réponse se perd : le cas qui crée d'habitude un doublon.
    if (conduite === "coupure") return demande.socket.destroy();
    if (conduite === "lent") await new Promise((resolve) => setTimeout(resolve, 1500));
    reponse.writeHead(200, { "Content-Type": "application/json" });
    const { reference } = messages.find(({ id }) => id === cleEnvoi);
    reponse.end(JSON.stringify(vraiConnecteur ? { id: reference } : { reference }));
  });

  const reglages = {
    base: url, clePublique: cle, cleService: cleService(), secret: SECRET, site, adresseExpediteur: "courrier@legalgo-test.local", repondreA: null,
    prestataire: vraiConnecteur
      ? resend({ cle: "cle-inventee", secretEvenements: SECRET_RESEND, adresse: `http://127.0.0.1:${faux.port}` })
      : simulateur(`http://127.0.0.1:${faux.port}`, SECRET_EVENEMENTS),
    autorisees: null,
  };
  const travaux = new Set();
  let reveils = 0;
  const fonction = await ecouter(async (demande, reponse) => {
    const requete = new Request(`http://127.0.0.1${demande.url}`, {
      method: demande.method, headers: demande.headers, ...(demande.method === "POST" && { body: await corps(demande) }),
    });
    const rendue = await traiter(requete, reglages, (travail) => {
      reveils += 1;
      travaux.add(travail);
      void travail.finally(() => travaux.delete(travail));
    });
    reponse.writeHead(rendue.status).end();
  });
  // La base est dans un conteneur : elle joint cette machine par sa passerelle.
  const passerelle = execFileSync("docker", ["inspect", CONTENEUR, "-f", "{{range .NetworkSettings.Networks}}{{.Gateway}}{{end}}"], { encoding: "utf8" }).trim();
  sql(`select vault.create_secret('${SECRET}', 'legalgo_courrier');
    select vault.create_secret('http://${passerelle}:${fonction.port}/courrier', 'legalgo_courrier_url');
    create table interne.temps_essais (decalage interval not null);
    insert into interne.temps_essais values ('0');
    create or replace function interne.horloge() returns timestamptz language sql stable security definer set search_path = '' as $$ select now() + decalage from interne.temps_essais; $$;`);

  const entetes = () => {
    const heure = String(Math.floor(Date.now() / 1000));
    return { "x-legalgo-heure": heure, "x-legalgo-signature": createHmac("sha256", SECRET).update(`reveil:${heure}`).digest("hex") };
  };
  const calme = async () => {
    // Le réveil de la base part après la validation : on lui laisse le temps d'arriver.
    for (let i = 0, tranquille = 0; i < 100 && tranquille < 4; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      const file = sql("select (select count(*) from net.http_request_queue) + (select count(*) from public.communications where etat = 'en_cours')");
      tranquille = file === "0" && travaux.size === 0 ? tranquille + 1 : 0;
      if (tranquille === 0) await Promise.all(travaux);
    }
  };
  return {
    messages, appels, comportements, reglages, calme,
    reveils: () => reveils,
    adresse: `http://127.0.0.1:${fonction.port}/courrier`,
    reveiller: (plus = {}) => fetch(`http://127.0.0.1:${fonction.port}/courrier/envoyer`, { method: "POST", headers: { ...entetes(), ...plus } }),
    /** Une date et une heure de Paris. `null` : l'heure réelle. */
    placer: (quand) => sql(`update interne.temps_essais set decalage = ${quand ? `(timestamp '${quand}' at time zone 'Europe/Paris') - now()` : "'0'"}`),
    battre: async () => {
      sql("select interne.battement()");
      await calme();
    },
    evenements: (liste, { heure = String(Math.floor(Date.now() / 1000)), secret = SECRET_EVENEMENTS } = {}) => {
      const texte = JSON.stringify(liste);
      return fetch(`http://127.0.0.1:${fonction.port}/courrier/evenements/simulateur`, {
        method: "POST",
        headers: { "x-simulateur-heure": heure, "x-simulateur-signature": createHmac("sha256", secret).update(`${heure}.${texte}`).digest("hex") },
        body: texte,
      });
    },
    /** Un appel de Resend, signé comme les siens. */
    evenementResend: (evenement, { id = `msg_${randomUUID()}`, heure = String(Math.floor(Date.now() / 1000)), secret = SECRET_RESEND } = {}) => {
      const texte = JSON.stringify(evenement);
      const signature = createHmac("sha256", Buffer.from(secret.slice(6), "base64")).update(`${id}.${heure}.${texte}`).digest("base64");
      return fetch(`http://127.0.0.1:${fonction.port}/courrier/evenements/resend`, {
        method: "POST", headers: { "svix-id": id, "svix-timestamp": heure, "svix-signature": `v1,${signature}` }, body: texte,
      });
    },
    async fermer() {
      await Promise.all(travaux);
      for (const { serveur } of [faux, fonction]) {
        serveur.closeAllConnections();
        serveur.close();
      }
      reposerCourrier();
    },
  };
}
