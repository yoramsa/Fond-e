"use client";

import Link from "@/components/ui/lien";
import { useRef, useState, type FormEvent } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import styles from "@/components/ui/formulaire.module.css";
import { ChampCode } from "@/components/ui/champ-code";
import { Icone } from "@/components/ui/icone";
import { direRefusDuCode } from "@/lib/auth/second-facteur";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";

const MINIMUM = 12;

/**
 * Le jeton est après le « # » : le navigateur ne l'envoie donc à aucun serveur en ouvrant la page.
 * Le mot de passe va directement à Supabase, qui vérifie le jeton et ne l'accepte qu'une fois.
 */
export function MotDePasseForm() {
  // Le jeton ne sert qu'une fois : après un mot de passe refusé, on garde l'accès déjà ouvert.
  const ouvert = useRef<{ jeton: string; client: SupabaseClient } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [perime, setPerime] = useState(false);
  // Compte de l'équipe ou de l'administration : Supabase exige aussi le code du téléphone.
  const [codeExige, setCodeExige] = useState(false);
  const [compte, setCompte] = useState<string | null>(null);

  const enregistrer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const champs = new FormData(event.currentTarget);
    const password = String(champs.get("password") ?? "");
    if (password.length < MINIMUM) return setErreur(`Choisissez au moins ${MINIMUM} caractères.`);
    if (password !== champs.get("confirmation")) return setErreur("Les deux mots de passe sont différents.");
    setErreur(null);
    setPerime(false);
    setEnvoi(true);
    try {
      const jeton = window.location.hash.slice(1);
      if (ouvert.current?.jeton !== jeton) {
        const client = createClient(supabaseUrl(), supabasePublishableKey(), {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        });
        const { error } = await client.auth.verifyOtp({ type: "recovery", token_hash: jeton });
        if (error) {
          setPerime(true);
          return setErreur(error.status && error.status < 500 ? "Ce lien a déjà servi ou a expiré. Demandez-en un nouveau." : "Connexion impossible. Réessayez.");
        }
        ouvert.current = { jeton, client };
      }
      const { auth } = ouvert.current!.client;
      const { data: telephones } = await auth.mfa.listFactors();
      const { data: niveau } = await auth.mfa.getAuthenticatorAssuranceLevel();
      if (telephones?.totp[0] && niveau?.currentLevel !== "aal2") {
        if (!codeExige) return setCodeExige(true);
        const code = String(champs.get("code") ?? "");
        if (code.length !== 6) return setErreur("Le code comporte 6 chiffres.");
        const { error } = await auth.mfa.challengeAndVerify({ factorId: telephones.totp[0].id, code });
        if (error) return setErreur(direRefusDuCode(error));
      }
      const { data, error } = await auth.updateUser({ password });
      if (error) {
        return setErreur(
          error.code === "weak_password"
            ? "Mot de passe trop simple ou déjà connu. Choisissez-en un autre."
            : error.code === "same_password"
              ? "C'est déjà le mot de passe actuel. Choisissez-en un autre."
              : "Le mot de passe n'a pas été enregistré. Réessayez sans fermer cette page."
        );
      }
      // Ferme aussi les accès ouverts avec l'ancien mot de passe.
      await auth.signOut();
      window.history.replaceState(null, "", window.location.pathname);
      setCompte(data.user.email ?? "");
    } catch {
      setErreur("Connexion impossible. Réessayez sans fermer cette page.");
    } finally {
      setEnvoi(false);
    }
  };

  if (compte !== null) {
    return (
      <>
        <p role="status">C&apos;est enregistré pour {compte}.</p>
        <Link href="/connexion" className="btn btn1">
          Se connecter
        </Link>
      </>
    );
  }
  return (
    <form method="post" onSubmit={enregistrer} className={styles.form}>
      <div>
        <label className="etiquette" htmlFor="password">
          Choisissez un mot de passe
        </label>
        <input id="password" name="password" type="password" className="champ" required minLength={MINIMUM} autoComplete="new-password" placeholder={`${MINIMUM} caractères minimum`} />
      </div>
      <div>
        <label className="etiquette" htmlFor="confirmation">
          Écrivez-le une seconde fois
        </label>
        <input id="confirmation" name="confirmation" type="password" className="champ" required autoComplete="new-password" />
      </div>
      {codeExige ? (
        <>
          <p role="status">Votre compte est protégé par votre téléphone. Saisissez aussi le code de votre application.</p>
          <ChampCode libelle="Code à 6 chiffres" erreur={erreur !== null} />
        </>
      ) : null}
      {erreur ? (
        <p role="alert" className="erreur">
          <Icone nom="warning-circle" />
          <span>
            {erreur}{" "}
            {perime ? (
              <Link href="/mot-de-passe/oublie" className="lien">
                Demander un lien
              </Link>
            ) : null}
          </span>
        </p>
      ) : null}
      <button type="submit" disabled={envoi} aria-busy={envoi} className="btn btn1">
        {envoi ? "Enregistrement" : "Enregistrer"}
      </button>
    </form>
  );
}
