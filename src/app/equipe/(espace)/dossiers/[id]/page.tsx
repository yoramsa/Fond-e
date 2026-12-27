import Link from "@/components/ui/lien";
import { notFound } from "next/navigation";
import { MessageFin } from "@/components/equipe/message-fin";
import { Avatar } from "@/components/ui/avatar";
import { ETAPES, rangEtape } from "@/components/ui/etapes";
import { Icone } from "@/components/ui/icone";
import { MiniRoute, Route } from "@/components/ui/route";
import { Apercu } from "@/components/visionneuse/apercu";
import { adresseDossier, nomDossier } from "@/lib/adresses";
import { requireEquipe } from "@/lib/auth/guards";
import { lireDossier } from "@/lib/dossiers";
import { etapeActuelle } from "@/lib/engine/demandes";
import { insecable, pluriel } from "@/lib/format";
import { livraison } from "@/lib/livraison";
import { attendus, pointsDuDossier, prochainPas, travailFait } from "@/lib/points";
import styles from "./page.module.css";

export default async function VueDEnsemble({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, equipe } = await requireEquipe();
  const charge = await lireDossier(supabase, id);
  if (!charge) notFound();
  const { dossier, evaluation, suivi } = charge;
  const cabinet = (await supabase.from("cabinets").select("name").eq("id", dossier.cabinet_id).maybeSingle()).data?.name ?? "Cabinet";

  const pas = prochainPas(charge);
  const etape = etapeActuelle(dossier, evaluation);
  const rang = rangEtape(dossier.formality_type, etape.label);
  const fait = travailFait(charge);
  const attente = attendus(charge);
  const points = pointsDuDossier(charge).length;
  const document = evaluation.documents.find((d) => d.id === pas.documentId);
  const lu = document?.pieces
    .flatMap(({ champs }) => champs)
    .find(({ valeur, doute }) => (pas.valeurs.length > 0 ? pas.valeurs.some((v) => v.valeur === valeur) : doute !== null))?.lu;
  const autre = pas.valeurs.find(({ valeur }) => valeur !== lu?.valeur);
  const remis = suivi.action === "termine" ? livraison(evaluation) : null;
  const occupe = suivi.attendu === "legalgo";

  return (
    <div className={styles.page}>
      <p className={styles.etape}>
        Étape {rang} sur {ETAPES.length}, {ETAPES[rang - 1]?.toLowerCase()}
        <MiniRoute rang={rang} terminee={etape.terminee} />
      </p>
      <div className={styles.route}>
        <Route rang={rang} terminee={etape.terminee} />
      </div>

      <section key={pas.cle} className={`${styles.maintenant} ${document ? "" : styles.simple}`} aria-label="Maintenant">
        <div className={styles.texte}>
          {occupe ? (
            <span className={styles.lecture} role="status">
              <Icone nom="waveform" />
              En cours
            </span>
          ) : null}
          <h2>{insecable(pas.constat)}</h2>
          <p>{insecable(pas.texte)}</p>
          {pas.lien ? (
            <Link href={pas.lien.href} className="btn btna">
              {pas.lien.label}
              <Icone nom="arrow-right" />
            </Link>
          ) : null}
        </div>
        {document ? (
          <div className={styles.piece} aria-hidden="true">
            <div className={styles.feuille}>
              <Apercu
                url={`/fichiers/${document.id}`}
                nom={document.nom}
                page={lu?.page ?? 1}
                reperes={lu ? [{ texte: lu.valeur, actif: true }] : []}
                largeur={330}
              />
            </div>
            {autre ? (
              <div className={styles.bulle}>
                <small>{autre.origine}</small>
                {autre.valeur}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {remis ? (
        <MessageFin societe={nomDossier(dossier)} siren={remis.siren} chemin={`/cabinet/dossiers/${id}`} auteur={equipe.nom} />
      ) : null}

      <div className={styles.bas}>
        <section>
          <h2>Fait par Légalgo</h2>
          {fait.length === 0 ? (
            <p className="doux">Rien encore. Légalgo lit chaque document dès qu&apos;il arrive.</p>
          ) : (
            <ul className={styles.fait}>
              {fait.map(({ texte, suite }) => (
                <li key={texte}>
                  <Icone nom="check-circle-fill" />
                  {texte}
                  <Link href={adresseDossier(id, suite)} aria-label={`Voir : ${texte}`}>
                    Voir
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2>Qui on attend</h2>
          <ul className={styles.qui}>
            <li>
              <Avatar nom={equipe.nom} />
              <b>Vous</b>
              <span>{points > 0 ? pluriel(points, "point à régler", "points à régler") : suivi.attendu === "equipe" ? "À vous" : "Rien à faire"}</span>
            </li>
            <li>
              <Avatar nom={dossier.client_full_name} />
              <b>{dossier.client_full_name}</b>
              <span>{attente.client > 0 ? pluriel(attente.client, "élément", "éléments") : "Rien à faire"}</span>
            </li>
            <li>
              <Avatar nom={cabinet} ton="societe" />
              <b>{cabinet}</b>
              <span>{attente.cabinet > 0 ? pluriel(attente.cabinet, "élément", "éléments") : "Rien à faire"}</span>
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
