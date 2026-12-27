"use client";

import Link from "@/components/ui/lien";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { UploadZone } from "@/components/upload/upload-zone";
import { depotMembre, useUploads, type UploadItem } from "@/components/upload/use-uploads";
import choix from "@/components/ui/choix.module.css";
import { Icone } from "@/components/ui/icone";
import { chercherClientsAction, doublonsAction, type ClientTrouve } from "@/app/cabinet/actions";
import { insecable, pluriel, prenomDe } from "@/lib/format";
import type { DoublonClient, FicheClient } from "@/lib/repertoire";
import { createDossierAction } from "./actions";
import styles from "./form.module.css";

const CHAMPS = [
  { nom: "client_full_name", label: "Nom du client", type: "text", requis: true, max: 200 },
  { nom: "client_email", label: "Son e-mail", type: "email", requis: true, max: 254 },
  { nom: "company_name", label: "Nom de la société, si vous l'avez", type: "text", requis: false, max: 200 },
] as const;
type NomChamp = (typeof CHAMPS)[number]["nom"];

/** Trois écrans, puis un seul envoi. Rien n'est créé avant « Confier à Légalgo ». */
export function NouvelleFormalite({
  cabinetId,
  formalites,
  client,
}: {
  cabinetId: string;
  formalites: { code: string; label: string }[];
  /** Client dont la fiche a ouvert cette page. */
  client: Pick<FicheClient, "id" | "nom" | "email"> | null;
}) {
  const router = useRouter();
  const uploads = useUploads();
  /** Le même dossier si l'envoi est relancé : jamais de doublon. */
  const identifiant = useRef<string | null>(null);
  const [pas, setPas] = useState(0);
  /** Sens du dernier déplacement ; aucun à l'arrivée sur la page. */
  const [sens, setSens] = useState<"avance" | "recule" | null>(null);
  const [formalite, setFormalite] = useState(formalites.length === 1 ? formalites[0]!.code : "");
  const [valeurs, setValeurs] = useState<Record<NomChamp, string>>({ client_full_name: client?.nom ?? "", client_email: client?.email ?? "", company_name: "" });
  /** La fiche du client, quand il est déjà suivi. */
  const [clientId, setClientId] = useState<string | null>(client?.id ?? null);
  const [trouves, setTrouves] = useState<ClientTrouve[]>([]);
  const [doublons, setDoublons] = useState<DoublonClient[]>([]);
  const attente = useRef<ReturnType<typeof setTimeout>>(undefined);
  const recherche = useRef("");
  const [contact, setContact] = useState<"" | "oui" | "non">("");
  const [cree, setCree] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const titre = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!sens) return;
    titre.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [pas, cree, sens]);

  function aller(suivant: number) {
    setErreur(null);
    setSens(suivant < pas ? "recule" : "avance");
    setPas(suivant);
  }

  function saisir(nom: NomChamp, valeur: string) {
    setValeurs((avant) => ({ ...avant, [nom]: valeur }));
    setDoublons([]);
    if (nom !== "client_full_name") return;
    setClientId(null);
    recherche.current = valeur;
    clearTimeout(attente.current);
    if (valeur.trim().length < 2) {
      setTrouves([]);
      return;
    }
    attente.current = setTimeout(() => {
      void chercherClientsAction(valeur).then(
        (liste) => {
          if (recherche.current === valeur) setTrouves(liste);
        },
        () => setTrouves([])
      );
    }, 250);
  }

  function choisir({ id, nom, email }: ClientTrouve) {
    recherche.current = nom;
    clearTimeout(attente.current);
    setTrouves([]);
    setClientId(id);
    setValeurs((avant) => ({ ...avant, client_full_name: nom, client_email: email ?? avant.client_email }));
  }

  /** Avant de continuer, une seule question s'il existe un client très semblable. Sans réponse du serveur, on avance : la fiche signalera le doublon. */
  async function identifier() {
    if (envoi) return;
    recherche.current = "";
    clearTimeout(attente.current);
    setTrouves([]);
    if (clientId) return aller(1);
    setEnvoi(true);
    const semblables = await doublonsAction(valeurs.client_full_name, valeurs.client_email).catch(() => []);
    setEnvoi(false);
    // Même nom et même e-mail : la base reprend elle-même cette fiche.
    if (semblables.length === 0 || semblables.some(({ meme_nom, meme_email }) => meme_nom && meme_email)) aller(1);
    else setDoublons(semblables);
  }

  async function deposer(item: UploadItem, dossierId: string) {
    return uploads.send(item, depotMembre({ cabinetId, dossierId }));
  }

  async function confier() {
    if (envoi) return;
    const dossierId = (identifiant.current ??= crypto.randomUUID());
    setEnvoi(true);
    setErreur(null);
    try {
      const resultat = await createDossierAction({
        dossierId,
        formalityType: formalite,
        clientFullName: valeurs.client_full_name,
        clientEmail: valeurs.client_email,
        companyName: valeurs.company_name,
        contact,
        clientId,
      });
      if (!resultat.success) {
        setErreur(resultat.error);
        setEnvoi(false);
        return;
      }
    } catch {
      setErreur("Connexion interrompue. Vos informations sont conservées : réessayez.");
      setEnvoi(false);
      return;
    }
    setSens("avance");
    const prets = uploads.items.filter(({ status }) => status === "en_attente");
    if (prets.length === 0) {
      router.push(`/cabinet/dossiers/${dossierId}`);
      return;
    }
    setCree(dossierId);
    const resultats = await Promise.all(prets.map((item) => deposer(item, dossierId)));
    if (resultats.every(Boolean) && uploads.items.every(({ status }) => status !== "refuse")) router.push(`/cabinet/dossiers/${dossierId}`);
    else setEnvoi(false);
  }

  const labelFormalite = formalites.find(({ code }) => code === formalite)?.label;
  const prenom = prenomDe(valeurs.client_full_name) || "votre client";
  const deposes = uploads.items.filter(({ status }) => status === "ok").length;

  return (
    <div className={styles.vue}>
      <main className={styles.gauche}>
        <div className={styles.haut}>
          {cree ? (
            <span />
          ) : pas > 0 ? (
            <button type="button" onClick={() => aller(pas - 1)}>
              <Icone nom="arrow-left" />
              Retour
            </button>
          ) : (
            <Link href="/cabinet">
              <Icone nom="x" />
              Fermer
            </Link>
          )}
          <span className="doux">{labelFormalite}</span>
        </div>
        <div className={styles.progres} aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <i key={i} className={i <= pas ? styles.plein : undefined} />
          ))}
        </div>

        <form
          key={cree ? "envoi" : pas}
          className={`${styles.ecran} ${sens ? styles[sens] : ""}`}
          onSubmit={(event) => {
            event.preventDefault();
            if (cree) router.push(`/cabinet/dossiers/${cree}`);
            else if (pas === 0) void identifier();
            else if (pas < 2) aller(pas + 1);
            else void confier();
          }}
        >
          {cree ? (
            <>
              <h1 ref={titre} tabIndex={-1}>
                {envoi ? "C'est confié. Vos documents partent" : "C'est confié. Un document n'est pas passé"}
              </h1>
              <p className={styles.chapeau} role="status">
                {pluriel(deposes, "document reçu", "documents reçus")} sur {uploads.items.length}.
                {envoi ? " Gardez cette page ouverte encore un instant." : " Le dossier est créé : vous pouvez réessayer, ou l'ajouter plus tard."}
              </p>
              <div className={styles.contenu}>
                <UploadZone
                  items={uploads.items}
                  onFiles={(fichiers) => {
                    for (const item of uploads.add(fichiers)) if (item.status === "en_attente") void deposer(item, cree);
                  }}
                  onRemove={uploads.remove}
                  onRetry={(item) => void deposer(item, cree)}
                />
              </div>
            </>
          ) : pas === 0 ? (
            <>
              <h1 ref={titre} tabIndex={-1}>
                Qui crée sa société ?
              </h1>
              <div className={styles.contenu}>
                {formalites.length > 1 ? (
                  <div className={styles.ligne}>
                    <label htmlFor="formality_type">Formalité</label>
                    <select id="formality_type" required value={formalite} onChange={(event) => setFormalite(event.target.value)}>
                      <option value="" disabled>
                        Choisir une formalité
                      </option>
                      {formalites.map(({ code, label }) => (
                        <option key={code} value={code}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                {CHAMPS.map(({ nom, label, type, requis, max }) => (
                  <div key={nom} className={styles.ligne}>
                    <label htmlFor={nom}>{label}</label>
                    <input
                      id={nom}
                      name={nom}
                      type={type}
                      required={requis}
                      maxLength={max}
                      autoComplete="off"
                      value={valeurs[nom]}
                      onChange={(event) => saisir(nom, event.target.value)}
                    />
                    {nom === "client_full_name" && clientId ? <small className="doux">Client déjà dans votre répertoire</small> : null}
                    {nom === "client_full_name" && trouves.length > 0 ? (
                      <ul className={styles.trouves} aria-label="Clients de votre répertoire">
                        {trouves.map((trouve) => (
                          <li key={trouve.id}>
                            <button type="button" onClick={() => choisir(trouve)}>
                              <Icone nom="user" />
                              <span>
                                <b>{trouve.nom}</b>
                                <small>{[trouve.email, trouve.societes].filter(Boolean).join(", ")}</small>
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ))}
                {doublons.length > 0 ? (
                  <div className={styles.question} role="group" aria-label="Est-ce la même personne ?">
                    <h2>Est-ce la même personne ?</h2>
                    {doublons.map(({ id, nom, email, societes }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setClientId(id);
                          setDoublons([]);
                          aller(1);
                        }}
                      >
                        <Icone nom="user" />
                        <span>
                          <b>Oui, c&apos;est {nom}</b>
                          <small>{[email, societes].filter(Boolean).join(", ")}</small>
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setDoublons([]);
                        aller(1);
                      }}
                    >
                      <Icone nom="user-plus" />
                      <span>
                        <b>Non, c&apos;est quelqu&apos;un d&apos;autre</b>
                      </span>
                    </button>
                  </div>
                ) : null}
              </div>
            </>
          ) : pas === 1 ? (
            <>
              <h1 ref={titre} tabIndex={-1}>
                {insecable(`Qui parle à ${prenom} ?`)}
              </h1>
              <p className={styles.chapeau}>Vous pourrez changer d&apos;avis plus tard.</p>
              <fieldset className={`${choix.cartes} ${styles.contenu}`}>
                <legend className="masque">Légalgo peut-il contacter directement votre client ?</legend>
                <label>
                  <Icone nom="chat-centered-text" />
                  <span>
                    <b>Légalgo, directement</b>
                    {prenom.charAt(0).toUpperCase() + prenom.slice(1)} reçoit un lien simple, à ouvrir sur son téléphone.
                  </span>
                  <input type="radio" name="contact" value="oui" required checked={contact === "oui"} onChange={() => setContact("oui")} />
                </label>
                <label>
                  <Icone nom="buildings" />
                  <span>
                    <b>Seulement mon cabinet</b>
                    Légalgo passe par vous pour chaque demande.
                  </span>
                  <input type="radio" name="contact" value="non" required checked={contact === "non"} onChange={() => setContact("non")} />
                </label>
              </fieldset>
            </>
          ) : (
            <>
              <h1 ref={titre} tabIndex={-1}>
                Déposez ce que vous avez déjà
              </h1>
              <p className={styles.chapeau}>Même incomplet. Légalgo trie, lit et demande le reste.</p>
              <div className={styles.contenu}>
                <UploadZone items={uploads.items} onFiles={(fichiers) => uploads.add(fichiers)} onRemove={uploads.remove} />
              </div>
            </>
          )}
          {erreur ? (
            <p role="alert" className="erreur">
              <Icone nom="warning-circle" />
              {erreur}
            </p>
          ) : null}
          <div className={styles.pied}>
            <span className="doux">{!cree && pas === 2 && uploads.items.length === 0 ? "Rien sous la main ? Confiez quand même." : ""}</span>
            {doublons.length > 0 ? null : (
              <button type="submit" className="btn btn1" disabled={envoi || (pas === 1 && contact === "")} aria-busy={envoi}>
                {cree ? "Ouvrir le dossier" : pas < 2 ? "Continuer" : "Confier à Légalgo"}
                <Icone nom="arrow-right" />
              </button>
            )}
          </div>
        </form>
      </main>

      <aside className={styles.droite} aria-hidden="true">
        <div className={styles.chemise}>
          <div>
            <h2 className={valeurs.company_name || valeurs.client_full_name ? undefined : styles.attente}>
              {valeurs.company_name || valeurs.client_full_name || "Nouveau dossier"}
            </h2>
            <dl>
              {valeurs.client_full_name ? (
                <div>
                  <dt>Client</dt>
                  <dd>{valeurs.client_full_name}</dd>
                </div>
              ) : null}
              {labelFormalite ? (
                <div>
                  <dt>Formalité</dt>
                  <dd>{labelFormalite}</dd>
                </div>
              ) : null}
              {contact ? (
                <div>
                  <dt>Contact</dt>
                  <dd>{contact === "oui" ? "Direct avec le client" : "Par votre cabinet"}</dd>
                </div>
              ) : null}
              {uploads.items.length > 0 ? (
                <div>
                  <dt>Documents</dt>
                  <dd>{deposes > 0 ? pluriel(deposes, "reçu", "reçus") : pluriel(uploads.items.length, "prêt", "prêts")}</dd>
                </div>
              ) : null}
            </dl>
          </div>
        </div>
      </aside>
    </div>
  );
}
