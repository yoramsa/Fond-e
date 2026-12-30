"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import styles from "@/components/ui/formulaire.module.css";
import { Icone } from "@/components/ui/icone";
import { pluriel } from "@/lib/format";
import type { SuiviCode } from "@/lib/portail";
import { demanderCodeAction, suivreCodeAction, verifierCodeAction } from "./actions";

const duree = (secondes: number) => (secondes < 100 ? pluriel(secondes, "seconde", "secondes") : secondes < 5400 ? pluriel(Math.ceil(secondes / 60), "minute", "minutes") : pluriel(Math.ceil(secondes / 3600), "heure", "heures"));

/** Avant d'ouvrir le dossier : un code reçu à l'adresse du client. Rien ne part tant qu'il ne l'a pas demandé. */
export function CodeRecu({ acces, adresse, ...depart }: { acces: string; adresse: string } & SuiviCode) {
  const router = useRouter();
  const champ = useRef<HTMLInputElement>(null);
  const [attendu, setAttendu] = useState(depart.attendu);
  const [fin, setFin] = useState({ secondes: depart.attente });
  const [envois, setEnvois] = useState(0);
  const [reste, setReste] = useState(depart.attente);
  const [code, setCode] = useState("");
  const [renvoye, setRenvoye] = useState(false);
  const [erreur, setErreur] = useState<string | null>(depart.echec ? "Le code n'a pas pu être envoyé. Réessayez." : null);
  const [enCours, setEnCours] = useState<"demande" | "verification" | null>(null);
  const [ouverture, ouvrir] = useTransition();
  const occupe = enCours !== null || ouverture;

  // L'heure du téléphone peut être fausse : seule la durée donnée par le serveur compte.
  useEffect(() => {
    if (fin.secondes <= 0) return;
    const debut = performance.now();
    const minuteur = setInterval(() => {
      const secondes = Math.max(0, Math.ceil(fin.secondes - (performance.now() - debut) / 1000));
      setReste(secondes);
      if (secondes === 0) clearInterval(minuteur);
    }, 1000);
    return () => clearInterval(minuteur);
  }, [fin]);

  const patienter = (secondes: number) => {
    setReste(secondes);
    setFin({ secondes });
  };

  // L'e-mail part après la réponse : une seule vérification, pour ne pas faire attendre un code refusé.
  useEffect(() => {
    if (envois === 0) return;
    const minuteur = setTimeout(async () => {
      const suivi = await suivreCodeAction(acces).catch(() => null);
      if (!suivi?.echec) return;
      setAttendu(false);
      setErreur("Le code n'a pas pu être envoyé. Réessayez, ou contactez votre cabinet.");
      setReste(suivi.attente);
      setFin({ secondes: suivi.attente });
    }, 8000);
    return () => clearTimeout(minuteur);
  }, [envois, acces]);

  async function demander() {
    if (occupe) return;
    setEnCours("demande");
    setErreur(null);
    const reponse = await demanderCodeAction(acces).catch(() => ({ resultat: "erreur" as const }));
    setEnCours(null);
    if (reponse.resultat === "ouvert" || reponse.resultat === "ferme") return ouvrir(() => router.refresh());
    if (!("attente" in reponse)) {
      return setErreur(
        reponse.resultat === "indisponible"
          ? "L'envoi de codes est arrêté pour le moment. Réessayez plus tard ou contactez votre cabinet."
          : "Le code n'a pas pu être demandé. Vérifiez votre connexion et réessayez."
      );
    }
    patienter(reponse.attente);
    if (reponse.resultat === "attendre") {
      setAttendu(reponse.attendu);
      if (!reponse.attendu) setErreur(`Plusieurs codes ont déjà été demandés. Réessayez dans ${duree(reponse.attente)}.`);
      return;
    }
    setRenvoye(attendu);
    setAttendu(true);
    setEnvois((n) => n + 1);
    setCode("");
    requestAnimationFrame(() => champ.current?.focus());
  }

  async function verifier(event: React.FormEvent) {
    event.preventDefault();
    if (occupe) return;
    if (code.length !== 6) {
      setErreur("Le code comporte 6 chiffres.");
      champ.current?.focus();
      return;
    }
    setEnCours("verification");
    setErreur(null);
    const reponse = await verifierCodeAction(acces, code).catch(() => ({ resultat: "erreur" as const }));
    setEnCours(null);
    if (reponse.resultat === "ouvert" || reponse.resultat === "ferme") return ouvrir(() => router.refresh());
    setRenvoye(false);
    if (reponse.resultat === "expire") {
      setAttendu(false);
      setCode("");
      return setErreur("Ce code ne fonctionne plus. Demandez-en un nouveau.");
    }
    setErreur(
      reponse.resultat === "faux"
        ? `Ce code n'est pas le bon. Prenez celui du dernier e-mail reçu. Il vous reste ${pluriel(reponse.reste, "essai", "essais")}.`
        : "Le code n'a pas pu être vérifié. Vérifiez votre connexion et réessayez."
    );
    champ.current?.select();
  }

  const alerte = erreur ? (
    <p className="erreur" role="alert">
      <Icone nom="warning-circle" />
      {erreur}
    </p>
  ) : null;

  if (!attendu) {
    return (
      <>
        <p>
          Pour protéger votre dossier, nous envoyons un code à votre adresse <b>{adresse}</b>.
        </p>
        {alerte}
        <button type="button" className="btn btn1" disabled={occupe || reste > 0} aria-busy={occupe} onClick={() => void demander()}>
          {reste > 0 ? `Nouveau code dans ${duree(reste)}` : erreur ? "Recevoir un nouveau code" : "Recevoir mon code"}
        </button>
      </>
    );
  }
  return (
    <>
      <p role="status">
        Nous vous envoyons {renvoye ? "un nouveau code" : "un code"} à <b>{adresse}</b>. Il est valable 15 minutes.
      </p>
      <form className={styles.form} onSubmit={(event) => void verifier(event)} noValidate>
        <div>
          <label className="etiquette" htmlFor="code">
            Code à 6 chiffres
          </label>
          <input
            ref={champ}
            id="code"
            className="champ"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            aria-invalid={erreur !== null}
            // Pas de maxLength : il couperait « 123 456 » collé depuis l'e-mail avant que l'espace soit retiré.
            onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
          />
        </div>
        {alerte}
        <button type="submit" className="btn btn1" disabled={occupe} aria-busy={enCours === "verification" || ouverture}>
          Ouvrir ma formalité
        </button>
      </form>
      <p>Rien reçu ? Regardez dans vos courriers indésirables.</p>
      <button type="button" className="lien" disabled={occupe || reste > 0} aria-busy={enCours === "demande"} onClick={() => void demander()}>
        {reste > 0 ? `Renvoyer un code dans ${duree(reste)}` : "Renvoyer un code"}
      </button>
    </>
  );
}
