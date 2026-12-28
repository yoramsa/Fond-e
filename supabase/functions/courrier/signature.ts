const octets = new TextEncoder();

async function cle(secret: string, usage: "sign" | "verify") {
  return crypto.subtle.importKey("raw", octets.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [usage]);
}

export async function signer(secret: string, texte: string): Promise<string> {
  const signature = await crypto.subtle.sign("HMAC", await cle(secret, "sign"), octets.encode(texte));
  return Array.from(new Uint8Array(signature), (octet) => octet.toString(16).padStart(2, "0")).join("");
}

/** Comparaison à durée constante, faite par le moteur de chiffrement. */
export async function verifier(secret: string, texte: string, signature: string | null): Promise<boolean> {
  if (!signature || !/^[0-9a-f]{64}$/.test(signature)) return false;
  const recue = Uint8Array.from(signature.match(/../g)!, (paire) => parseInt(paire, 16));
  return crypto.subtle.verify("HMAC", await cle(secret, "verify"), recue, octets.encode(texte));
}

/** Un appel trop ancien a pu être copié : cinq minutes au plus. */
export const recent = (heure: string | null): heure is string =>
  heure !== null && /^\d{10}$/.test(heure) && Math.abs(Date.now() / 1000 - Number(heure)) <= 300;
