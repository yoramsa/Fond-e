"use client";

import { useActionState } from "react";
import SubmitButton from "./SubmitButton";

type State = { message: string; ok: boolean } | null;

export default function AddPieces({ add }: { add: (formData: FormData) => Promise<{ message: string; ok: boolean }> }) {
  const [state, action] = useActionState<State, FormData>((_previous, formData) => add(formData), null);
  return (
    <form action={action} className="add-pieces">
      <label>
        Ajouter des pièces <span>PDF, JPG, PNG, DOCX, XLSX ou ZIP, 4 Mo au total</span>
        <input type="file" name="files" multiple required accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx,.zip" />
      </label>
      <SubmitButton>Importer</SubmitButton>
      {state && (
        <p role="status" className={state.ok ? "task-msg" : "task-msg ko"}>
          {state.message}
        </p>
      )}
    </form>
  );
}
