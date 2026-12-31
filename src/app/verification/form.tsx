"use client";

import { useActionState } from "react";
import { ChampCode } from "@/components/ui/champ-code";
import formulaire from "@/components/ui/formulaire.module.css";
import { Icone } from "@/components/ui/icone";
import { installerAction, verifierAction, type EtatInstallation } from "./actions";
import styles from "./verification.module.css";

const Erreur = ({ children }: { children: string | null }) =>
  children ? (
    <p className="erreur" role="alert">
      <Icone nom="warning-circle" />
      {children}
    </p>
  ) : null;

function Code({ next, telephone, libelle }: { next?: string; telephone?: string; libelle: string }) {
  const [etat, verifier, enCours] = useActionState(verifierAction, { erreur: null });
  return (
    <form action={verifier} className={formulaire.form}>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {telephone ? <input type="hidden" name="telephone" value={telephone} /> : null}
      <ChampCode libelle={libelle} erreur={etat.erreur !== null} />
      <Erreur>{etat.erreur}</Erreur>
      <button type="submit" className="btn btn1" disabled={enCours} aria-busy={enCours}>
        {enCours ? "Vérification" : "Continuer"}
      </button>
    </form>
  );
}

export function Saisir({ next }: { next?: string }) {
  return (
    <>
      <p>Ouvrez l&apos;application de codes de votre téléphone et saisissez celui de Légalgo.</p>
      <Code next={next} libelle="Code à 6 chiffres" />
      <p className="petit">Téléphone perdu ou changé ? Un administrateur de Légalgo peut débloquer votre compte.</p>
    </>
  );
}

export function Installer({ next }: { next?: string }) {
  const [{ installation, erreur }, commencer, enCours] = useActionState<EtatInstallation>(installerAction, { installation: null, erreur: null });
  if (!installation) {
    return (
      <>
        <p>
          Votre compte ouvre les dossiers des cabinets. En plus du mot de passe, il demande un code donné par votre téléphone.
        </p>
        <p>Installez d&apos;abord une application de codes : Google Authenticator, Microsoft Authenticator ou une autre. Elles sont gratuites.</p>
        <form action={commencer} className={formulaire.form}>
          <Erreur>{erreur}</Erreur>
          <button type="submit" className="btn btn1" disabled={enCours} aria-busy={enCours}>
            {enCours ? "Préparation" : "J'ai une application"}
          </button>
        </form>
      </>
    );
  }
  return (
    <>
      <p>Dans l&apos;application, ajoutez un compte et scannez ce dessin.</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- Dessin contenu dans la page : rien à optimiser. */}
      <img className={styles.dessin} src={installation.image} alt="Dessin à scanner avec l'application de codes" width={220} height={220} />
      <p>
        Vous êtes sur ce téléphone ?{" "}
        <a className="lien" href={installation.adresse}>
          Ouvrir l&apos;application
        </a>
        , ou recopiez cette clé :
      </p>
      <p className={styles.cle}>{installation.cle.replace(/(.{4})(?=.)/g, "$1 ")}</p>
      <Code next={next} telephone={installation.id} libelle="Code affiché par l'application" />
    </>
  );
}
