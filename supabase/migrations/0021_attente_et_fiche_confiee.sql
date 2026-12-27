-- 0021 : « sans réponse » part d'une vraie demande, et l'équipe voit la fiche des formalités qu'on lui confie.

-- 1. Le délai appartient au cabinet.
alter table public.cabinets add column delai_sans_reponse smallint not null default 7
  check (delai_sans_reponse between 1 and 60);
grant update (delai_sans_reponse) on public.cabinets to authenticated;
create policy cabinets_delai on public.cabinets for update to authenticated
  using (id = (select public.current_cabinet_id()))
  with check (id = (select public.current_cabinet_id()));

-- 2. Date de la plus ancienne demande encore sans réponse, calculée par le moteur. Vide : rien n'est attendu.
alter table public.suivi_dossiers add column demande_le timestamptz;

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
      demandes_cabinet = r.demandes_cabinet, demande_le = r.demande_le,
      identite = coalesce(r.identite, '{}'), pieces = coalesce(r.pieces, '{}')
  from jsonb_to_recordset(v -> 'lignes') as r(
    dossier_id uuid, revision bigint, version text, jour date, attendu text, priorite smallint,
    action text, libelle text, nombre smallint, etape text, demandes_cabinet smallint, demande_le timestamptz,
    identite jsonb, pieces jsonb)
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
end;
$$;

-- 3. La file et les nombres du cabinet. Mêmes colonnes, dans le même ordre ; une de plus à la fin.
create or replace view public.file_de_travail with (security_invoker = true) as
select
  d.id, d.cabinet_id, d.ref, d.formality_type, d.client_full_name, d.company_name, d.created_at, d.contact_autorise,
  d.responsable, e.nom as responsable_nom, c.name as cabinet,
  s.attendu, s.priorite, s.action, s.libelle, s.nombre, s.etape, s.depuis, s.demandes_cabinet,
  lower(concat_ws(' ', d.ref, d.client_full_name, d.company_name, c.name)) as recherche,
  d.client_id, d.societe_id, s.activite, coalesce(nullif(d.company_name, ''), d.client_full_name) as nom,
  -- Une demande réelle attend sa réponse depuis au moins le délai choisi par le cabinet.
  coalesce(s.attendu <> 'personne' and s.demande_le <= now() - make_interval(days => c.delai_sans_reponse), false) as sans_reponse,
  public.simplifier(concat_ws(' ', d.ref, d.client_full_name, d.company_name, d.client_email, s.identite #>> '{siren,valeur}', c.name)) as mots,
  s.demande_le
from public.dossiers d
join public.suivi_dossiers s on s.dossier_id = d.id
join public.cabinets c on c.id = d.cabinet_id
left join public.equipe_legalgo e on e.user_id = d.responsable;

drop function public.compter_formalites(text[], text);
create function public.compter_formalites(p_mots text[] default '{}', p_etape text default null)
returns table (toutes bigint, vous bigint, legalgo bigint, client bigint, termine bigint, sans_reponse bigint, echeances bigint, delai smallint)
language sql
stable
security invoker
set search_path = ''
as $$
  select count(*),
    count(*) filter (where f.demandes_cabinet > 0),
    count(*) filter (where f.demandes_cabinet = 0 and f.attendu in ('equipe', 'legalgo', 'cabinet')),
    count(*) filter (where f.demandes_cabinet = 0 and f.attendu = 'client'),
    count(*) filter (where f.demandes_cabinet = 0 and f.attendu = 'personne'),
    count(*) filter (where f.sans_reponse),
    (select count(*) from public.echeances e
     where e.cabinet_id = (select public.current_cabinet_id()) and e.faite_le is null
       and e.le <= (now() at time zone 'Europe/Paris')::date + 30),
    (select c.delai_sans_reponse from public.cabinets c where c.id = (select public.current_cabinet_id()))
  from public.file_de_travail f
  where f.cabinet_id = (select public.current_cabinet_id())
    and (p_etape is null or f.etape = p_etape)
    and not exists (select 1 from unnest(p_mots) mot where position(mot in f.mots) = 0);
$$;
revoke execute on function public.compter_formalites(text[], text) from public, anon;
grant execute on function public.compter_formalites(text[], text) to authenticated;

-- 4. La fiche d'une formalité confiée, pour l'équipe seule : identité et coordonnées utiles au dossier.
--    Jamais les notes, les échéances, ni les clients sans formalité. Sans autorisation de contact,
--    le téléphone n'est pas donné.
create function public.fiche_confiee(p_dossier_id uuid)
returns table (
  nature text, nom text, interlocuteur text, adresse text, telephone text,
  denomination text, forme text, siren text, siege text, capital text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.nature, c.nom, c.interlocuteur, c.adresse, case when d.contact_autorise then c.telephone end,
    s.denomination, s.forme, s.siren, s.siege, s.capital
  from public.dossiers d
  left join public.clients c on c.id = d.client_id and c.cabinet_id = d.cabinet_id
  left join public.societes s on s.id = d.societe_id and s.cabinet_id = d.cabinet_id
  where d.id = p_dossier_id and public.est_equipe();
$$;
revoke execute on function public.fiche_confiee(uuid) from public, anon;
grant execute on function public.fiche_confiee(uuid) to authenticated;
revoke execute on all functions in schema interne from public, anon, authenticated, service_role;
