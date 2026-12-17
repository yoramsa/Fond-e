import Logo from "@/components/Logo";
import MfaGate from "@/components/auth/MfaGate";
import "../cabinet.css";

export const dynamic = "force-dynamic";

export default function CabinetVerificationPage() {
  return (
    <main className="auth">
      <Logo />
      <section>
        <h1>Double authentification</h1>
        <MfaGate />
      </section>
    </main>
  );
}
