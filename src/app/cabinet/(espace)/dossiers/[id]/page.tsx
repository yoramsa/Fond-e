import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { enumerer } from "@/components/demande/titres";
import { LecturesOubliees } from "@/components/dossier/lectures-oubliees";
import { SuiviLecture } from "@/components/dossier/suivi-lecture";
import { Avatar } from "@/components/ui/avatar";
import { ENSUITE, rangEtape } from "@/components/ui/etapes";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { Route } from "@/components/ui/route";
import { Panneau } from "@/components/ui/signature";
import { nomDossier } from "@/lib/adresses";
import { dossierCabinet } from "@/lib/dossiers";
import { etapeActuelle, suivreElements } from "@/lib/engine/demandes";
import { documentsEnLecture } from "@/lib/engine/evaluation";
import { formaliteLabel } from "@/lib/engine/formalites";
import { SIGNATURE_ATTENDUE } from "@/lib/engine/statuts/preparer";
import { formatDate, insecable, pluriel } from "@/lib/format";
import { livraison } from "@/lib/livraison";
import { situation } from "../../../situation";
import { adresseEspace, ESPACES, lireId, type CleEspace } from "./espace";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Suivi de la formalité" };

/** « A, b, c et 2 autres ». */
const citer = (elements: Parameters<typeof enumerer>[0], suite = false) =>
  `${enumerer(elements.slice(0, 3), suite)}${elements.length > 3 ? ` et ${pluriel(elements.length - 3, "autre", "autres")}` : ""}`;

/**
 * L'essentiel, en quelques secondes : où en est la formalité, ai-je quelque chose à faire, que se passe-t-il
 * ensuite, qui s'en occupe. Tout le reste est dans quatre espaces, chargés quand on les ouvre.
 */
export default async function SuiviPage({ params }: { params: Promise<{ id: string }> }) {
  const id = await lireId(params);
  const [charge, { cabinet }] = await dossierCabinet(id);
  if (!charge) notFound();
  const { dossier, evaluation, suivi } = charge;

  const { ton, label, titre, motif } = situation(suivi);
  const remis = ton === "termine" ? livraison(evaluation) : null;
  const signature = suivi.libelle === SIGNATURE_ATTENDUE;
  const lecture = evaluation.state.code === "lecture_en_cours";
  const rang = rangEtape(dossier.formality_type, etapeActuelle(dossier, evaluation).label);
  const attendus = suivreElements(dossier, evaluation).filter(({ etat }) => etat === "attendu");
  const aVous = attendus.filter(({ destinataire }) => destinataire === "cabinet");
  const chezClient = attendus.filter(({ destinataire }) => destinataire === "client");
  const client = dossier.client_full_name;
  const demandeLe =
    dossier.demandes
      .filter(({ destinataire, annulee_le }) => destinataire === "client" && !annulee_le)
      .map(({ created_at }) => created_at)
      .sort()
      .at(-1) ?? dossier.created_at;
  const interlocuteur = cabinet?.contact;

  /** Ce que chaque espace contient. Ce que le panneau dit déjà n'y est pas répété. */
  const apercus: Record<CleEspace, string> = {
    documents: evaluation.documents.length === 0 ? "Aucun document pour l'instant" : pluriel(evaluation.documents.length, "document", "documents"),
    suivi: "Ce qui a été fait, jour par jour",
    echanges:
      dossier.contact_autorise === null
        ? "Dites qui s'adresse à votre client"
        : ton === "vous" && chezClient.length > 0
          ? `${pluriel(chezClient.length, "élément attendu", "éléments attendus")} de votre client`
          : "Questions et réponses",
    informations: "Société, client, notes du cabinet",
  };

  return (
    <div className={styles.page}>
      <SuiviLecture documentIds={documentsEnLecture(evaluation)} />
      <LecturesOubliees documentIds={evaluation.documents.filter(({ jamaisLu }) => jamaisLu).map((d) => d.id)} />
      <Link href="/cabinet/formalites" className={styles.retour}>
        <Icone nom="arrow-left" />
        Formalités
      </Link>
      <header className={styles.tete}>
        <h1>{nomDossier(dossier)}</h1>
        <p>
          {formaliteLabel(dossier.formality_type)}, {dossier.ref}
        </p>
      </header>

      <Panneau
        key={ton}
        nom="En ce moment"
        etiquette={label}
        calme={ton !== "vous" && !remis}
        large
        titre={insecable(
          remis
            ? "La société est créée"
            : lecture
              ? "Légalgo lit les documents. Vous n'avez rien à faire."
              : signature
                ? "Les statuts sont à la signature. Vous n'avez rien à faire."
                : ton === "termine"
                  ? "Vous n'avez rien à faire."
                  : titre
        )}
        gestes={
          ton === "vous" ? (
            <Link href={`/cabinet/dossiers/${id}/repondre`} className="btn btna">
              Répondre maintenant
              <Icone nom="arrow-right" />
            </Link>
          ) : remis ? (
            remis.fichiers.map(({ id: fichier, label: nom }, i) => (
              <a key={fichier} href={`/fichiers/${fichier}?telecharger`} className={`btn ${i === 0 ? "btna" : "btn2"}`}>
                <Icone nom="download-simple" />
                Télécharger {nom}
              </a>
            ))
          ) : null
        }
      >
        <div role="status">
          {remis ? (
            <p>{remis.siren ? `Elle est immatriculée sous le numéro ${remis.siren}. ` : ""}Vous n&apos;avez rien d&apos;autre à faire que récupérer vos documents.</p>
          ) : ton === "vous" ? (
            <p>{citer(aVous)}. Légalgo prend ensuite le relais.</p>
          ) : signature ? (
            <p>{client} a reçu les statuts. Légalgo attend la version signée.</p>
          ) : ton === "client" ? (
            <p>
              {client} doit encore donner : {citer(chezClient, true)}. Demande faite le {formatDate(demandeLe)}.
            </p>
          ) : lecture ? (
            <p>Cette page se met à jour toute seule.</p>
          ) : ton === "termine" ? (
            <p>Les démarches sont faites.</p>
          ) : (
            <p>
              {motif ? `En cours : ${motif.charAt(0).toLowerCase()}${motif.slice(1)}. ` : ""}Si nous avons besoin de vous, ce sera affiché ici.
            </p>
          )}
        </div>
      </Panneau>

      <section className={styles.parcours} aria-label="Avancement">
        <Route rang={rang} />
      </section>

      <dl className={styles.reperes}>
        <div>
          <dt>{rang < 7 ? "Prochaine étape" : "Dernière étape"}</dt>
          <dd>{ENSUITE[rang - 1]}</dd>
        </div>
        <div className={styles.contact}>
          <Avatar nom={interlocuteur ?? "Équipe Légalgo"} />
          <dt>Votre interlocuteur</dt>
          <dd>{interlocuteur ? `${interlocuteur}, Légalgo` : "L'équipe Légalgo"}</dd>
        </div>
      </dl>

      <nav className={styles.entrees} aria-label="Contenu de la formalité">
        {ESPACES.map(({ cle, label: nom, icone }) => (
          <Link key={cle} href={adresseEspace(id, cle)}>
            <Icone nom={icone} />
            <span>
              <b>{nom}</b>
              <small>{apercus[cle]}</small>
            </span>
            <Icone nom="arrow-right" />
          </Link>
        ))}
      </nav>
    </div>
  );
}
