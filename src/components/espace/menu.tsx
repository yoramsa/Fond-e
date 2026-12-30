"use client";

/** Un menu qui se referme quand on y choisit une page : le cadre de l'espace, lui, reste en place. */
export function Menu({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <details
      className={className}
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("a")) event.currentTarget.open = false;
      }}
    >
      {children}
    </details>
  );
}
