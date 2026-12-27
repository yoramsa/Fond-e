import NextLink, { type LinkProps } from "next/link";

/**
 * Un lien vers une page de l'application. La page n'est demandée au serveur qu'au moment du clic :
 * préparées d'avance, toutes les pages dont le lien est à l'écran coûtaient quatre appels sur cinq.
 */
export default function Link<Adresse extends string>(props: LinkProps<Adresse>) {
  return <NextLink prefetch={false} {...props} />;
}
