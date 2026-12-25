"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { UploadZone } from "@/components/upload/upload-zone";
import { depotMembre, useUploads, type UploadItem } from "@/components/upload/use-uploads";
import shared from "../../../shared.module.css";
import { createDossierAction } from "./actions";

export function NouveauDossierForm({
  cabinetId,
  formalites,
}: {
  cabinetId: string;
  formalites: { code: string; label: string }[];
}) {
  const router = useRouter();
  const uploads = useUploads();
  const dossierIdRef = useRef<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const field = (name: string) => String(data.get(name) ?? "");
    const dossierId = (dossierIdRef.current ??= crypto.randomUUID());

    setPending(true);
    setError(null);
    try {
      const result = await createDossierAction({
        dossierId,
        formalityType: field("formality_type"),
        clientFullName: field("client_full_name"),
        clientEmail: field("client_email"),
        companyName: field("company_name"),
        contact: field("contact"),
      });
      if (!result.success) {
        setError(result.error);
        setPending(false);
        return;
      }
    } catch {
      setError("Connexion interrompue. Vos informations sont conservées : réessayez.");
      setPending(false);
      return;
    }

    setCreatedId(dossierId);
    const ready = uploads.items.filter((item) => item.status === "en_attente");
    const results = await Promise.all(
      ready.map((item) => uploads.send(item, depotMembre({ cabinetId, dossierId })))
    );
    if (results.every(Boolean)) {
      router.push(`/cabinet/dossiers/${dossierId}`);
    } else {
      setPending(false);
    }
  }

  async function retry(item: UploadItem) {
    if (createdId) await uploads.send(item, depotMembre({ cabinetId, dossierId: createdId }));
  }

  if (createdId) {
    const failed = uploads.items.some((i) => i.status === "erreur" || i.status === "refuse");
    return (
      <div className={`${shared.form} ${shared.formEtroit}`}>
        <p className={`${shared.alert} ${failed ? shared.alertError : shared.alertSuccess}`}>
          {failed
            ? "Le dossier est créé, mais certains documents n'ont pas pu être déposés."
            : "Formalité confiée à Légalgo. Dépôt des documents…"}
        </p>
        <UploadZone
          items={uploads.items}
          onFiles={(files) => {
            for (const item of uploads.add(files)) {
              if (item.status === "en_attente") void retry(item);
            }
          }}
          onRemove={uploads.remove}
          onRetry={(item) => void retry(item)}
        />
        <button
          type="button"
          className={`${shared.button} ${shared.buttonPrimary}`}
          disabled={uploads.sending}
          onClick={() => router.push(`/cabinet/dossiers/${createdId}`)}
        >
          Ouvrir le dossier
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className={`${shared.form} ${shared.formEtroit}`}>
      <div className={shared.field}>
        <label className={shared.label} htmlFor="formality_type">
          Formalité
        </label>
        <select id="formality_type" name="formality_type" required className={shared.select} defaultValue="">
          <option value="" disabled>
            Choisir une formalité
          </option>
          {formalites.map((f) => (
            <option key={f.code} value={f.code}>
              {f.label}
            </option>
          ))}
        </select>
      </div>

      <div className={shared.field}>
        <label className={shared.label} htmlFor="client_full_name">
          Nom complet du client
        </label>
        <input
          id="client_full_name"
          name="client_full_name"
          type="text"
          required
          className={shared.input}
          placeholder="Jean Martin"
        />
      </div>

      <div className={shared.field}>
        <label className={shared.label} htmlFor="client_email">
          E-mail du client
        </label>
        <input
          id="client_email"
          name="client_email"
          type="email"
          required
          className={shared.input}
          placeholder="jean.martin@exemple.fr"
        />
      </div>

      <div className={shared.field}>
        <label className={shared.label} htmlFor="company_name">
          Nom de la société <span className={shared.optional}>(si déjà choisi)</span>
        </label>
        <input
          id="company_name"
          name="company_name"
          type="text"
          className={shared.input}
          placeholder="MARTIN CONSEIL"
        />
      </div>

      <fieldset className={shared.choixGroupe}>
        <legend className={shared.label}>Légalgo peut-il contacter directement votre client ?</legend>
        <label className={shared.choix}>
          <input type="radio" name="contact" value="oui" required />
          <span>
            Oui, Légalgo lui demande les pièces et informations manquantes
          </span>
        </label>
        <label className={shared.choix}>
          <input type="radio" name="contact" value="non" required />
          <span>Non, Légalgo passe par notre cabinet</span>
        </label>
        <p className={shared.optional}>Vous pourrez changer d&apos;avis à tout moment.</p>
      </fieldset>

      <div className={shared.field}>
        <span className={shared.label}>
          Documents <span className={shared.optional}>(facultatif, ajout possible ensuite)</span>
        </span>
        <UploadZone
          items={uploads.items}
          onFiles={(files) => uploads.add(files)}
          onRemove={uploads.remove}
        />
      </div>

      {error ? (
        <p role="alert" className={`${shared.alert} ${shared.alertError}`}>
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        className={`${shared.button} ${shared.buttonPrimary}`}
        disabled={pending}
      >
        {pending ? "Envoi…" : "Confier la formalité"}
      </button>
    </form>
  );
}
