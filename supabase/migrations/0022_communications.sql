-- 0022 : communications. File d'envoi, relances, alertes à l'équipe et lien client réutilisable.
-- Rien ne part tant que le mode est « manuel », sa valeur de départ : l'équipe copie ses messages comme avant.
-- Les demandes antérieures à l'activation n'ont ni communication ni relance : elles ne déclencheront jamais rien.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

-- 1. Réglages : une seule ligne. manuel : aucun envoi. suspendu : tout est gardé, rien ne part.
create table public.reglages_courrier (
  id boolean primary key default true check (id),
  mode text not null default 'manuel' check (mode in ('manuel', 'actif', 'suspendu')),
  relances_client smallint[] not null default '{3,7,14}',
  relances_cabinet smallint[] not null default '{5}',
  -- Mode essai, vrai au départ : rien ne part vers une adresse absente de cette liste. Aucune fonction ne le retire :
  -- ouvrir les envois à de vrais clients demandera une migration.
  essai boolean not null default true,
  adresses_essai text[] not null default '{}' check (cardinality(adresses_essai) <= 20),
  -- Nouveaux e-mails par jour (UTC, comme les quotas des prestataires), essai ou non.
  plafond_jour integer not null default 10 check (plafond_jour between 0 and 10000),
  -- Version de la clé qui sert aux nouveaux liens.
  cle_lien smallint not null default 1,
  modifie_le timestamptz not null default now()
);
insert into public.reglages_courrier default values;
alter table public.reglages_courrier enable row level security;
revoke all on public.reglages_courrier from anon, authenticated;
grant select (mode, relances_client, relances_cabinet, essai, adresses_essai, plafond_jour, modifie_le) on public.reglages_courrier to authenticated;
create policy reglages_courrier_select on public.reglages_courrier for select to authenticated
  using ((select public.est_equipe()) or (select public.is_platform_admin()));

-- L'heure de tout ce fichier. Une seule fonction, pour que les essais puissent avancer le temps.
create function interne.horloge()
returns timestamptz language sql stable set search_path = '' as $$ select now(); $$;

-- 2. Jours et heures ouvrés, heure de Paris.
create function interne.jour_ouvre(p_jour date)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  a integer := extract(year from p_jour);
  c integer := a / 100;
  g integer := a % 19;
  h integer := (c - c / 4 - (8 * c + 13) / 25 + 19 * g + 15) % 30;
  i integer := h - (h / 28) * (1 - (29 / (h + 1)) * ((21 - g) / 11));
  l integer := i - ((a + a / 4 + i + 2 - c + c / 4) % 7);
  paques date := make_date(a, 3 + (l + 40) / 44, l + 28 - 31 * ((3 + (l + 40) / 44) / 4));
begin
  return extract(isodow from p_jour) < 6
    and to_char(p_jour, 'MM-DD') not in ('01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25')
    and p_jour not in (paques + 1, paques + 39, paques + 50);
end;
$$;

create function interne.heure_ouvree(p timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select interne.jour_ouvre((p at time zone 'Europe/Paris')::date)
    and (p at time zone 'Europe/Paris')::time >= '09:00' and (p at time zone 'Europe/Paris')::time < '18:00';
$$;

-- Le premier instant ouvré à partir de celui-ci.
create function interne.creneau(p timestamptz)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  v timestamp := p at time zone 'Europe/Paris';
begin
  if v::time >= '18:00' then v := v::date + 1 + time '09:00';
  elsif v::time < '09:00' then v := v::date + time '09:00';
  end if;
  while not interne.jour_ouvre(v::date) loop
    v := v::date + 1 + time '09:00';
  end loop;
  return v at time zone 'Europe/Paris';
end;
$$;

-- 3. Le lien du client. Il est recalculé pour chaque e-mail, jamais conservé : HMAC d'une graine aléatoire propre à
--    chaque lien, avec une clé gardée au coffre. Il faut les deux pour le retrouver. La vérification, elle, ne se
--    sert que de l'empreinte : changer ou retirer une clé ne ferme donc aucun lien en cours.
create table interne.graines_lien (
  lien_id uuid primary key references public.liens_client (id) on delete cascade,
  graine bytea not null default extensions.gen_random_bytes(32),
  cle smallint not null
);
alter table interne.graines_lien enable row level security;
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'legalgo_lien_1');

create function interne.jeton_du_lien(p_lien_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select encode(extensions.hmac(convert_to('lien:' || g.lien_id || ':', 'UTF8') || g.graine, convert_to(s.decrypted_secret, 'UTF8'), 'sha256'), 'hex')
  from interne.graines_lien g join vault.decrypted_secrets s on s.name = 'legalgo_lien_' || g.cle
  where g.lien_id = p_lien_id;
$$;

-- Nouvelle clé pour les liens à venir. Les liens ouverts continuent ; l'ancienne ne sert plus qu'à les renvoyer.
create function interne.tourner_cle_lien()
returns smallint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v smallint;
begin
  update public.reglages_courrier set cle_lien = cle_lien + 1 where id returning cle_lien into v;
  perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'legalgo_lien_' || v);
  return v;
end;
$$;

create function interne.nouveau_lien(p_dossier public.dossiers)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_jeton text;
begin
  update public.liens_client set revoque_le = now() where dossier_id = p_dossier.id and revoque_le is null;
  -- L'empreinte dépend de la graine, qui dépend du lien : provisoire le temps de cette transaction.
  insert into public.liens_client (id, dossier_id, cabinet_id, empreinte, created_by)
  values (v_id, p_dossier.id, p_dossier.cabinet_id, 'a_venir:' || v_id, auth.uid());
  insert into interne.graines_lien (lien_id, cle) select v_id, cle_lien from public.reglages_courrier;
  v_jeton := interne.jeton_du_lien(v_id);
  if v_jeton is null then
    raise exception 'Clé des liens absente du coffre.';
  end if;
  update public.liens_client set empreinte = interne.empreinte(v_jeton) where id = v_id;
  perform interne.journaliser(p_dossier.cabinet_id, p_dossier.id, 'utilisateur', 'metier', 'lien_client_cree',
    'Lien sécurisé créé pour le client. Tout lien précédent ne fonctionne plus.', null);
  return v_jeton;
end;
$$;

create or replace function public.creer_lien_client(p_dossier_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.dossiers;
begin
  if not public.est_equipe() then
    raise exception 'Réservé à l''équipe Légalgo.' using errcode = '42501';
  end if;
  select * into v from public.dossiers where id = p_dossier_id and contact_autorise for update;
  if not found then
    raise exception 'Le cabinet n''a pas autorisé Légalgo à contacter son client.' using errcode = 'P0001';
  end if;
  return interne.nouveau_lien(v);
end;
$$;

-- 4. Le collaborateur du cabinet qui reçoit les messages. Vide : la personne qui a confié la formalité.
alter table public.dossiers
  add column collaborateur uuid references auth.users (id) on delete set null,
  add column relances_en_pause boolean not null default false;
create index dossiers_collaborateur_idx on public.dossiers (collaborateur);

create function interne.collaborateur(p_dossier public.dossiers, out user_id uuid, out nom text, out email text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, m.nom, u.email::text
  from public.cabinet_members m join auth.users u on u.id = m.user_id
  where m.cabinet_id = p_dossier.cabinet_id and m.user_id in (p_dossier.collaborateur, p_dossier.created_by)
  order by m.user_id = p_dossier.collaborateur desc nulls last
  limit 1;
$$;

-- 5. Communications. Chaque date est un fait : préparée, acceptée par le prestataire, remise, refusée.
create table public.communications (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  destinataire text not null check (destinataire in ('client', 'cabinet')),
  -- Cabinet : la personne à qui l'on écrit. Une relance ne réunit que des dossiers de cette même personne.
  user_id uuid references auth.users (id) on delete set null,
  genre text not null check (genre in ('demande', 'relance')),
  etat text not null default 'preparee'
    check (etat in ('preparee', 'en_cours', 'envoyee', 'remise', 'echec', 'incertaine', 'annulee')),
  adresse text check (char_length(adresse) <= 254),
  -- Un code d'une liste fermée, jamais le texte du prestataire : il pourrait contenir une adresse.
  motif text check (motif ~ '^[a-z_]{2,40}$'),
  preparee_par uuid references auth.users (id) on delete set null,
  preparee_le timestamptz not null default interne.horloge(),
  pas_avant timestamptz not null default interne.horloge(),
  essais smallint not null default 0,
  premier_essai_le timestamptz,
  pris_le timestamptz,
  envoyee_le timestamptz,
  remise_le timestamptz,
  echec_le timestamptz,
  prestataire text check (prestataire ~ '^[a-z]{2,30}$'),
  reference text check (char_length(reference) <= 200),
  -- Partie en mode essai : écrit au moment de l'envoi, jamais changé ensuite.
  essai boolean not null default false
);
create index communications_premier_essai_idx on public.communications (premier_essai_le) where premier_essai_le is not null;
create index communications_a_envoyer_idx on public.communications (pas_avant) where etat = 'preparee';
create index communications_en_cours_idx on public.communications (pris_le) where etat = 'en_cours';
create index communications_problemes_idx on public.communications (preparee_le desc) where etat in ('echec', 'incertaine');
create index communications_cabinet_id_idx on public.communications (cabinet_id);
create index communications_user_id_idx on public.communications (user_id);
create index communications_preparee_par_idx on public.communications (preparee_par);
create index communications_reference_idx on public.communications (prestataire, reference) where reference is not null;

-- Ce que couvre une communication. L'unicité interdit deux fois la même relance ou le même envoi.
create table public.communication_demandes (
  communication_id uuid not null references public.communications (id) on delete cascade,
  demande_id uuid not null references public.demandes (id) on delete cascade,
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  rang smallint not null,
  reprise smallint not null default 0,
  primary key (communication_id, demande_id),
  constraint communication_unique unique (demande_id, rang, reprise)
);
create index communication_demandes_dossier_id_idx on public.communication_demandes (dossier_id);

create function interne.retirer_communication_vide()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.communications c where c.id = old.communication_id
    and not exists (select 1 from public.communication_demandes d where d.communication_id = c.id);
  return null;
end;
$$;
create trigger communication_demandes_retrait after delete on public.communication_demandes
  for each row execute function interne.retirer_communication_vide();

-- 6. Relances : une ligne par demande partie avec les envois actifs. `prochaine_le` est la seule chose recherchée.
create table public.relances (
  demande_id uuid primary key references public.demandes (id) on delete cascade,
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  destinataire text not null check (destinataire in ('client', 'cabinet')),
  -- attente : pas encore envoyée. epuisee : toutes parties, à une personne d'agir.
  etat text not null default 'attente' check (etat in ('attente', 'active', 'pause', 'terminee', 'epuisee', 'arretee')),
  motif text check (motif ~ '^[a-z_]{2,40}$'),
  rang smallint not null default 0,
  envoyee_le timestamptz,
  derniere_le timestamptz,
  prochaine_le timestamptz,
  -- Un document vient d'arriver sans dire à quoi il répond : on attend que le moteur l'ait examiné.
  a_revoir boolean not null default false,
  repondue_le timestamptz,
  complete_le timestamptz
);
create index relances_dues_idx on public.relances (prochaine_le) where etat = 'active' and prochaine_le is not null;
create index relances_dossier_id_idx on public.relances (dossier_id);
create index relances_cabinet_id_idx on public.relances (cabinet_id);

-- 7. Ce qui demande une personne. Le moteur en tient compte dans la file de travail.
create table public.alertes_courrier (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  demande_id uuid references public.demandes (id) on delete cascade,
  destinataire text not null check (destinataire in ('client', 'cabinet')),
  genre text not null check (genre in ('adresse_refusee', 'indesirable', 'envoi_impossible', 'envoi_incertain',
    'relances_epuisees', 'reponse_email', 'destinataire_absent', 'hors_essai')),
  creee_le timestamptz not null default now(),
  reglee_le timestamptz
);
create unique index alertes_courrier_ouvertes on public.alertes_courrier (dossier_id, destinataire, genre, demande_id) nulls not distinct where reglee_le is null;
create index alertes_courrier_cabinet_id_idx on public.alertes_courrier (cabinet_id);
create index alertes_courrier_demande_id_idx on public.alertes_courrier (demande_id);
create trigger alertes_courrier_suivi after insert or update on public.alertes_courrier
  for each row execute function interne.perimer_suivi('dossier_id');

alter table public.communications enable row level security;
alter table public.communication_demandes enable row level security;
alter table public.relances enable row level security;
alter table public.alertes_courrier enable row level security;
revoke all on public.communications, public.communication_demandes, public.relances, public.alertes_courrier from anon, authenticated;
grant select on public.communications, public.communication_demandes, public.relances, public.alertes_courrier to authenticated;
create policy communications_select on public.communications for select to authenticated
  using ((select public.est_equipe()) or (select public.is_platform_admin()));
create policy communication_demandes_select on public.communication_demandes for select to authenticated
  using ((select public.est_equipe()) or (select public.is_platform_admin()));
create policy relances_select on public.relances for select to authenticated
  using ((select public.est_equipe()) or (select public.is_platform_admin()));
-- Le cabinet peut recalculer le résumé de ses dossiers : il lit donc le genre des alertes, rien de plus.
create policy alertes_courrier_select on public.alertes_courrier for select to authenticated
  using (cabinet_id = (select public.current_cabinet_id()) or (select public.est_equipe()) or (select public.is_platform_admin()));

create function interne.alerter(p_dossier_id uuid, p_destinataire text, p_genre text, p_demande_id uuid default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.alertes_courrier (dossier_id, cabinet_id, demande_id, destinataire, genre)
  select id, cabinet_id, p_demande_id, p_destinataire, p_genre from public.dossiers where id = p_dossier_id
  on conflict do nothing;
$$;

-- 8. Ce qui reste vraiment à fournir pour une demande : rien reçu, pas redemandé depuis, pas déjà accepté par le moteur.
alter table public.suivi_dossiers add column acquis uuid[] not null default '{}';

create function interne.elements_restants(p_demande_id uuid)
returns setof public.demande_elements
language sql
stable
security definer
set search_path = ''
as $$
  select e.* from public.demandes q
  join public.demande_elements e on e.demande_id = q.id
  join public.suivi_dossiers s on s.dossier_id = q.dossier_id
  where q.id = p_demande_id and q.annulee_le is null
    and not e.id = any (s.acquis)
    and case e.genre
      when 'document' then not exists (select 1 from public.documents d where d.element_id = e.id)
      else not exists (
        select 1 from public.informations i
        where i.dossier_id = e.dossier_id and i.code = e.code and i.updated_at >= e.created_at)
    end
    and not exists (
      select 1 from public.demande_elements p join public.demandes r on r.id = p.demande_id
      where p.dossier_id = e.dossier_id and p.code = e.code and r.destinataire = q.destinataire
        and r.annulee_le is null and r.id <> q.id and (r.created_at, r.id) > (q.created_at, q.id));
$$;

-- 9. La prochaine échéance, comptée depuis l'envoi accepté. Après la dernière relance : un jour, puis l'alerte.
create function interne.programmer(p_demande_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.relances r
  set prochaine_le = case
    when r.envoyee_le is null then null
    when r.rang >= cardinality(d.delais) then interne.creneau(greatest(coalesce(r.derniere_le, r.envoyee_le) + interval '1 day', interne.horloge()))
    else interne.creneau(greatest(
      -- Le cabinet reçoit tout le matin, pour réunir ses relances du jour.
      case r.destinataire when 'cabinet'
        then ((r.envoyee_le at time zone 'Europe/Paris')::date + d.delais[r.rang + 1] + time '09:00') at time zone 'Europe/Paris'
        else ((r.envoyee_le at time zone 'Europe/Paris') + make_interval(days => d.delais[r.rang + 1])) at time zone 'Europe/Paris' end,
      r.derniere_le + interval '2 days', interne.horloge()))
    end, a_revoir = false
  from (select case x.destinataire when 'client' then g.relances_client else g.relances_cabinet end as delais, x.demande_id
        from public.relances x, public.reglages_courrier g where x.demande_id = p_demande_id) d
  where r.demande_id = d.demande_id and r.etat = 'active';
$$;

-- 10. Réveiller la fonction d'envoi. Rien de secret dans l'appel : une heure et sa signature.
--     Le rattrapage n'existe que lorsqu'un envoi est en attente ; `battement` le retire ensuite.
create function interne.reveiller_courrier()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_cle text;
  v_heure text := floor(extract(epoch from clock_timestamp()))::text;
begin
  if (select mode from public.reglages_courrier) <> 'actif' then
    return;
  end if;
  if not exists (select 1 from cron.job where jobname = 'courrier-rattrapage') then
    perform cron.schedule('courrier-rattrapage', '*/5 * * * *', 'select interne.battement()');
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'legalgo_courrier_url';
  select decrypted_secret into v_cle from vault.decrypted_secrets where name = 'legalgo_courrier';
  if v_url is null or v_cle is null then
    return;
  end if;
  perform net.http_post(
    url := v_url || '/envoyer', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-legalgo-heure', v_heure,
      'x-legalgo-signature', encode(extensions.hmac('reveil:' || v_heure, v_cle, 'sha256'), 'hex')),
    timeout_milliseconds := 30000);
end;
$$;

-- 11. Préparer l'envoi d'une demande que l'équipe vient de valider, dans la même transaction.
create function interne.preparer_envoi(p_dossier_id uuid, p_destinataire text, p_demandes uuid[], p_nouveau_lien boolean default false)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.dossiers;
  v_lien public.liens_client;
  v_personne uuid;
  v_id uuid;
begin
  if (select mode from public.reglages_courrier) = 'manuel' or cardinality(p_demandes) = 0 then
    return false;
  end if;
  select * into d from public.dossiers where id = p_dossier_id;
  insert into public.relances (demande_id, dossier_id, cabinet_id, destinataire, etat, motif)
  select x, d.id, d.cabinet_id, p_destinataire, case when d.relances_en_pause then 'pause' else 'attente' end,
    case when d.relances_en_pause then 'dossier' end
  from unnest(p_demandes) x on conflict (demande_id) do nothing;

  if p_destinataire = 'client' then
    select * into v_lien from public.liens_client where dossier_id = d.id and revoque_le is null;
    -- Un lien ancien ne peut pas être recalculé, un lien presque expiré ne couvrirait pas les relances.
    if p_nouveau_lien or v_lien.id is null or v_lien.expire_le < now() + interval '15 days' or interne.jeton_du_lien(v_lien.id) is null then
      perform interne.nouveau_lien(d);
    end if;
  else
    v_personne := (interne.collaborateur(d)).user_id;
    if v_personne is null then
      perform interne.alerter(d.id, 'cabinet', 'destinataire_absent', p_demandes[1]);
      return false;
    end if;
  end if;

  insert into public.communications (cabinet_id, destinataire, user_id, genre, preparee_par)
  values (d.cabinet_id, p_destinataire, case when p_destinataire = 'cabinet' then v_personne end, 'demande', auth.uid())
  returning id into v_id;
  insert into public.communication_demandes (communication_id, demande_id, dossier_id, rang, reprise)
  select v_id, x, d.id, 0,
    coalesce((select max(c.reprise) + 1 from public.communication_demandes c where c.demande_id = x and c.rang = 0), 0)
  from unnest(p_demandes) x;
  perform interne.reveiller_courrier();
  return true;
end;
$$;

create function interne.demande_creee()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  q record;
begin
  -- Par instruction : les éléments sont tous là, et une autre demande peut avoir repris les mêmes sujets.
  for q in select distinct e.demande_id, e.dossier_id, x.destinataire from nouveaux e join public.demandes x on x.id = e.demande_id
    where not exists (select 1 from public.relances y where y.demande_id = e.demande_id)
  loop
    perform interne.preparer_envoi(q.dossier_id, q.destinataire, array[q.demande_id]);
    perform interne.reviser_relances(q.dossier_id);
  end loop;
  return null;
end;
$$;

-- 12. Un fait nouveau : ce qui est complet s'arrête aussitôt, dans la transaction de ce fait.
create function interne.reviser_relances(p_dossier_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.relances;
  v_pret boolean;
begin
  for r in
    select * from public.relances where dossier_id = p_dossier_id and etat <> 'terminee' order by demande_id for update
  loop
    if not exists (select 1 from interne.elements_restants(r.demande_id)) then
      update public.relances set etat = 'terminee', motif = null, prochaine_le = null, a_revoir = false, complete_le = now()
      where demande_id = r.demande_id;
      update public.alertes_courrier set reglee_le = now() where demande_id = r.demande_id and reglee_le is null;
    elsif r.a_revoir and r.etat = 'active' then
      select not perime and action <> 'lire' into v_pret from public.suivi_dossiers where dossier_id = p_dossier_id;
      if v_pret then
        perform interne.programmer(r.demande_id);
      end if;
    end if;
  end loop;
  -- Une communication encore en attente et devenue sans objet ne partira pas.
  update public.communications c set etat = 'annulee', motif = 'plus_rien_a_demander'
  where c.etat = 'preparee' and exists (select 1 from public.communication_demandes x where x.communication_id = c.id and x.dossier_id = p_dossier_id)
    and not exists (
      select 1 from public.communication_demandes x
      join public.relances l on l.demande_id = x.demande_id and l.etat not in ('terminee', 'arretee')
      where x.communication_id = c.id);
end;
$$;

create trigger demande_elements_envoi after insert on public.demande_elements
  referencing new table as nouveaux for each statement execute function interne.demande_creee();

create function interne.fait_recu()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.relances where dossier_id = new.dossier_id and etat <> 'terminee') then
    return null;
  end if;
  -- « Réponse reçue » : la personne à qui l'on a écrit a vraiment donné quelque chose.
  if new.origine in ('client', 'cabinet') then
    update public.relances r set repondue_le = now()
    where r.dossier_id = new.dossier_id and r.destinataire = new.origine and r.repondue_le is null and r.envoyee_le is not null
      and exists (
        select 1 from public.demande_elements e where e.demande_id = r.demande_id
          and case tg_table_name when 'documents' then e.id::text = to_jsonb(new) ->> 'element_id' else e.code = to_jsonb(new) ->> 'code' end);
  end if;
  perform interne.reviser_relances(new.dossier_id);
  return null;
end;
$$;
create trigger documents_relances after insert on public.documents for each row execute function interne.fait_recu();
create trigger informations_relances after insert or update on public.informations for each row execute function interne.fait_recu();

create function interne.demande_annulee()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform interne.reviser_relances(new.dossier_id);
  return null;
end;
$$;
create trigger demandes_relances after update of annulee_le on public.demandes
  for each row when (new.annulee_le is not null and old.annulee_le is null) execute function interne.demande_annulee();

-- Autorisation retirée : relances arrêtées et e-mails en attente annulés, avec elle.
create function interne.autorisation_retiree()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.relances set etat = 'arretee', motif = 'autorisation_retiree', prochaine_le = null, a_revoir = false
  where dossier_id = new.id and destinataire = 'client' and etat not in ('terminee', 'arretee');
  update public.communications c set etat = 'annulee', motif = 'autorisation_retiree'
  where c.etat = 'preparee' and c.destinataire = 'client'
    and exists (select 1 from public.communication_demandes x where x.communication_id = c.id and x.dossier_id = new.id);
  update public.alertes_courrier set reglee_le = now() where dossier_id = new.id and destinataire = 'client' and reglee_le is null;
  return null;
end;
$$;
create trigger dossiers_autorisation after update of contact_autorise on public.dossiers
  for each row when (old.contact_autorise is true and new.contact_autorise is not true) execute function interne.autorisation_retiree();

-- 13. Le battement : cherche les relances dues, jamais les dossiers.
create function interne.battement()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_maintenant timestamptz := interne.horloge();
  v_ouvre boolean := interne.heure_ouvree(v_maintenant);
  v_fin timestamptz := ((v_maintenant at time zone 'Europe/Paris')::date + time '18:00') at time zone 'Europe/Paris';
  r record;
  l record;
  v_id uuid;
  v_nombre integer := 0;
  v_personne uuid;
  d public.dossiers;
begin
  if (select mode from public.reglages_courrier) <> 'actif' or not pg_try_advisory_xact_lock(hashtextextended('courrier:battement', 0)) then
    return 0;
  end if;

  -- a. Envois pris puis interrompus : repris si le prestataire peut encore reconnaître le doublon, sinon à une personne.
  for r in
    select id, premier_essai_le, interne.reprenable_jusqu_au(c) as limite from public.communications c
    where etat = 'en_cours' and pris_le < v_maintenant - interval '3 minutes' for update skip locked
  loop
    if v_maintenant < r.limite then
      update public.communications set etat = 'preparee', douteux = true, pas_avant = v_maintenant where id = r.id;
    else
      perform interne.declarer_incertaine(r.id);
    end if;
  end loop;

  -- b. Relances arrivées à échéance.
  for r in
    select * from public.relances where etat = 'active' and prochaine_le <= v_maintenant
    order by prochaine_le, demande_id limit 500 for update skip locked
  loop
    -- Déjà réunie avec une autre au tour précédent.
    continue when not exists (select 1 from public.relances where demande_id = r.demande_id and etat = 'active' and prochaine_le <= v_maintenant);
    if not v_ouvre then
      update public.relances set prochaine_le = interne.creneau(v_maintenant) where demande_id = r.demande_id;
      continue;
    end if;
    if r.rang >= (select cardinality(case r.destinataire when 'client' then relances_client else relances_cabinet end) from public.reglages_courrier) then
      update public.relances set etat = 'epuisee', prochaine_le = null where demande_id = r.demande_id;
      perform interne.alerter(r.dossier_id, r.destinataire, 'relances_epuisees', r.demande_id);
      continue;
    end if;
    select * into d from public.dossiers where id = r.dossier_id;
    if r.destinataire = 'cabinet' then
      v_personne := (interne.collaborateur(d)).user_id;
      if v_personne is null then
        update public.relances set etat = 'arretee', motif = 'destinataire_absent', prochaine_le = null where demande_id = r.demande_id;
        perform interne.alerter(d.id, 'cabinet', 'destinataire_absent', r.demande_id);
        continue;
      end if;
    end if;

    -- Un seul e-mail : client, les demandes de ce dossier ; cabinet, celles des dossiers suivis par la même personne.
    v_id := null;
    for l in
      select x.demande_id, x.dossier_id, x.rang,
        (s.perime and exists (select 1 from public.documents f where f.dossier_id = x.dossier_id and f.element_id is null and f.created_at > x.envoyee_le))
          or s.action = 'lire' as doute
      from public.relances x
      join public.dossiers y on y.id = x.dossier_id
      join public.suivi_dossiers s on s.dossier_id = x.dossier_id
      where x.etat = 'active' and x.prochaine_le < v_fin and x.cabinet_id = r.cabinet_id and x.destinataire = r.destinataire
        and x.rang < (select cardinality(case r.destinataire when 'client' then relances_client else relances_cabinet end) from public.reglages_courrier)
        and case r.destinataire when 'client' then x.dossier_id = r.dossier_id
          else (interne.collaborateur(y)).user_id = v_personne end
      order by x.demande_id for update of x skip locked
    loop
      if l.doute then
        update public.relances set prochaine_le = null, a_revoir = true where demande_id = l.demande_id;
        continue;
      end if;
      if v_id is null then
        insert into public.communications (cabinet_id, destinataire, user_id, genre)
        values (r.cabinet_id, r.destinataire, case when r.destinataire = 'cabinet' then v_personne end, 'relance')
        returning id into v_id;
        v_nombre := v_nombre + 1;
      end if;
      insert into public.communication_demandes (communication_id, demande_id, dossier_id, rang) values (v_id, l.demande_id, l.dossier_id, l.rang + 1);
      update public.relances set rang = l.rang + 1, prochaine_le = null where demande_id = l.demande_id;
    end loop;
  end loop;

  -- c. Quelque chose à envoyer : un réveil. Plus rien en attente : le rattrapage disparaît.
  if exists (select 1 from public.communications where etat = 'preparee' and pas_avant <= v_maintenant) then
    perform interne.reveiller_courrier();
  elsif not exists (select 1 from public.communications where etat in ('preparee', 'en_cours')) then
    perform cron.unschedule(jobid) from cron.job where jobname = 'courrier-rattrapage';
  end if;
  return v_nombre;
end;
$$;

-- 14. Échanges avec la fonction d'envoi. Sa clé ne sert qu'à elle : elle n'ouvre ni le portail ni les lectures.
create function interne.lire_ordre_courrier(p_ordre text, p_signature text, p_operation text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cle text;
  v jsonb;
begin
  select decrypted_secret into v_cle from vault.decrypted_secrets where name = 'legalgo_courrier';
  if v_cle is null or p_signature is null or p_signature <> encode(extensions.hmac(p_ordre, v_cle, 'sha256'), 'hex') then
    raise exception 'Opération réservée au serveur.' using errcode = '42501';
  end if;
  v := p_ordre::jsonb;
  if (v ->> 'operation') is distinct from p_operation or auth.uid() is not null
    or abs(extract(epoch from now()) - coalesce((v ->> 'emis_le')::numeric, 0)) > 300 then
    raise exception 'Opération réservée au serveur.' using errcode = '42501';
  end if;
  return v;
end;
$$;

-- douteux : un essai est resté sans réponse. Retenter n'est sûr que tant que le prestataire reconnaît l'envoi.
alter table public.communications add column memoire_minutes integer not null default 0, add column douteux boolean not null default false;
-- Le premier créneau ouvré après la remise à zéro des quotas, à minuit UTC.
create function interne.demain(p timestamptz)
returns timestamptz language sql stable set search_path = '' as $$
  select interne.creneau(date_trunc('day', p, 'UTC') + interval '1 day 5 minutes');
$$;

create function interne.reprenable_jusqu_au(c public.communications)
returns timestamptz language sql immutable set search_path = '' as $$
  -- Cinq minutes de marge avant que le prestataire n'oublie cet envoi.
  select coalesce(c.premier_essai_le, c.pris_le) + make_interval(mins => greatest(c.memoire_minutes - 5, 0));
$$;

create function interne.noter_courrier(p_id uuid, p_type text, p_categorie text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.communications;
  x record;
  v_qui text;
begin
  select * into c from public.communications where id = p_id;
  v_qui := case c.destinataire when 'client' then 'client' else 'cabinet' end;
  for x in
    select k.dossier_id, (array_agg(k.demande_id order by k.demande_id))[1] as demande_id, max(k.rang) as rang
    from public.communication_demandes k where k.communication_id = p_id group by k.dossier_id
  loop
    perform interne.journaliser(c.cabinet_id, x.dossier_id, 'systeme', p_categorie,
      case when p_type = 'courriel_envoye' and x.rang > 0 then 'relance_envoyee' else p_type end,
      case p_type
        when 'courriel_envoye' then case when x.rang = 0 then 'E-mail de demande envoyé au ' || v_qui || '.' else 'Relance n° ' || x.rang || ' envoyée au ' || v_qui || '.' end
        when 'courriel_remis' then 'E-mail remis au serveur de messagerie du ' || v_qui || '.'
        when 'courriel_incertain' then 'Envoi au ' || v_qui || ' interrompu : impossible de savoir s''il est parti.'
        else 'E-mail au ' || v_qui || ' non remis.' end,
      jsonb_strip_nulls(jsonb_build_object('communication_id', c.id, 'demande_id', x.demande_id, 'rang', x.rang, 'motif', c.motif, 'essais', c.essais, 'prestataire', c.prestataire)));
  end loop;
end;
$$;

create function interne.alerter_communication(p_id uuid, p_genre text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  x record;
begin
  for x in
    select k.dossier_id, k.demande_id, c.destinataire from public.communication_demandes k join public.communications c on c.id = k.communication_id
    join public.relances r on r.demande_id = k.demande_id and r.etat not in ('terminee', 'arretee')
    where c.id = p_id order by k.demande_id
  loop
    update public.relances set etat = 'arretee', motif = p_genre, prochaine_le = null, a_revoir = false where demande_id = x.demande_id;
    perform interne.alerter(x.dossier_id, x.destinataire, p_genre, x.demande_id);
  end loop;
end;
$$;

create function interne.declarer_incertaine(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.communications set etat = 'incertaine', motif = 'interrompu' where id = p_id;
  perform interne.noter_courrier(p_id, 'courriel_incertain', 'systeme');
  perform interne.alerter_communication(p_id, 'envoi_incertain');
end;
$$;

-- Le prestataire a accepté : c'est d'ici, et d'ici seulement, que partent les délais.
create function interne.accepter_envoi(p_id uuid, p_le timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  x record;
begin
  update public.communications set etat = 'envoyee', envoyee_le = p_le, motif = null where id = p_id and envoyee_le is null;
  if not found then
    return;
  end if;
  for x in select k.demande_id, k.dossier_id, k.rang from public.communication_demandes k where k.communication_id = p_id order by k.demande_id loop
    update public.relances set
      envoyee_le = case when x.rang = 0 then p_le else envoyee_le end,
      derniere_le = case when x.rang > 0 then p_le end,
      etat = case when etat = 'attente' or (etat = 'arretee' and motif = 'envoi_incertain') then 'active' else etat end,
      motif = case when etat = 'arretee' and motif = 'envoi_incertain' then null else motif end
    where demande_id = x.demande_id;
    update public.alertes_courrier set reglee_le = now()
    where demande_id = x.demande_id and genre in ('envoi_incertain', 'envoi_impossible') and reglee_le is null;
    perform interne.programmer(x.demande_id);
  end loop;
  perform interne.noter_courrier(p_id, 'courriel_envoye', 'metier');
end;
$$;

-- Prendre un envoi, un seul, et tout revérifier juste avant. Rend de quoi écrire l'e-mail, ou null s'il n'y a rien.
create function public.courrier_prendre(p_ordre text, p_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre_courrier(p_ordre, p_signature, 'courrier_prendre');
  v_maintenant timestamptz := interne.horloge();
  v_id uuid;
  c public.communications;
  d public.dossiers;
  v_lien uuid;
  v_adresse text;
  v_prenom text;
  v_dossiers jsonb;
  v_personne record;
  g public.reglages_courrier;
begin
  -- Une prise à la fois : deux appels simultanés ne peuvent pas dépasser ensemble le plafond du jour.
  perform pg_advisory_xact_lock(hashtextextended('courrier:prise', 0));
  loop
    -- Partagé : une suspension générale attend la fin de cette prise, puis plus rien ne part.
    select * into g from public.reglages_courrier where mode = 'actif' for share;
    if not found then
      return null;
    end if;
    select id into v_id from public.communications where etat = 'preparee' and pas_avant <= v_maintenant
      and not coalesce(v -> 'vus', '[]') ? id::text
    order by pas_avant, id limit 1;
    if v_id is null then
      return null;
    end if;
    -- Les dossiers d'abord, puis l'envoi : le même ordre que le retrait d'une autorisation.
    perform 1 from public.dossiers where id in (select dossier_id from public.communication_demandes where communication_id = v_id) order by id for share;
    select * into c from public.communications where id = v_id and etat = 'preparee' for update skip locked;
    if not found then
      -- Prise par un autre appel : il s'en charge.
      v := jsonb_set(v, '{vus}', coalesce(v -> 'vus', '[]') || to_jsonb(v_id::text));
      continue;
    end if;
    if c.douteux and v_maintenant >= interne.reprenable_jusqu_au(c) then
      -- Resté en attente trop longtemps (suspension, panne) : le prestataire ne reconnaîtrait plus le doublon.
      perform interne.declarer_incertaine(c.id);
      continue;
    end if;
    if c.genre = 'relance' and not interne.heure_ouvree(v_maintenant) then
      update public.communications set pas_avant = interne.creneau(v_maintenant) where id = c.id;
      continue;
    end if;

    -- Seulement ce qui reste à fournir, dossier par dossier.
    select jsonb_agg(z.ligne order by z.ref) into v_dossiers from (
      select y.ref, jsonb_build_object('ref', y.ref, 'nom', coalesce(nullif(y.company_name, ''), y.client_full_name),
        'formalite', (select label from public.formality_types where code = y.formality_type), 'id', y.id,
        'elements', jsonb_agg(case e.genre when 'question' then 'Une question de l''équipe' else e.libelle end order by k.demande_id, e.rang)) as ligne
      from public.communication_demandes k
      join public.dossiers y on y.id = k.dossier_id
      join public.relances r on r.demande_id = k.demande_id
        and (r.etat in ('attente', 'active') or (c.genre = 'demande' and r.etat = 'pause'))
      cross join lateral interne.elements_restants(k.demande_id) e
      where k.communication_id = c.id group by y.id) z;
    if v_dossiers is null then
      update public.communications set etat = 'annulee', motif = 'plus_rien_a_demander' where id = c.id;
      continue;
    end if;

    v_lien := null;
    if c.destinataire = 'client' then
      select y.* into d from public.dossiers y join public.communication_demandes k on k.dossier_id = y.id where k.communication_id = c.id limit 1;
      select id into v_lien from public.liens_client where dossier_id = d.id and revoque_le is null and expire_le > now();
      if d.contact_autorise is not true or v_lien is null or interne.jeton_du_lien(v_lien) is null then
        -- Sans lien valable, le moteur demande déjà à l'équipe d'en refaire un.
        update public.communications set etat = 'annulee', motif = case when d.contact_autorise is not true then 'autorisation_retiree' else 'lien_ferme' end where id = c.id;
        update public.relances set etat = 'arretee', motif = case when d.contact_autorise is not true then 'autorisation_retiree' else 'lien_ferme' end, prochaine_le = null
        where etat not in ('terminee', 'arretee') and demande_id in (select demande_id from public.communication_demandes where communication_id = c.id);
        continue;
      end if;
      v_adresse := d.client_email;
      v_prenom := split_part(trim(d.client_full_name), ' ', 1);
    else
      select m.nom, u.email into v_personne from public.cabinet_members m join auth.users u on u.id = m.user_id
      where m.user_id = c.user_id and m.cabinet_id = c.cabinet_id;
      if not found then
        update public.communications set etat = 'annulee', motif = 'destinataire_absent' where id = c.id;
        perform interne.alerter_communication(c.id, 'destinataire_absent');
        continue;
      end if;
      v_adresse := v_personne.email;
      v_prenom := split_part(trim(coalesce(v_personne.nom, '')), ' ', 1);
    end if;

    if g.essai and not lower(v_adresse) = any (g.adresses_essai) then
      if c.douteux then
        perform interne.declarer_incertaine(c.id);
        continue;
      end if;
      update public.communications set etat = 'annulee', motif = 'hors_essai' where id = c.id;
      perform interne.alerter_communication(c.id, 'hors_essai');
      continue;
    end if;
    -- Un envoi déjà tenté est déjà compté. Au-delà du plafond, le reste attend le lendemain.
    if c.premier_essai_le is null and g.plafond_jour <= (
      select count(*) from public.communications where premier_essai_le >= date_trunc('day', v_maintenant, 'UTC')
        and premier_essai_le < date_trunc('day', v_maintenant, 'UTC') + interval '1 day') then
      update public.communications set pas_avant = interne.demain(v_maintenant), motif = 'plafond_atteint' where id = c.id;
      continue;
    end if;

    update public.communications set etat = 'en_cours', essai = g.essai, motif = null, adresse = v_adresse, pris_le = v_maintenant, essais = essais + 1,
      premier_essai_le = coalesce(premier_essai_le, v_maintenant), prestataire = v ->> 'prestataire',
      memoire_minutes = least(greatest(coalesce((v ->> 'memoire_minutes')::integer, 0), 0), 1440)
    where id = c.id returning * into c;
    return jsonb_build_object('id', c.id, 'essai', c.essais, 'test', g.essai, 'genre', c.genre, 'destinataire', c.destinataire, 'adresse', v_adresse,
      'prenom', v_prenom, 'cabinet', (select name from public.cabinets where id = c.cabinet_id), 'dossiers', v_dossiers,
      'reprise', (select max(reprise) from public.communication_demandes where communication_id = c.id),
      'jeton', case when v_lien is not null then interne.jeton_du_lien(v_lien) end);
  end loop;
end;
$$;

-- Ce qu'a répondu le prestataire. inconnue : pas de réponse, l'e-mail est peut-être parti.
create function public.courrier_conclure(p_ordre text, p_signature text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre_courrier(p_ordre, p_signature, 'courrier_conclure');
  v_issue text := v ->> 'issue';
  v_maintenant timestamptz := interne.horloge();
  v_reprise timestamptz;
  c public.communications;
begin
  select * into c from public.communications where id = (v ->> 'id')::uuid for update;
  if not found then
    return 'inconnue';
  end if;
  if v_issue = 'acceptee' then
    -- Vrai même si un autre essai a pris la suite : le prestataire l'a.
    update public.communications set reference = coalesce(reference, left(v ->> 'reference', 200)) where id = c.id;
    if c.etat <> 'echec' then
      perform interne.accepter_envoi(c.id, v_maintenant);
    end if;
  elsif c.etat <> 'en_cours' or c.essais <> (v ->> 'essai')::smallint then
    return c.etat;
  elsif v_issue = 'reportee' and v ->> 'motif' = 'quota_epuise' and not c.douteux then
    -- Inutile d'insister aujourd'hui : cet envoi et toute la file attendent demain. Il n'est pas parti, il ne compte pas.
    update public.communications set etat = 'preparee', essais = c.essais - 1, motif = 'quota_epuise', premier_essai_le = null where id = c.id;
    update public.communications set pas_avant = interne.demain(v_maintenant)
    where etat = 'preparee' and not douteux and pas_avant < interne.demain(v_maintenant);
  elsif v_issue = 'refusee' or (v_issue = 'reportee' and c.essais >= 6 and not c.douteux) then
    update public.communications set etat = 'echec', echec_le = v_maintenant, motif = coalesce(v ->> 'motif', 'refus_prestataire') where id = c.id;
    perform interne.noter_courrier(c.id, 'courriel_echec', 'metier');
    perform interne.alerter_communication(c.id, case v ->> 'motif' when 'adresse_invalide' then 'adresse_refusee' when 'hors_essai' then 'hors_essai' else 'envoi_impossible' end);
  else
    v_reprise := v_maintenant + (array[5, 10, 60, 240, 720])[least(c.essais, 5)] * interval '1 minute';
    if (v_issue = 'inconnue' or c.douteux) and (v_reprise > interne.reprenable_jusqu_au(c) or c.essais >= 6) then
      perform interne.declarer_incertaine(c.id);
    else
      -- Refus franc et passager : le prochain essai est un premier essai aux yeux du prestataire.
      update public.communications set etat = 'preparee', pas_avant = v_reprise, motif = coalesce(v ->> 'motif', 'interrompu'),
        douteux = c.douteux or v_issue = 'inconnue',
        premier_essai_le = case when v_issue = 'inconnue' or c.douteux then premier_essai_le end
      where id = c.id;
    end if;
  end if;
  return (select etat from public.communications where id = c.id);
end;
$$;

-- 15. Événements du prestataire : reçus deux fois ou dans le désordre, ils donnent le même résultat.
create table interne.evenements_courrier (
  prestataire text not null,
  evenement_id text not null check (char_length(evenement_id) <= 200),
  communication_id uuid references public.communications (id) on delete cascade,
  type text not null,
  survenu_le timestamptz not null,
  recu_le timestamptz not null default now(),
  primary key (prestataire, evenement_id)
);
create index evenements_courrier_communication_id_idx on interne.evenements_courrier (communication_id);
alter table interne.evenements_courrier enable row level security;

-- Une réponse par e-mail : les relances s'arrêtent et une personne lit la réponse.
create function interne.suspendre_apres_reponse(p_demandes uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.relances;
begin
  for r in select * from public.relances where demande_id = any (p_demandes) and etat not in ('terminee', 'arretee') order by demande_id for update loop
    update public.relances set etat = 'pause', motif = 'reponse_email', prochaine_le = null, a_revoir = false,
      repondue_le = coalesce(repondue_le, now()) where demande_id = r.demande_id;
    perform interne.alerter(r.dossier_id, r.destinataire, 'reponse_email', r.demande_id);
  end loop;
end;
$$;

create function public.courrier_evenement(p_ordre text, p_signature text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre_courrier(p_ordre, p_signature, 'courrier_evenement');
  v_type text := v ->> 'type';
  v_le timestamptz := least((v ->> 'survenu_le')::timestamptz, now());
  v_id uuid;
  c public.communications;
begin
  if v_type is null or v_type not in ('acceptee', 'remise', 'refusee', 'retardee', 'plainte', 'reponse', 'reponse_automatique') then
    return 'ignore';
  end if;
  select id into v_id from public.communications
  where id = case when v ->> 'communication_id' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then (v ->> 'communication_id')::uuid end;
  if v_id is null then
    select id into v_id from public.communications where prestataire = v ->> 'prestataire' and reference = v ->> 'reference' limit 1;
  end if;
  if v_id is null then
    return 'ignore';
  end if;
  select * into c from public.communications where id = v_id for update;
  insert into interne.evenements_courrier (prestataire, evenement_id, communication_id, type, survenu_le)
  values (v ->> 'prestataire', v ->> 'evenement_id', c.id, v_type, v_le) on conflict do nothing;
  if not found then
    return 'doublon';
  end if;

  -- Tout événement prouve que le prestataire avait accepté l'e-mail, même si sa réponse s'est perdue.
  if c.envoyee_le is null and c.etat <> 'echec' then
    perform interne.accepter_envoi(c.id, v_le);
  end if;
  if v_type = 'remise' then
    -- Un refus définitif l'emporte toujours, quel que soit l'ordre d'arrivée.
    update public.communications set remise_le = least(remise_le, v_le), etat = case when etat = 'echec' then etat else 'remise' end where id = c.id;
    if c.remise_le is null and c.etat <> 'echec' then
      perform interne.noter_courrier(c.id, 'courriel_remis', 'systeme');
    end if;
  elsif v_type = 'refusee' and c.echec_le is null then
    update public.communications set etat = 'echec', echec_le = v_le, motif = coalesce(v ->> 'motif', 'adresse_refusee') where id = c.id;
    perform interne.noter_courrier(c.id, 'courriel_echec', 'metier');
    -- Une adresse déjà corrigée depuis n'alerte plus personne.
    if not exists (
      select 1 from public.communication_demandes a join public.communication_demandes b on b.demande_id = a.demande_id and b.communication_id <> a.communication_id
      join public.communications n on n.id = b.communication_id and n.preparee_le > c.preparee_le and n.genre = 'demande' and n.etat <> 'annulee'
      where a.communication_id = c.id) then
      perform interne.alerter_communication(c.id, case when coalesce(v ->> 'motif', 'adresse_refusee') = 'adresse_refusee' then 'adresse_refusee' else 'envoi_impossible' end);
    end if;
  elsif v_type = 'plainte' then
    perform interne.alerter_communication(c.id, 'indesirable');
  elsif v_type = 'reponse' then
    perform interne.suspendre_apres_reponse(array(select demande_id from public.communication_demandes where communication_id = c.id));
  end if;
  return 'note';
end;
$$;

-- 16. Gestes de l'équipe.
create function interne.exiger_equipe()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.est_equipe() then
    raise exception 'Réservé à l''équipe Légalgo.' using errcode = '42501';
  end if;
end;
$$;

-- L'interrupteur général. L'équipe suspend et reprend ; seule l'administration met en service ou revient au manuel.
create function public.regler_courrier(p_mode text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_avant text;
  r record;
begin
  select mode into v_avant from public.reglages_courrier for update;
  if p_mode is null or p_mode not in ('manuel', 'actif', 'suspendu') then
    raise exception 'Réglage invalide.' using errcode = '22023';
  end if;
  if not public.is_platform_admin() and not (public.est_equipe() and v_avant <> 'manuel' and p_mode <> 'manuel') then
    raise exception 'Réservé à l''administration.' using errcode = '42501';
  end if;
  if v_avant = p_mode then
    return;
  end if;
  if p_mode = 'actif' and (select count(*) from vault.decrypted_secrets where name in ('legalgo_courrier', 'legalgo_courrier_url')) < 2 then
    raise exception 'Le service d''envoi n''est pas configuré.' using errcode = 'P0001';
  end if;
  update public.reglages_courrier set mode = p_mode, modifie_le = now() where id;
  -- Écrit avant une longue suspension : c'est à une personne de dire s'il faut encore l'envoyer.
  if p_mode = 'actif' then
    for r in select id from public.communications where etat = 'preparee' and preparee_le < interne.horloge() - interval '3 days' for update loop
      update public.communications set etat = 'annulee', motif = 'trop_ancienne' where id = r.id;
      perform interne.alerter_communication(r.id, 'envoi_impossible');
    end loop;
    -- La recherche des échéances n'existe que lorsque les envois sont en service.
    perform cron.schedule('courrier-echeances', '7 * * * *', 'select interne.battement()');
  else
    perform cron.unschedule(jobid) from cron.job where jobname in ('courrier-echeances', 'courrier-rattrapage');
  end if;
  if p_mode = 'manuel' then
    update public.communications set etat = 'annulee', motif = 'retour_au_manuel' where etat = 'preparee';
    update public.relances set etat = 'arretee', motif = 'retour_au_manuel', prochaine_le = null where etat not in ('terminee', 'arretee');
  end if;
  perform interne.journaliser(null, null, 'utilisateur', 'systeme', 'courrier_' || p_mode,
    case p_mode when 'actif' then 'Envois automatiques en service.' when 'suspendu' then 'Tous les envois automatiques sont suspendus.' else 'Envois automatiques arrêtés : messages copiés à la main.' end,
    jsonb_build_object('avant', v_avant));
  if p_mode = 'actif' then
    perform interne.reveiller_courrier();
  end if;
end;
$$;

create function public.regler_relances(p_client smallint[], p_cabinet smallint[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform interne.exiger_equipe();
  if exists (
    select 1 from (values (p_client), (p_cabinet)) t(delais)
    where delais is null or cardinality(delais) not between 1 and 5
      or exists (select 1 from unnest(delais) with ordinality a(j, n) where j is null or j not between 1 and 60 or j <= (delais)[n::integer - 1])
  ) then
    raise exception 'Délais invalides.' using errcode = '22023';
  end if;
  update public.reglages_courrier set relances_client = p_client, relances_cabinet = p_cabinet, modifie_le = now() where id;
  perform interne.programmer(demande_id) from public.relances where etat = 'active' and prochaine_le is not null;
  perform interne.journaliser(null, null, 'utilisateur', 'systeme', 'relances_reglees', 'Délais des relances modifiés.',
    jsonb_build_object('client', p_client, 'cabinet', p_cabinet));
end;
$$;

-- À qui les essais peuvent écrire, et combien par jour. L'administration seule. Le journal ne garde que des nombres.
create function public.regler_essai(p_adresses text[], p_plafond integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_adresses text[] := array(select distinct lower(trim(a)) from unnest(p_adresses) a where trim(a) <> '' order by 1);
begin
  if not public.is_platform_admin() then
    raise exception 'Réservé à l''administration.' using errcode = '42501';
  end if;
  if cardinality(v_adresses) > 20 or p_plafond is null or p_plafond not between 0 and 100
    or exists (select 1 from unnest(v_adresses) a where char_length(a) > 254 or a !~ '^[^@\s,;<>"]+@[^@\s,;<>"]+\.[^@\s,;<>"]+$') then
    raise exception 'Écrivez 20 adresses valables au plus, et un plafond entre 0 et 100.' using errcode = '22023';
  end if;
  update public.reglages_courrier set adresses_essai = v_adresses, plafond_jour = p_plafond, modifie_le = now() where id;
  perform interne.journaliser(null, null, 'utilisateur', 'systeme', 'essai_regle', 'Adresses et plafond des essais modifiés.',
    jsonb_build_object('adresses', cardinality(v_adresses), 'plafond', p_plafond));
end;
$$;

create function public.suspendre_relances(p_dossier_id uuid, p_demande_id uuid, p_pause boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.relances;
  v_cabinet uuid;
begin
  perform interne.exiger_equipe();
  select cabinet_id into v_cabinet from public.dossiers where id = p_dossier_id for update;
  if v_cabinet is null or p_pause is null then
    raise exception 'Dossier introuvable.' using errcode = '42501';
  end if;
  if p_demande_id is null then
    update public.dossiers set relances_en_pause = p_pause where id = p_dossier_id and relances_en_pause <> p_pause;
    if not found then
      return;
    end if;
  end if;
  for r in
    select * from public.relances where dossier_id = p_dossier_id and (p_demande_id is null or demande_id = p_demande_id)
      and etat in ('attente', 'active', 'pause') order by demande_id for update
  loop
    if p_pause and r.etat <> 'pause' then
      update public.relances set etat = 'pause', motif = case when p_demande_id is null then 'dossier' else 'demande' end, prochaine_le = null, a_revoir = false
      where demande_id = r.demande_id;
    elsif not p_pause and r.etat = 'pause' and (p_demande_id is not null or r.motif = 'dossier') then
      update public.relances set etat = case when envoyee_le is null then 'attente' else 'active' end, motif = null where demande_id = r.demande_id;
      update public.alertes_courrier set reglee_le = now() where demande_id = r.demande_id and genre = 'reponse_email' and reglee_le is null;
      perform interne.programmer(r.demande_id);
    end if;
  end loop;
  -- Une relance préparée mais pas encore partie s'arrête aussi. La demande elle-même, validée, part.
  if p_pause then
    update public.relances set rang = rang - 1 where demande_id in (
      select k.demande_id from public.communication_demandes k join public.communications c on c.id = k.communication_id
      where c.etat = 'preparee' and c.genre = 'relance' and k.dossier_id = p_dossier_id and (p_demande_id is null or k.demande_id = p_demande_id));
    delete from public.communication_demandes k using public.communications c
    where c.id = k.communication_id and c.etat = 'preparee' and c.genre = 'relance' and k.dossier_id = p_dossier_id and (p_demande_id is null or k.demande_id = p_demande_id);
  end if;
  perform interne.journaliser(v_cabinet, p_dossier_id, 'utilisateur', 'systeme', case when p_pause then 'relances_pause' else 'relances_reprises' end,
    case when p_pause then 'Relances mises en pause.' else 'Relances reprises.' end, jsonb_strip_nulls(jsonb_build_object('demande_id', p_demande_id)));
end;
$$;

-- Noté par une personne qui a lu la réponse : Légalgo ne prétend pas l'avoir reçue.
create function public.noter_reponse_email(p_demande_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  q public.demandes;
begin
  perform interne.exiger_equipe();
  select * into q from public.demandes where id = p_demande_id;
  if not found then
    raise exception 'Demande introuvable.' using errcode = '42501';
  end if;
  perform interne.suspendre_apres_reponse(array[p_demande_id]);
  perform interne.journaliser(q.cabinet_id, q.dossier_id, 'utilisateur', 'systeme', 'reponse_email_notee',
    'L''équipe signale une réponse du ' || q.destinataire || ' par e-mail. Les relances sont suspendues.', jsonb_build_object('demande_id', q.id));
end;
$$;

create function public.regler_alerte(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform interne.exiger_equipe();
  update public.alertes_courrier set reglee_le = now() where id = p_id and reglee_le is null;
end;
$$;

-- Écrire de nouveau pour tout ce qui reste ouvert. Refusé si un envoi est déjà en route : un double clic n'écrit qu'une fois.
create function interne.renvoyer(p_dossier_id uuid, p_destinataire text, p_nouveau_lien boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_demandes uuid[];
begin
  perform 1 from public.dossiers where id = p_dossier_id for update;
  if exists (
    select 1 from public.communication_demandes k join public.communications c on c.id = k.communication_id
    where k.dossier_id = p_dossier_id and c.destinataire = p_destinataire and c.etat in ('preparee', 'en_cours')) then
    return false;
  end if;
  select array_agg(r.demande_id order by r.demande_id) into v_demandes from public.relances r
  where r.dossier_id = p_dossier_id and r.destinataire = p_destinataire and r.etat <> 'terminee'
    and exists (select 1 from interne.elements_restants(r.demande_id));
  if v_demandes is null then
    return false;
  end if;
  update public.relances set etat = case when motif in ('dossier', 'demande') and etat = 'pause' then 'pause' else 'attente' end,
    motif = case when motif in ('dossier', 'demande') and etat = 'pause' then motif end,
    rang = 0, envoyee_le = null, derniere_le = null, prochaine_le = null, a_revoir = false where demande_id = any (v_demandes);
  -- Les relances du premier envoi gardent leur numéro : celles du nouveau commencent une autre série.
  update public.communication_demandes set reprise = reprise + 100 where demande_id = any (v_demandes) and rang > 0 and reprise < 32000;
  update public.alertes_courrier set reglee_le = now() where dossier_id = p_dossier_id and destinataire = p_destinataire and reglee_le is null;
  return interne.preparer_envoi(p_dossier_id, p_destinataire, v_demandes, p_nouveau_lien);
end;
$$;

create function public.renvoyer_demandes(p_dossier_id uuid, p_destinataire text, p_nouveau_lien boolean default false)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform interne.exiger_equipe();
  if p_destinataire = 'client' and not exists (select 1 from public.dossiers where id = p_dossier_id and contact_autorise) then
    raise exception 'Le cabinet n''a pas autorisé Légalgo à contacter son client.' using errcode = 'P0001';
  end if;
  return interne.renvoyer(p_dossier_id, p_destinataire, p_nouveau_lien);
end;
$$;

-- Nouvelle adresse : l'ancien lien est coupé, il a pu arriver chez quelqu'un d'autre.
create function public.corriger_email_client(p_dossier_id uuid, p_email text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.dossiers;
  v_email text := lower(trim(p_email));
begin
  select * into d from public.dossiers where id = p_dossier_id
    and (cabinet_id = public.current_cabinet_id() or (public.est_equipe() and contact_autorise)) for update;
  if not found then
    raise exception 'Dossier introuvable.' using errcode = '42501';
  end if;
  if v_email is null or char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Adresse non valable.' using errcode = '22023';
  end if;
  if v_email = lower(d.client_email) then
    return false;
  end if;
  update public.dossiers set client_email = v_email where id = d.id;
  update public.liens_client set revoque_le = now() where dossier_id = d.id and revoque_le is null;
  update public.communications c set etat = 'annulee', motif = 'adresse_corrigee'
  where c.etat = 'preparee' and c.destinataire = 'client' and exists (select 1 from public.communication_demandes k where k.communication_id = c.id and k.dossier_id = d.id);
  perform interne.journaliser(d.cabinet_id, d.id, 'utilisateur', 'metier', 'adresse_client_corrigee',
    'Adresse e-mail du client corrigée ' || interne.par(d.cabinet_id) || '. Son ancien lien ne fonctionne plus.', null);
  return d.contact_autorise is true and interne.renvoyer(d.id, 'client', true);
end;
$$;

create function public.collaborateurs(p_dossier_id uuid)
returns table (user_id uuid, nom text, choisi boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, coalesce(m.nom, 'Collaborateur'), m.user_id = (interne.collaborateur(d)).user_id
  from public.dossiers d join public.cabinet_members m on m.cabinet_id = d.cabinet_id
  where d.id = p_dossier_id and (d.cabinet_id = public.current_cabinet_id() or public.est_equipe())
  order by 2;
$$;

create function public.designer_collaborateur(p_dossier_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.dossiers;
begin
  select * into d from public.dossiers where id = p_dossier_id and (cabinet_id = public.current_cabinet_id() or public.est_equipe()) for update;
  if not found or not exists (select 1 from public.cabinet_members where cabinet_id = d.cabinet_id and user_id = p_user_id) then
    raise exception 'Collaborateur introuvable.' using errcode = '42501';
  end if;
  if (interne.collaborateur(d)).user_id = p_user_id then
    return;
  end if;
  update public.dossiers set collaborateur = p_user_id where id = d.id;
  perform interne.journaliser(d.cabinet_id, d.id, 'utilisateur', 'metier', 'collaborateur_designe', 'Le cabinet a un nouveau destinataire pour cette formalité.', null);
  -- Un message resté sans destinataire, ou refusé, part vers la nouvelle personne.
  if exists (select 1 from public.alertes_courrier where dossier_id = d.id and destinataire = 'cabinet' and genre in ('destinataire_absent', 'adresse_refusee') and reglee_le is null) then
    perform interne.renvoyer(d.id, 'cabinet', false);
  end if;
end;
$$;

-- Ce que chacun voit des e-mails d'un dossier. Le cabinet : les dates. L'équipe : aussi l'adresse et le motif.
create function public.courriers_du_dossier(p_dossier_id uuid)
returns table (
  demande_id uuid, destinataire text, etat text, rang smallint, preparee_le timestamptz, envoyee_le timestamptz, remise_le timestamptz, echec_le timestamptz,
  repondue_le timestamptz, relances text, motif_relances text, relances_faites smallint, prochaine_le timestamptz, adresse text, motif text, essai boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select r.demande_id, r.destinataire, c.etat, c.rang, c.preparee_le, c.envoyee_le, c.remise_le, c.echec_le, r.repondue_le, r.etat,
    case when public.est_equipe() then r.motif end, r.rang,
    -- Après la dernière relance, l'échéance est une alerte interne : le cabinet ne la prend pas pour une relance.
    case when r.rang < cardinality(case r.destinataire when 'client' then g.relances_client else g.relances_cabinet end) then r.prochaine_le end,
    case when public.est_equipe() then c.adresse end, case when public.est_equipe() then c.motif end, coalesce(c.essai, false)
  from public.relances r
  cross join public.reglages_courrier g
  left join lateral (
    select x.*, k.rang from public.communication_demandes k join public.communications x on x.id = k.communication_id
    where k.demande_id = r.demande_id and x.etat <> 'annulee' order by x.preparee_le desc, x.id limit 1) c on true
  where r.dossier_id = p_dossier_id and (r.cabinet_id = public.current_cabinet_id() or public.est_equipe());
$$;

-- 17. Le résumé du moteur dit aussi quels éléments demandés sont acquis.
create or replace function public.enregistrer_suivi(p_ordre text, p_signature text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre(p_ordre, p_signature, 'suivi');
  l record;
begin
  update public.suivi_dossiers s
  set calculee = r.revision, version = r.version, jour = r.jour, calcule_le = now(),
      depuis = case when s.action = 'a_calculer' or s.action = r.action then s.depuis else now() end,
      attendu = r.attendu, priorite = r.priorite, action = r.action, libelle = r.libelle, nombre = r.nombre, etape = r.etape,
      demandes_cabinet = r.demandes_cabinet, demande_le = r.demande_le, acquis = coalesce(r.acquis, '{}'),
      identite = coalesce(r.identite, '{}'), pieces = coalesce(r.pieces, '{}')
  from jsonb_to_recordset(v -> 'lignes') as r(
    dossier_id uuid, revision bigint, version text, jour date, attendu text, priorite smallint,
    action text, libelle text, nombre smallint, etape text, demandes_cabinet smallint, demande_le timestamptz,
    identite jsonb, pieces jsonb, acquis uuid[])
  where s.dossier_id = r.dossier_id
    and coalesce(s.calculee, 0) <= r.revision and r.revision <= s.revision
    and (s.cabinet_id = public.current_cabinet_id() or public.est_equipe());

  -- Le Kbis accepté identifie la société sans aucun doute : sa fiche reçoit son numéro.
  for l in
    select d.id, d.cabinet_id, d.client_id, d.societe_id, s.identite #>> '{siren,valeur}' as siren, s.identite #>> '{denomination,valeur}' as nom
    from jsonb_to_recordset(v -> 'lignes') as r(dossier_id uuid)
    join public.suivi_dossiers s on s.dossier_id = r.dossier_id
    join public.dossiers d on d.id = s.dossier_id
    left join public.societes f on f.id = d.societe_id
    where s.identite #>> '{siren,valeur}' ~ '^[0-9]{9}$' and f.siren is null
      and (s.cabinet_id = public.current_cabinet_id() or public.est_equipe())
  loop
    perform pg_advisory_xact_lock(hashtextextended('fiches:' || l.cabinet_id, 0));
    if l.societe_id is not null then
      update public.societes set siren = l.siren, updated_at = clock_timestamp()
      where id = l.societe_id and siren is null
        and not exists (select 1 from public.societes where cabinet_id = l.cabinet_id and siren = l.siren);
    elsif l.nom is not null then
      select id into l.societe_id from public.societes where cabinet_id = l.cabinet_id and siren = l.siren;
      if l.societe_id is null then
        l.societe_id := gen_random_uuid();
        insert into public.societes (id, cabinet_id, denomination, siren) values (l.societe_id, l.cabinet_id, left(l.nom, 200), l.siren);
      end if;
      update public.dossiers set societe_id = l.societe_id where id = l.id and societe_id is null;
      if l.client_id is not null then
        insert into public.clients_societes (client_id, societe_id, cabinet_id)
        values (l.client_id, l.societe_id, l.cabinet_id) on conflict do nothing;
      end if;
    end if;
  end loop;

  -- Ce que le moteur vient d'accepter n'est plus à relancer, et une relance qui l'attendait reprend.
  perform interne.reviser_relances(x.dossier_id) from (
    select r.dossier_id from jsonb_to_recordset(v -> 'lignes') as r(dossier_id uuid)
    join public.suivi_dossiers s on s.dossier_id = r.dossier_id
    where (s.cabinet_id = public.current_cabinet_id() or public.est_equipe())
      and exists (select 1 from public.relances y where y.dossier_id = r.dossier_id and y.etat <> 'terminee')
    order by 1) x;
end;
$$;


-- 18. L'historique du cabinet raconte aussi les e-mails réellement partis.
create or replace function public.historique_cabinet(
  p_dossier_id uuid default null, p_client_id uuid default null, p_societe_id uuid default null,
  p_avant timestamptz default null, p_avant_id uuid default null, p_limite integer default 40)
returns table (
  id uuid, dossier_id uuid, le timestamptz, role text, auteur text, type text, nom text,
  document_id uuid, document text, destinataire text, elements text[], informations text[])
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.dossier_id, e.created_at, coalesce(e.actor_role, case e.actor_type when 'systeme' then 'systeme' else 'cabinet' end),
    case when e.actor_role = 'cabinet' then m.nom end,
    e.event_type, coalesce(nullif(d.company_name, ''), d.client_full_name),
    doc.id, doc.original_filename, dem.destinataire,
    (select array_agg(x.libelle order by x.rang) from public.demande_elements x where x.demande_id = dem.id),
    case when e.event_type = 'reponses_recues'
      then array(select jsonb_array_elements_text(case jsonb_typeof(e.detail -> 'informations') when 'array' then e.detail -> 'informations' else '[]' end)) end
  from public.dossiers d
  join public.dossier_events e on e.dossier_id = d.id
  left join public.cabinet_members m on m.user_id = e.actor_user_id and m.cabinet_id = d.cabinet_id
  left join public.documents doc on doc.dossier_id = d.id and doc.id::text = e.detail ->> 'document_id'
  left join public.demandes dem on dem.dossier_id = d.id and dem.id::text = e.detail ->> 'demande_id'
  where d.cabinet_id = (select public.current_cabinet_id())
    and num_nonnulls(p_dossier_id, p_client_id, p_societe_id) = 1
    and (p_dossier_id is null or d.id = p_dossier_id)
    and (p_client_id is null or d.client_id = p_client_id)
    and (p_societe_id is null or d.societe_id = p_societe_id)
    and e.category = 'metier'
    and e.event_type in ('dossier_cree', 'contact_client_autorise', 'contact_client_refuse', 'document_depose', 'document_lu',
      'verification_humaine', 'demande_validee', 'demande_annulee', 'lien_client_cree', 'lien_client_coupe',
      'lien_client_ouvert', 'reponses_recues', 'dossier_affecte',
      'courriel_envoye', 'relance_envoyee', 'courriel_echec', 'adresse_client_corrigee', 'collaborateur_designe')
    and (p_avant is null or (e.created_at, e.id) < (p_avant, p_avant_id))
  order by e.created_at desc, e.id desc
  limit least(greatest(p_limite, 1), 200);
$$;


-- 19. Droits.
revoke execute on function
  public.courrier_prendre(text, text), public.courrier_conclure(text, text), public.courrier_evenement(text, text),
  public.regler_courrier(text), public.regler_relances(smallint[], smallint[]), public.regler_essai(text[], integer), public.suspendre_relances(uuid, uuid, boolean),
  public.noter_reponse_email(uuid), public.regler_alerte(uuid), public.renvoyer_demandes(uuid, text, boolean),
  public.corriger_email_client(uuid, text), public.collaborateurs(uuid), public.designer_collaborateur(uuid, uuid),
  public.courriers_du_dossier(uuid)
  from public, anon, authenticated;
grant execute on function public.courrier_prendre(text, text), public.courrier_conclure(text, text), public.courrier_evenement(text, text) to anon;
grant execute on function
  public.regler_courrier(text), public.regler_relances(smallint[], smallint[]), public.regler_essai(text[], integer), public.suspendre_relances(uuid, uuid, boolean),
  public.noter_reponse_email(uuid), public.regler_alerte(uuid), public.renvoyer_demandes(uuid, text, boolean),
  public.corriger_email_client(uuid, text), public.collaborateurs(uuid), public.designer_collaborateur(uuid, uuid),
  public.courriers_du_dossier(uuid)
  to authenticated;
revoke execute on all functions in schema interne from public, anon, authenticated, service_role;
