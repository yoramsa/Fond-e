"use client";

import { useEffect, useRef, useState } from "react";
import type { UploadItem } from "@/components/upload/use-uploads";
import { Coche } from "@/components/ui/coche";
import { Icone } from "@/components/ui/icone";
import type { ElementAffiche } from "@/lib/engine/demandes";
import { ALLOWED_EXTENSIONS } from "@/lib/engine/documents";
import { insecable } from "@/lib/format";
import styles from "./etape-document.module.css";

const ACCEPT = ALLOWED_EXTENSIONS.map((ext) => `.${ext}`).join(",");

/** Le fichier choisi, tel qu'il est sur l'appareil. Certains formats n'ont pas d'aperçu : on montre son nom. */
function Apercu({ item, enCours }: { item: UploadItem; enCours: boolean }) {
  const [adresse, setAdresse] = useState<string | null>(null);
  useEffect(() => {
    if (!/\.(jpe?g|png|heic)$/i.test(item.file.name)) return;
    const url = URL.createObjectURL(item.file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- l'adresse n'existe que dans le navigateur
    setAdresse(url);
    return () => URL.revokeObjectURL(url);
  }, [item.file]);
  return (
    <div className={styles.feuille}>
      {adresse ? (
        // eslint-disable-next-line @next/next/no-img-element -- fichier local, pas encore envoyé
        <img src={adresse} alt="" onError={() => setAdresse(null)} />
      ) : (
        <div className={styles.sansApercu}>
          <Icone nom={/\.pdf$/i.test(item.file.name) ? "file-pdf" : "file-text"} />
          <span>{item.file.name}</span>
        </div>
      )}
      {enCours ? <span className={styles.balayage} /> : null}
    </div>
  );
}

export function EtapeDocument({
  titreRef,
  element,
  fichiers,
  enLecture,
  dernier,
  onChoisir,
  onReessayer,
  onContinuer,
  onPasser,
}: {
  titreRef: React.Ref<HTMLHeadingElement>;
  element: ElementAffiche;
  fichiers: readonly UploadItem[];
  /** Un document du dossier est réellement en cours de lecture. */
  enLecture: boolean;
  dernier: boolean;
  onChoisir: (fichiers: FileList | null) => void;
  onReessayer: (item: UploadItem) => void;
  onContinuer: () => void;
  onPasser: () => void;
}) {
  const appareil = useRef<HTMLInputElement>(null);
  const fichier = useRef<HTMLInputElement>(null);
  const [ajoute, setAjoute] = useState(false);
  const dernierFichier = fichiers.at(-1);
  const enEnvoi = fichiers.some(({ status }) => status === "envoi" || status === "en_attente");
  const echec = fichiers.find(({ status }) => status === "erreur" || status === "refuse");
  const recu = !enEnvoi && !echec && (dernierFichier?.status === "ok" || element.etat !== "attendu");

  const entrees = (
    <>
      <input
        ref={appareil}
        type="file"
        hidden
        accept="image/*"
        capture="environment"
        aria-label="Prendre une photo"
        onChange={(event) => {
          setAjoute(false);
          onChoisir(event.target.files);
          event.target.value = "";
        }}
      />
      <input
        ref={fichier}
        type="file"
        multiple
        hidden
        accept={ACCEPT}
        aria-label="Choisir un fichier"
        onChange={(event) => {
          setAjoute(false);
          onChoisir(event.target.files);
          event.target.value = "";
        }}
      />
    </>
  );

  if ((recu || enEnvoi || echec) && !ajoute) {
    const titre = enEnvoi
      ? "Envoi de votre document"
      : echec
        ? echec.status === "refuse" ? "Ce fichier ne peut pas être envoyé" : "L'envoi n'a pas abouti"
        : element.etat === "accepte"
          ? "C'est bon, il convient"
          : "C'est bien reçu";
    return (
      <div className={styles.suite}>
        {entrees}
        <div className={styles.table}>
          {dernierFichier ? <Apercu key={dernierFichier.id} item={dernierFichier} enCours={enEnvoi} /> : null}
          {recu ? (
            <span className={dernierFichier ? styles.tampon : styles.tamponSeul}>
              <Coche taille="moyenne" />
            </span>
          ) : null}
        </div>
        <div role="status">
          <h1 ref={titreRef} tabIndex={-1}>
            {titre}
          </h1>
        </div>
        <p className={styles.texte} role={echec ? "alert" : undefined}>
          {enEnvoi
            ? "Vous pouvez déjà passer à la suite : l'envoi continue."
            : echec
              ? echec.error
              : element.etat === "accepte"
                ? `${element.libelle} : c'est vérifié.`
                : enLecture
                  ? "Lecture en cours. Si votre document ne convient pas, on vous le dira ici."
                  : "Légalgo vérifie votre document. S'il ne convient pas, on vous le dira ici."}
        </p>
        <div className={styles.pied}>
          {echec ? (
            <button
              type="button"
              className="btn btn1"
              onClick={() => (echec.status === "erreur" ? onReessayer(echec) : fichier.current?.click())}
            >
              <Icone nom={echec.status === "erreur" ? "arrow-clockwise" : "file"} />
              {echec.status === "erreur" ? "Réessayer" : "Choisir un autre fichier"}
            </button>
          ) : (
            <button type="button" className="btn btn1" onClick={onContinuer}>
              {dernier ? "Terminer" : "Continuer"}
            </button>
          )}
          {element.etat === "accepte" ? null : (
            <button type="button" className="lien" onClick={() => setAjoute(true)}>
              {echec ? "Reprendre la photo" : "Envoyer une autre photo ou un autre fichier"}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={styles.prise}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        setAjoute(false);
        onChoisir(event.dataTransfer.files);
      }}
    >
      {entrees}
      <h1 ref={titreRef} tabIndex={-1}>
        {insecable(element.libelle)}
      </h1>
      {element.aide ? <p className={styles.texte}>{element.aide}</p> : null}
      <button type="button" className={styles.viseur} onClick={() => fichier.current?.click()} aria-label="Choisir un fichier">
        <svg fill="none" viewBox="0 0 306 420" preserveAspectRatio="none" aria-hidden="true">
          <path
            vectorEffect="non-scaling-stroke"
            d="M4 44V20A16 16 0 0 1 20 4H44M262 4h24a16 16 0 0 1 16 16v24M302 376v24a16 16 0 0 1-16 16h-24M44 416H20a16 16 0 0 1-16-16v-24"
          />
        </svg>
        <span className={styles.modele} aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
        <span className={styles.conseil}>
          <span className={styles.surTel}>Toute la page, bien éclairée</span>
          <span className={styles.surOrdi}>Déposez le fichier ici, ou cliquez pour le choisir</span>
        </span>
      </button>
      <div className={styles.commandes}>
        <button type="button" onClick={() => fichier.current?.click()}>
          <Icone nom="file" />
          Fichier
        </button>
        <button type="button" className={styles.declencheur} onClick={() => appareil.current?.click()} aria-label="Prendre la photo">
          <Icone nom="camera" />
        </button>
        <button type="button" aria-label={ajoute ? undefined : "Passer ce document"} onClick={ajoute ? () => setAjoute(false) : onPasser}>
          <Icone nom={ajoute ? "x" : "arrow-right"} />
          {ajoute ? "Annuler" : "Passer"}
        </button>
      </div>
      <p className={styles.formats}>Photo, PDF ou Word, 20 Mo au plus.</p>
    </div>
  );
}
