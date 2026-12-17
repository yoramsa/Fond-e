import Logo from "@/components/Logo";
import CabinetLoginForm from "@/components/auth/CabinetLoginForm";
import "../cabinet.css";

export const dynamic = "force-dynamic";

export default function CabinetConnexionPage() {
  return (
    <main className="auth">
      <Logo />
      <section>
        <h1>Espace cabinet</h1>
        <p className="muted">Accès réservé aux comptes nominatifs du cabinet.</p>
        <CabinetLoginForm />
      </section>
    </main>
  );
}
