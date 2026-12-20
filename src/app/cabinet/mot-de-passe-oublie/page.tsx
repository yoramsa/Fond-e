import Link from "next/link";
import Logo from "@/components/Logo";
import ForgotForm from "./ForgotForm";
import "../cabinet.css";

export const dynamic = "force-dynamic";

export default function MotDePasseOubliePage() {
  return (
    <main className="auth">
      <Logo />
      <section>
        <h1>Mot de passe oublié</h1>
        <p className="muted">Saisissez l&apos;e-mail de votre compte : vous recevrez un lien pour en choisir un nouveau.</p>
        <ForgotForm />
        <Link href="/cabinet/connexion" className="muted small">
          Retour à la connexion
        </Link>
      </section>
    </main>
  );
}
