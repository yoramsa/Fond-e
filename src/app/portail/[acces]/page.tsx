import { etapeActuelle } from "@/lib/engine/parcours";
import type { Metadata, Route } from "next";
import { redirect } from "next/navigation";
import { SuiviPortail } from "@/components/dossier/suivi-lecture";
import { PageSimple } from "@/components/ui/page-simple";
import { rangEtape } from "@/components/ui/etapes";
import { evaluer } from "@/lib/dossiers";
import { afficherElements, suivreElements } from "@/lib/engine/demandes";
import { ouvrirPortail, type Portail } from "@/lib/portail";
import { CodeRecu } from "./code";
import { ParcoursClient } from "./formulaire";

export const metadata: Metadata = {
  title: "Votre formalité",
  robots: { index: false, follow: false },
  referrer: "same-origin",
};

const FERME: Record<Exclude<Portail["etat"], "ouvert" | "code">, { titre: string; texte: string }> = {
  introuvable: { titre: "Lien non valable", texte: "Ce lien n'existe pas ou a été remplacé par un plus récent." },
  expire: { titre: "Lien expiré", texte: "Ce lien a plus de 30 jours. Vos réponses déjà envoyées sont gardées." },
  perdu: { titre: "Rouvrez votre lien", texte: "Pour votre sécurité, cette page s'ouvre avec le lien reçu, sur l'appareil où vous l'avez ouvert." },
  suspendu: { titre: "Accès suspendu", texte: "Votre cabinet s'occupe directement de la suite de votre dossier." },
};

export default async function PortailPage({ params }: { params: Promise<{ acces: string }> }) {
  const { acces } = await params;
  const ouvert = await ouvrirPortail(acces);
  if (ouvert.etat === "code") {
    return (
      <PageSimple icone="seal-check" titre="Confirmez que c'est vous">
        <CodeRecu acces={acces} adresse={ouvert.adresse} attendu={ouvert.attendu} echec={ouvert.echec} attente={ouvert.attente} />
      </PageSimple>
    );
  }
  if (ouvert.etat !== "ouvert") {
    const { titre, texte } = FERME[ouvert.etat];
    return (
      <PageSimple icone="link-break" titre={titre}>
        <p>{texte}</p>
        <p>Pour toute question, contactez votre cabinet.</p>
      </PageSimple>
    );
  }

  const { dossier, cabinet } = ouvert;
  // Seuls les éléments demandés sortent d'ici : ni les documents, ni ce qui y a été lu.
  const { evaluation } = evaluer(dossier);
  const toutes = suivreElements(dossier, evaluation);
  // Les statuts se relisent en entier, sur leur page, quand le reste est fait.
  const autres = toutes.filter(({ code }) => code !== "statuts_valides");
  const elements = afficherElements(dossier.formality_type, autres);
  const etape = etapeActuelle(dossier, evaluation);
  if (etape.terminee) {
    return (
      <PageSimple icone="seal-check" titre="Votre société est créée">
        <p>{cabinet} a reçu tous les documents, dont le Kbis. Vous n&apos;avez plus rien à faire ici.</p>
      </PageSimple>
    );
  }
  const reste = (liste: typeof toutes) => liste.some(({ etat }) => etat === "attendu");
  if (reste(toutes) && !reste(autres)) redirect(`/portail/${acces}/statuts` as Route);
  const lecture = evaluation.state.code === "lecture_en_cours";
  const message =
    dossier.demandes
      .filter(({ annulee_le, message }) => !annulee_le && message)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.message ?? null;

  if (elements.length === 0) {
    return (
      <PageSimple icone="check-circle" titre="Rien à faire pour l'instant">
        <p>{cabinet} nous a confié votre formalité. Si nous avons besoin de vous, ce sera affiché ici.</p>
        <p>Gardez votre lien : il reste le même.</p>
      </PageSimple>
    );
  }
  return (
    <>
      <SuiviPortail actif={lecture} />
      <ParcoursClient
        acces={acces}
        prenom={dossier.client_full_name.trim().split(/\s+/)[0] ?? ""}
        societe={dossier.company_name}
        cabinet={cabinet}
        elements={elements}
        message={message}
        suite={{
          etape: etape.label,
          rang: rangEtape(dossier.formality_type, etape.label),
          terminee: etape.terminee,
          lecture,
          pour: "client",
        }}
      />
    </>
  );
}
