// Base des essais : une copie locale de Supabase, jamais le projet en ligne.
import { execFileSync } from "node:child_process";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import secondCode from "./second-code.cjs";

export const CONTENEUR = "supabase_db_legalgo-essais";
export const SIGNATURE = "cle-locale-des-essais";
export const COMPTES = [
  { email: "test.cabinet.alpha@legalgo-test.local", nom: "Alice Alpha", cabinet: "Cabinet Alpha Test", admin: true },
  { email: "test.equipe.lea@legalgo-test.local", nom: "Léa Morel" },
  { email: "test.cabinet.beta@legalgo-test.local", nom: "Test Beta", cabinet: "Cabinet Beta Test" },
  { email: "test.cabinet.gamma@legalgo-test.local", nom: "Test Gamma", cabinet: "Cabinet Gamma Test" },
  { email: "test.cabinet.delta@legalgo-test.local", nom: "Test Delta", cabinet: "Cabinet Delta Test" },
  { email: "test.cabinet.epsilon@legalgo-test.local", nom: "Claire Lumière", cabinet: "Cabinet Lumière" },
];

/** Refuse toute adresse qui ne serait pas cette machine. */
export function exigerLocale(adresse) {
  const { hostname } = new URL(adresse);
  if (!["127.0.0.1", "localhost"].includes(hostname)) {
    throw new Error(`Essais refusés : ${hostname} n'est pas la base locale.`);
  }
  return adresse;
}

export function sql(requete) {
  return execFileSync(
    "docker",
    ["exec", "-i", CONTENEUR, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt"],
    {
      input: requete,
      encoding: "utf8",
    },
  ).trim();
}

const texte = (valeur) => `'${valeur.replaceAll("'", "''")}'`;

export const connecter = async ({ url, cle }, email, motDePasse) => {
  const client = createClient(exigerLocale(url), cle, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password: motDePasse });
  if (error) throw error;
  await secondCode.donnerCode(client, motDePasse);
  return { client, id: data.user.id };
};

/** Ouvre les comptes manquants par le vrai parcours : une invitation, puis une inscription. */
export async function preparerComptes({ url, cle }, motDePasse) {
  exigerLocale(url);
  const connus = new Set(sql("select email from auth.users").split("\n"));
  // Le premier compte n'a personne pour l'inviter : cette ligne sans mot de passe joue ce rôle.
  if (!connus.has("origine@legalgo-test.local")) {
    sql(`set session_replication_role = replica;
      insert into auth.users (id, email) values (gen_random_uuid(), 'origine@legalgo-test.local');`);
  }
  for (const { email, nom, cabinet, admin } of COMPTES) {
    if (connus.has(email)) {
      sql(
        `update auth.users set encrypted_password = extensions.crypt(${texte(motDePasse)}, extensions.gen_salt('bf')) where email = ${texte(email)}`,
      );
      continue;
    }
    const jeton = randomBytes(32).toString("hex");
    sql(`delete from public.invitations where email = ${texte(email)} and acceptee_le is null;
      insert into public.invitations (type, email, empreinte, cabinet_nom, invite_par, expire_le)
      select ${cabinet ? "'cabinet'" : "'equipe'"}, ${texte(email)}, '${createHash("sha256").update(jeton).digest("hex")}',
        ${cabinet ? texte(cabinet) : "null"}, id, now() + interval '1 day'
      from auth.users where email = 'origine@legalgo-test.local'`);
    const { error } = await createClient(url, cle, { auth: { persistSession: false } }).auth.signUp({
      email,
      password: motDePasse,
      options: { data: { invitation: jeton, full_name: nom } },
    });
    if (error) throw new Error(`Compte ${email} : ${error.message}`);
    if (admin)
      sql(`insert into public.platform_admins (user_id) select id from auth.users where email = ${texte(email)}`);
  }
  // Le téléphone de l'équipe et de l'administration, remis à neuf comme le mot de passe. La suite « second-code » essaie la vraie installation.
  const internes = COMPTES.filter(({ cabinet, admin }) => admin || !cabinet).map(({ email }) => texte(email));
  sql(`delete from auth.mfa_factors where user_id in (select id from auth.users where email in (${internes}));
    insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
    select gen_random_uuid(), id, 'Téléphone', 'totp', 'verified', now(), now(), '${secondCode.cleDe(motDePasse)}'
    from auth.users where email in (${internes})`);
  // L'interlocutrice du Cabinet Lumière reçoit ses dossiers, comme en ligne.
  sql(
    `update public.cabinets set interlocuteur = (select user_id from public.equipe_legalgo limit 1) where name = 'Cabinet Lumière'`,
  );
}

/** Un dossier avec un document lu dans quatre cabinets : le point de départ commun des suites. */
export async function semer({ url, cle }, motDePasse) {
  const dossiers = {};
  for (const nom of ["alpha", "gamma", "delta", "epsilon"]) {
    const { client, id: utilisateur } = await connecter(
      { url, cle },
      `test.cabinet.${nom}@legalgo-test.local`,
      motDePasse,
    );
    const reussi = ({ data, error }) => {
      if (error) throw error;
      return data;
    };
    const signer = (operation, contenu) => {
      const p_ordre = JSON.stringify({ ...contenu, operation, utilisateur, emis_le: Math.floor(Date.now() / 1000) });
      return { p_ordre, p_signature: createHmac("sha256", SIGNATURE).update(p_ordre).digest("hex") };
    };
    const { cabinet_id } = reussi(await client.from("cabinet_members").select("cabinet_id").eq("user_id", utilisateur).single());
    const id = randomUUID();
    const chemin = `${cabinet_id}/${id}/${randomUUID()}-A-depot.natif.pdf`;
    const pdf = readFileSync(new URL("./pieces/A-depot.natif.pdf", import.meta.url));
    reussi(
      await client.from("dossiers").insert({
        id,
        cabinet_id,
        formality_type: "creation_sasu",
        client_full_name: "Camille Durantin",
        client_email: "client@exemple.fr",
        created_by: utilisateur,
        contact_autorise: true,
      }),
    );
    reussi(await client.storage.from("documents").upload(chemin, pdf, { contentType: "application/pdf" }));
    const document = reussi(
      await client
        .from("documents")
        .insert({
          dossier_id: id,
          cabinet_id,
          storage_path: chemin,
          original_filename: "A-depot.natif.pdf",
          uploaded_by: utilisateur,
        })
        .select("id")
        .single(),
    );
    const essai = reussi(
      await client.rpc("start_document_analysis", signer("reserver", { document_id: document.id, moteur: "essai" })),
    );
    reussi(
      await client.rpc(
        "finish_document_analysis",
        signer("terminer", {
          document_id: document.id,
          essai,
          resultat: {},
          erreur: null,
          rejouable: false,
          message: "Lecture semée.",
          detail: { moteur: "essai" },
        }),
      ),
    );
    dossiers[nom] = id;
  }
  return dossiers;
}

/** Supprime tout ce que les essais ont créé, puis vérifie qu'il ne reste rien. */
export async function nettoyer({ url, cle }, motDePasse) {
  exigerLocale(url);
  const avant = Number(sql("select count(*) from public.dossiers"));
  const journal = () =>
    sql("select md5(string_agg(md5(e::text), '' order by id)) from public.dossier_events e where event_type <> 'dossier_supprime'");
  const empreinte = journal();
  sql("delete from public.dossiers");
  // Le répertoire des cabinets d'essai : fiches, liens, notes et échéances partent avec elles.
  sql("delete from public.clients; delete from public.societes; delete from public.fiches_distinctes");
  if (journal() !== empreinte) throw new Error("Le journal d'audit a changé pendant le nettoyage.");
  const chemins = sql("select name from storage.objects where bucket_id = 'documents'").split("\n").filter(Boolean);
  if (chemins.length > 0) {
    const { client } = await connecter({ url, cle }, "test.equipe.lea@legalgo-test.local", motDePasse);
    for (let i = 0; i < chemins.length; i += 100) {
      const { error } = await client.storage.from("documents").remove(chemins.slice(i, i + 100));
      if (error) throw error;
    }
  }
  const reste = sql(`select (select count(*) from public.dossiers) + (select count(*) from public.documents)
    + (select count(*) from public.demandes) + (select count(*) from public.informations)
    + (select count(*) from public.verifications) + (select count(*) from public.suivi_dossiers)
    + (select count(*) from public.clients) + (select count(*) from public.societes) + (select count(*) from public.clients_societes)
    + (select count(*) from public.notes_cabinet) + (select count(*) from public.echeances) + (select count(*) from public.fiches_distinctes)
    + (select count(*) from storage.objects)`);
  if (reste !== "0") throw new Error(`Nettoyage incomplet : ${reste} éléments restants.`);
  return { dossiers: avant, fichiers: chemins.length };
}
