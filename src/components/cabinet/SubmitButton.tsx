"use client";

import { useFormStatus } from "react-dom";

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & { pendingText?: string };

/** Bouton qui réagit dès le clic et dit ce qui se passe pendant l'action serveur. */
export default function SubmitButton({ children, className = "btn sm", pendingText, ...props }: Props) {
  const { pending } = useFormStatus();
  return (
    <button {...props} type="submit" className={className} disabled={pending} aria-busy={pending}>
      {pending ? pendingText ?? children : children}
    </button>
  );
}
