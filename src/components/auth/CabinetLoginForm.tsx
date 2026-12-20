"use client";

import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function CabinetLoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) {
      setError("Identifiants incorrects.");
      return;
    }
    // Navigation plein document (et non router.replace) : le lien "Espace
    // cabinet" du footer précharge /cabinet côté client avant la connexion,
    // et le routeur réutilise cette redirection (vers /cabinet/connexion)
    // encore valable dans son cache au lieu de retraverser le proxy avec la
    // session fraîche — ce qui donnait l'impression que rien ne se passait.
    window.location.assign("/cabinet");
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="f">
        <label htmlFor="email">E-mail professionnel</label>
        <input
          id="email"
          type="email"
          required
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="f">
        <label htmlFor="password">Mot de passe</label>
        <input
          id="password"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <span className="msg" role="alert">
          {error}
        </span>
      </div>
      <button type="submit" className="btn" disabled={busy}>
        {busy ? "Connexion…" : "Se connecter"}
      </button>
      <p style={{ marginTop: 12 }}>
        <Link href="/cabinet/mot-de-passe-oublie" className="muted small">
          Mot de passe oublié ?
        </Link>
      </p>
    </form>
  );
}
