"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { doublonsAction, enregistrerClientAction, enregistrerSocieteAction } from "@/app/cabinet/actions";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import type { DoublonClient, FicheClient, FicheSociete } from "@/lib/repertoire";
import styles from "./fiche.module.css";

type Champ = { nom: string; label: string; type?: string; max: number; requis?: boolean; aide?: string };
const CLIENT = (morale: boolean): Champ[] => [
  { nom: "nom", label: morale ? "Nom de la société ou de l'association" : "Prénom et nom", max: 200, requis: true },
  ...(morale ? [{ nom: "interlocuteur", label: "Personne à contacter", max: 200 }] : []),
  { nom: "email", label: "E-mail", type: "email", max: 254 },
  { nom: "telephone", label: "Téléphone", type: "tel", max: 40 },
  { nom: "adresse", label: "Adresse", max: 400 },
];
const SOCIETE: Champ[] = [
  { nom: "denomination", label: "Nom de la société", max: 200, requis: true },
  { nom: "forme", label: "Forme", max: 80, aide: "SAS, SARL, SCI…" },
  { nom: "siren", label: "SIREN", max: 20, aide: "9 chiffres" },
  { nom: "siege", label: "Siège", max: 400 },
  { nom: "capital", label: "Capital", max: 60 },
];

/** Une seule saisie pour créer ou modifier une fiche. L'identifiant est choisi ici : un envoi répété ne crée pas deux fiches. */
export function FormulaireFiche(
  props: { retour: Route } & ({ genre: "client"; fiche?: FicheClient } | { genre: "societe"; fiche?: FicheSociete; client?: { id: string; nom: string } })
) {
  const { genre, fiche, retour } = props;
  const router = useRouter();
  const identifiant = useRef<string>(undefined);
  const [morale, setMorale] = useState(genre === "client" && props.fiche?.nature === "morale");
  const [doublons, setDoublons] = useState<DoublonClient[]>([]);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const client = genre === "client";
  const valeurs = (fiche ?? {}) as Record<string, string | null | undefined>;

  async function enregistrer(formulaire: HTMLFormElement, confirme: boolean) {
    if (envoi) return;
    const champs = Object.fromEntries(new FormData(formulaire)) as Record<string, string>;
    setEnvoi(true);
    setErreur(null);
    try {
      if (client && !fiche && !confirme) {
        const trouves = await doublonsAction(champs.nom ?? "", champs.email ?? "");
        if (trouves.length > 0) {
          setDoublons(trouves);
          setEnvoi(false);
          return;
        }
      }
      const id = fiche?.id ?? (identifiant.current ??= crypto.randomUUID());
      const version = fiche?.updated_at ?? null;
      const resultat = client
        ? await enregistrerClientAction(id, version, { ...champs, nature: morale ? "morale" : "personne" })
        : await enregistrerSocieteAction(id, version, champs, ("client" in props && props.client?.id) || null);
      if (resultat.success) {
        router.push(`/cabinet/${client ? "clients" : "societes"}/${id}`);
        return;
      }
      setErreur(resultat.error);
    } catch {
      setErreur("Connexion interrompue. Votre saisie est conservée : réessayez.");
    }
    setEnvoi(false);
  }

  return (
    <div className={styles.formulaire}>
      <Link href={retour} className={styles.retour}>
        <Icone nom="arrow-left" />
        Retour
      </Link>
      <h1>{fiche ? "Modifier la fiche" : client ? "Ajouter un client" : "Ajouter une société"}</h1>
      {"client" in props && props.client ? <p className="doux">Cette société sera liée à {props.client.nom}.</p> : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void enregistrer(event.currentTarget, doublons.length > 0);
        }}
      >
        {client ? (
          <label>
            <span className="etiquette">Ce client est</span>
            <select className="champ" value={morale ? "morale" : "personne"} onChange={(event) => setMorale(event.target.value === "morale")}>
              <option value="personne">Une personne</option>
              <option value="morale">Une société ou une association</option>
            </select>
          </label>
        ) : null}
        {(client ? CLIENT(morale) : SOCIETE).map(({ nom, label, type = "text", max, requis, aide }) => (
          <label key={nom}>
            <span className="etiquette">
              {label} {requis ? null : <span>(facultatif)</span>}
            </span>
            <input
              name={nom}
              type={type}
              className="champ"
              maxLength={max}
              required={requis}
              placeholder={aide}
              autoComplete="off"
              defaultValue={valeurs[nom] ?? ""}
              onChange={() => {
                if (doublons.length > 0) setDoublons([]);
              }}
            />
          </label>
        ))}
        {doublons.length > 0 ? (
          <div className={styles.question} role="status">
            <h3>Vous suivez peut-être déjà ce client</h3>
            <ul>
              {doublons.map(({ id, nom, email, societes }) => (
                <li key={id}>
                  <Link href={`/cabinet/clients/${id}`}>
                    <b>{nom}</b>
                    <small>{[email, societes].filter(Boolean).join(", ")}</small>
                  </Link>
                </li>
              ))}
            </ul>
            <p>Ouvrez sa fiche, ou créez-en une autre s&apos;il s&apos;agit de quelqu&apos;un d&apos;autre.</p>
          </div>
        ) : null}
        {erreur ? (
          <p role="alert" className="erreur">
            <Icone nom="warning-circle" />
            {erreur}
          </p>
        ) : null}
        <div className={styles.pied}>
          <button type="submit" className="btn btn1" disabled={envoi} aria-busy={envoi}>
            {doublons.length > 0 ? "C'est quelqu'un d'autre, créer" : "Enregistrer"}
          </button>
        </div>
      </form>
    </div>
  );
}
