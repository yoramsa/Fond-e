"use client";

import { useFormStatus } from "react-dom";

/** Bouton qui réagit dès le clic pendant que l'action serveur s'exécute. */
export default function SubmitButton({ children, className = "btn sm", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { pending } = useFormStatus();
  return (
    <button {...props} type="submit" className={className} disabled={pending} aria-busy={pending}>
      {children}
    </button>
  );
}
