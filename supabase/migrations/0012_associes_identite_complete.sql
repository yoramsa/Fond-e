-- Légalgo B2B — complète l'identité d'un associé en base
--
-- Le générateur de statuts (lib/statutsSasu.ts) attend une identité
-- complète (civilité, lieu de naissance, adresse découpée en code
-- postal/ville) que le flux B2C constituait en mémoire le temps d'une
-- session (jamais persistée telle quelle). Pour que le moteur de
-- workflow puisse régénérer les statuts à partir de la seule source de
-- données en base (golden record, section 9), ces champs doivent être
-- persistés sur la table associes elle-même.

alter table public.associes
  add column civilite text check (civilite is null or civilite in ('M', 'Mme')),
  add column lieu_naissance text,
  add column code_postal text check (code_postal is null or code_postal ~ '^[0-9]{5}$'),
  add column ville text;

comment on column public.associes.civilite is
  'M ou Mme. NULL tant que non renseigné : le générateur de statuts utilise alors un libellé par défaut, jamais une valeur devinée.';
