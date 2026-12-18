import Logo from "@/components/Logo";
import ActivationForm from "./ActivationForm";
import "../cabinet.css";

export const dynamic = "force-dynamic";

export default async function ActivationPage({ searchParams }: { searchParams: Promise<{ token_hash?: string; type?: string }> }) {
  const { token_hash, type } = await searchParams;
  return (
    <main className="auth">
      <Logo />
      <section>
        <h1>Activer votre accès</h1>
        {token_hash ? (
          <>
            <p className="muted">Choisissez votre mot de passe. Vous configurerez ensuite la double authentification.</p>
            <ActivationForm tokenHash={token_hash} type={type === "recovery" ? "recovery" : "invite"} />
          </>
        ) : (
          <p className="muted">Ce lien est incomplet. Ouvrez le lien reçu par e-mail, ou demandez une nouvelle invitation.</p>
        )}
      </section>
    </main>
  );
}
