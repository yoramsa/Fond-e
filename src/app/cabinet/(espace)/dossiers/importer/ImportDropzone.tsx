"use client";

import { useActionState, useRef, useState } from "react";
import { createDossierAndImportAction, type ImportFormState } from "./actions";

const initialState: ImportFormState = { error: null };

export default function ImportDropzone() {
  const [state, formAction, pending] = useActionState(createDossierAndImportAction, initialState);
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileNames, setFileNames] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);

  function updateFileNames(files: FileList | null) {
    setFileNames(files ? Array.from(files).map((f) => f.name) : []);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    if (!inputRef.current || !e.dataTransfer.files.length) return;
    inputRef.current.files = e.dataTransfer.files;
    updateFileNames(e.dataTransfer.files);
  }

  return (
    <form action={formAction} className="cab-import-form">
      <div className="f">
        <label htmlFor="societe_nom">
          Nom de la société <span className="facu">obligatoire</span>
        </label>
        <input id="societe_nom" name="societe_nom" type="text" required placeholder="Ex. Horizon Consulting" />
      </div>

      <div className="f">
        <label htmlFor="client_email">
          E-mail du client <span className="facu">obligatoire</span>
        </label>
        <input id="client_email" name="client_email" type="email" required placeholder="client@exemple.fr" />
      </div>

      <div className="f">
        <label htmlFor="activite">
          Activité <span className="facu">facultatif</span>
        </label>
        <input id="activite" name="activite" type="text" placeholder="Ex. Conseil en systèmes informatiques" />
      </div>

      <div className="f">
        <label>
          Forme juridique <span className="facu">SASU uniquement cette phase</span>
        </label>
        <input type="text" value="SASU — société par actions simplifiée unipersonnelle" disabled />
      </div>

      <div
        className={`cab-drop${dragOver ? " dragover" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        <p>
          <strong>Glissez-déposez les pièces du dossier ici</strong>
          <br />
          <span className="sub">PDF, JPG, PNG, DOCX, XLSX, ou une archive ZIP — ou sélectionnez-les manuellement.</span>
        </p>
        <input
          ref={inputRef}
          type="file"
          name="files"
          multiple
          accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx,.zip"
          onChange={(e) => updateFileNames(e.target.files)}
        />
        {fileNames.length > 0 && (
          <ul className="cab-drop-list">
            {fileNames.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        )}
      </div>

      {state.error && <p className="cab-error">{state.error}</p>}

      <button type="submit" className="btn" disabled={pending}>
        {pending ? "Import en cours…" : "Créer le dossier et importer les pièces"}
      </button>
    </form>
  );
}
