import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { accesDuLien, biscuit } from "@/lib/acces-portail";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";

const PROTECTED_PREFIXES = ["/cabinet", "/equipe", "/console", "/fichiers"];

/** N'exécute que nos propres scripts, et n'échange qu'avec notre serveur et notre base. */
function politique(nonce: string): string {
  const dev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' ${dev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    // Le lecteur de PDF du navigateur travaille dans un fil séparé, servi par nous.
    "worker-src 'self'",
    "img-src 'self' data: blob:",
    `connect-src 'self' ${new URL(supabaseUrl()).origin}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export async function proxy(request: NextRequest) {
  // Un lien donné avant : même secret, rangé de la même façon, et retiré de l'adresse.
  const ancien = request.nextUrl.pathname.match(/^\/portail\/([0-9a-f]{64})\/?$/)?.[1];
  if (ancien) {
    const acces = accesDuLien(ancien)!;
    const suite = NextResponse.redirect(new URL(`/portail/${acces}`, request.url));
    suite.cookies.set(...biscuit(acces, ancien));
    return suite;
  }
  const csp = politique(Buffer.from(crypto.randomUUID()).toString("base64"));
  // Next.js lit la politique dans la demande pour marquer ses propres scripts.
  request.headers.set("Content-Security-Policy", csp);
  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // Renouvelle la session et vérifie sa signature sur place, sans interroger le service d'identité.
  // Ce n'est qu'un aiguillage : chaque page et chaque action revérifient la personne (`auth/guards.ts`).
  const { data: session } = await supabase.auth.getClaims();

  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  if (isProtected && !session) {
    const url = request.nextUrl.clone();
    url.pathname = "/connexion";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|visionneuse/).*)"],
};
