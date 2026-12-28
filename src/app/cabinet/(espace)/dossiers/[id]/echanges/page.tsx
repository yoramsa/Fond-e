import type { Metadata } from "next";
import { notFound } from "next/navigation";
import courrier from "@/components/courrier/courrier.module.css";
import { DestinataireCabinet } from "@/components/courrier/destinataire";
import { CorrigerEmail } from "@/components/courrier/corriger-email";
import { titreCourt } from "@/components/demande/titres";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { dossierCabinet } from "@/lib/dossiers";
import { avec } from "@/lib/auth/guards";
import { direEnvoi, lireCollaborateurs, lireCourriers } from "@/lib/courriers";
import { alertesOuvertes, suivreElements, type ElementSuivi } from "@/lib/engine/demandes";
import { formatDate, pluriel } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { ContactClient } from "../contact";
import { Espace, lireId } from "../espace";
import styles from "../page.module.css";

export const metadata: Metadata = { title: "Demandes et échanges" };

function Elements({ elements, detail }: { elements: readonly ElementSuivi[]; detail?: (element: ElementSuivi) => string }) {
  return (
    <ul className={styles.elements}>
      {elements.map((element) => (
        <li key={element.id}>
          <b>{titreCourt(element)}</b>
          {detail ? <small>{detail(element)}</small> : null}
        </li>
      ))}
    </ul>
  );
}

/** Des éléments attendus. Une seule date : elle est dite une fois. */
function Attendus({ titre, elements, children }: { titre: string; elements: readonly ElementSuivi[]; children?: React.ReactNode }) {
  const dates = new Set(elements.map(({ created_at }) => formatDate(created_at)));
  return (
    <section>
      <h2>{titre}</h2>
      {dates.size === 1 ? <p className={styles.date}>Demandé le {[...dates][0]}</p> : null}
      {children}
      <Elements elements={elements} detail={dates.size === 1 ? undefined : ({ created_at }) => `Demandé le ${formatDate(created_at)}`} />
    </section>
  );
}

/** Ce qui attend le cabinet, puis son client. Ce qui est traité se déplie, sans réclamer l'attention. */
export default async function EchangesPage({ params }: { params: Promise<{ id: string }> }) {
  const id = await lireId(params);
  const supabase = await createClient();
  const [[charge], [courriers, collaborateurs]] = await avec(dossierCabinet(id), Promise.all([lireCourriers(supabase, id), lireCollaborateurs(supabase, id)]));
  if (!charge) notFound();
  const { dossier, evaluation } = charge;
  const client = dossier.client_full_name;
  const elements = suivreElements(dossier, evaluation);
  const attendus = (qui: ElementSuivi["destinataire"]) => elements.filter(({ destinataire, etat }) => destinataire === qui && etat === "attendu");
  const aVous = attendus("cabinet");
  const chezClient = attendus("client");
  const traites = elements.filter(({ etat }) => etat !== "attendu");
  // Le dernier e-mail vraiment parti au client, et la prochaine relance. Les détails d'envoi restent chez Légalgo.
  const auClient = [...courriers.values()].filter(({ destinataire, relances }) => destinataire === "client" && relances !== "terminee");
  const parti = auClient.filter(({ envoyee_le, etat }) => envoyee_le && (etat === "envoyee" || etat === "remise")).sort((a, b) => b.envoyee_le!.localeCompare(a.envoyee_le!))[0];
  const relance = auClient.flatMap(({ prochaine_le }) => prochaine_le ?? []).sort()[0];
  const refusee = alertesOuvertes(dossier).some(({ destinataire, genre }) => destinataire === "client" && genre === "adresse_refusee");
  const message = dossier.demandes
    .filter(({ destinataire, annulee_le, message: texte, demande_elements }) => destinataire === "cabinet" && !annulee_le && texte && demande_elements.some((e) => aVous.some((a) => a.id === e.id)))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.message;

  return (
    <Espace dossier={dossier} cle="echanges">
      {refusee ? (
        <section className="avis ambre" role="status">
          <Icone nom="warning-circle" />
          <div className={courrier.alerte}>
            <b>L&apos;adresse e-mail de {client} ne fonctionne pas</b>
            <p>Notre message a été refusé. Donnez-nous la bonne adresse pour que la formalité avance.</p>
            <CorrigerEmail dossierId={id} email={dossier.client_email} ouvertDabord />
          </div>
        </section>
      ) : null}
      {aVous.length > 0 ? (
        <div>
          <Attendus titre="Votre réponse est attendue" elements={aVous}>
            {message ? <p className={styles.message}>{message}</p> : null}
          </Attendus>
          <Link href={`/cabinet/dossiers/${id}/repondre`} className={`btn btn1 ${styles.repondre}`}>
            Répondre
            <Icone nom="arrow-right" />
          </Link>
        </div>
      ) : (
        <p className="doux">Aucune réponse n&apos;est attendue de votre cabinet.</p>
      )}
      {chezClient.length > 0 ? (
        <Attendus titre={`En attente de ${client}`} elements={chezClient}>
          {parti ? (
            <p className={styles.date}>
              {direEnvoi(parti)}
              {relance ? ` Prochaine relance le ${formatDate(relance)}.` : ""}
            </p>
          ) : null}
        </Attendus>
      ) : null}
      {traites.length > 0 ? (
        <details className={styles.replie}>
          <summary>{pluriel(traites.length, "demande déjà traitée", "demandes déjà traitées")}</summary>
          <Elements
            elements={traites}
            detail={({ destinataire, etat }) => `${destinataire === "cabinet" ? "Votre cabinet" : client}. ${etat === "accepte" ? "Accepté" : "Reçu, en vérification"}`}
          />
        </details>
      ) : null}
      <ContactClient dossierId={id} client={client} autorise={dossier.contact_autorise} email={refusee ? null : dossier.client_email} />
      <DestinataireCabinet dossierId={id} collaborateurs={collaborateurs} label="Dans votre cabinet, nous écrivons à" />
    </Espace>
  );
}
