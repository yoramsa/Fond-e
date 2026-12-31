/** Ce que Supabase répond à un code refusé, dit simplement. */
export function direRefusDuCode({ code, status }: { code?: string; status?: number }): string {
  if (code === "mfa_verification_failed" || code === "mfa_challenge_expired") {
    return "Ce code n'est pas le bon. Attendez le suivant dans votre application, puis saisissez-le.";
  }
  return status === 429 ? "Trop d'essais. Patientez quelques minutes." : "Vérification impossible. Réessayez.";
}
