-- 0023 : un code reçu par e-mail avant d'ouvrir le portail du client.
-- Le lien seul ne suffit plus : transféré à quelqu'un d'autre, il s'arrête à la demande du code. Le code part à
-- l'adresse du dossier, vaut un quart d'heure, et seulement dans le navigateur qui l'a demandé. Ce navigateur est ensuite
-- reconnu tant que le lien vaut. La base applique la règle à chaque opération : la page ne fait que l'afficher.
-- En mode « manuel », aucun e-mail ne peut partir : le lien suffit, comme avant.

-- 1. Les codes demandés, et les navigateurs reconnus. Ni le code ni le secret du navigateur ne sont conservés.
create table interne.codes_portail (
  id uuid primary key default gen_random_uuid(),
  lien_id uuid not null references public.liens_client (id) on delete cascade,
  appareil text not null check (appareil ~ '^[0-9a-f]{64}$'),
  graine bytea not null default extensions.gen_random_bytes(32),
  cle smallint not null,
  -- echec : l'e-mail n'est pas parti. Sans réponse du prestataire, il est peut-être parti : envoye.
  etat text not null default 'a_envoyer' check (etat in ('a_envoyer', 'en_cours', 'envoye', 'echec')),
  essais smallint not null default 0 check (essais between 0 and 5),
  demande_le timestamptz not null,
  expire_le timestamptz not null,
  utilise_le timestamptz
);
create index codes_portail_lien_id_idx on interne.codes_portail (lien_id, demande_le desc);
create index codes_portail_demande_le_idx on interne.codes_portail (demande_le);
create index codes_portail_a_envoyer_idx on interne.codes_portail (demande_le) where etat = 'a_envoyer';
alter table interne.codes_portail enable row level security;

create table interne.appareils_portail (
  lien_id uuid not null references public.liens_client (id) on delete cascade,
  appareil text not null check (appareil ~ '^[0-9a-f]{64}$'),
  reconnu_le timestamptz not null,
  primary key (lien_id, appareil)
);
alter table interne.appareils_portail enable row level security;

-- Recalculé pour l'envoi et pour la vérification, comme le lien : il faut la graine et la clé du coffre.
create function interne.code_du_portail(p_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select lpad((('x' || left(encode(extensions.hmac(convert_to('code:' || c.id || ':', 'UTF8') || c.graine, convert_to(s.decrypted_secret, 'UTF8'), 'sha256'), 'hex'), 15))::bit(60)::bigint % 1000000)::text, 6, '0')
  from interne.codes_portail c join vault.decrypted_secrets s on s.name = 'legalgo_lien_' || c.cle
  where c.id = p_id;
$$;

-- Assez pour que le client reconnaisse sa boîte, trop peu pour l'apprendre à quelqu'un d'autre.
create function interne.masquer_adresse(p text)
returns text language sql immutable set search_path = '' as $$
  select left(p, 1) || '***@' || left(split_part(p, '@', 2), 1) || '***' || substring(p from '\.[^.@]+$');
$$;

-- Secondes avant de pouvoir demander un autre code : une minute entre deux, cinq par heure, dix par jour et par lien.
create function interne.attente_code(p_lien_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(0, ceil(extract(epoch from max(t) - interne.horloge())))::integer from (
    (select demande_le + interval '1 minute' as t from interne.codes_portail where lien_id = p_lien_id and etat <> 'echec' order by demande_le desc limit 1)
    union all (select demande_le + interval '1 hour' from interne.codes_portail where lien_id = p_lien_id order by demande_le desc offset 4 limit 1)
    union all (select demande_le + interval '1 day' from interne.codes_portail where lien_id = p_lien_id order by demande_le desc offset 9 limit 1)
  ) x;
$$;

-- Ce que la page montre : un code est-il attendu dans ce navigateur, et quand peut-on en redemander un ?
create function interne.suivi_code(p_lien_id uuid, p_appareil text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'attendu', coalesce(c.etat <> 'echec' and c.utilise_le is null and c.essais < 5 and c.expire_le > interne.horloge(), false),
    'echec', coalesce(c.etat = 'echec', false),
    'attente', coalesce(interne.attente_code(p_lien_id), 0))
  from (select 1) u left join lateral (
    select * from interne.codes_portail where lien_id = p_lien_id and appareil = interne.empreinte(p_appareil)
    order by demande_le desc limit 1) c on true;
$$;

-- 2. Le lien vaut-il encore, et ce navigateur est-il reconnu ?
drop function interne.etat_lien(text);
create function interne.etat_lien(p_ordre jsonb, out etat text, out dossier public.dossiers, out lien_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.liens_client;
begin
  select * into v from public.liens_client where empreinte = interne.empreinte(p_ordre ->> 'jeton');
  if not found or v.revoque_le is not null then
    etat := 'introuvable';
    return;
  end if;
  if v.expire_le <= now() then
    etat := 'expire';
    return;
  end if;
  select * into dossier from public.dossiers where id = v.dossier_id;
  lien_id := v.id;
  etat := case
    when dossier.contact_autorise is not true then 'suspendu'
    when (select mode from public.reglages_courrier) <> 'manuel' and not exists (
      select 1 from interne.appareils_portail a where a.lien_id = v.id and a.appareil = interne.empreinte(p_ordre ->> 'appareil')) then 'code'
    else 'ouvert' end;
end;
$$;

create or replace function interne.dossier_du_client(p_ordre jsonb)
returns public.dossiers
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v record;
begin
  select * into v from interne.etat_lien(p_ordre);
  if v.etat <> 'ouvert' then
    raise exception 'Ce lien ne fonctionne plus.' using errcode = '42501';
  end if;
  return v.dossier;
end;
$$;

create or replace function public.portail_ouvrir(p_ordre text, p_signature text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ordre jsonb := interne.lire_ordre(p_ordre, p_signature, 'portail_ouvrir');
  v record;
  d public.dossiers;
begin
  select * into v from interne.etat_lien(v_ordre);
  if v.etat = 'code' then
    -- Rien du dossier avant le code : ni nom, ni cabinet, ni adresse entière.
    return jsonb_build_object('etat', 'code') || interne.suivi_code(v.lien_id, v_ordre ->> 'appareil')
      || jsonb_build_object('adresse', interne.masquer_adresse((v.dossier).client_email));
  end if;
  if v.etat <> 'ouvert' then
    return jsonb_build_object('etat', v.etat);
  end if;
  d := v.dossier;
  return jsonb_build_object(
    'etat', 'ouvert',
    'cabinet', (select name from public.cabinets where id = d.cabinet_id),
    'dossier', jsonb_build_object(
      'id', d.id, 'cabinet_id', d.cabinet_id, 'formality_type', d.formality_type,
      'client_full_name', d.client_full_name, 'company_name', d.company_name, 'contact_autorise', d.contact_autorise,
      'documents', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', x.id, 'original_filename', x.original_filename, 'manual_type', x.manual_type,
          'size_bytes', x.size_bytes, 'created_at', x.created_at, 'origine', x.origine, 'element_id', x.element_id,
          'document_analyses', (
            select jsonb_build_object('status', a.status, 'started_at', a.started_at, 'result', a.result,
                                      'error_human', a.error_human, 'retryable', a.retryable)
            from public.document_analyses a where a.document_id = x.id)))
        from public.documents x where x.dossier_id = d.id), '[]'),
      'verifications', coalesce((
        select jsonb_agg(jsonb_build_object('document_id', x.document_id, 'cible', x.cible, 'empreinte', x.empreinte, 'valeur', x.valeur))
        from public.verifications x where x.dossier_id = d.id), '[]'),
      'informations', coalesce((
        select jsonb_agg(jsonb_build_object('code', x.code, 'valeur', x.valeur, 'origine', x.origine, 'updated_at', x.updated_at))
        from public.informations x where x.dossier_id = d.id), '[]'),
      'demandes', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', x.id, 'destinataire', x.destinataire, 'message', x.message, 'created_at', x.created_at, 'annulee_le', x.annulee_le,
          'demande_elements', (
            select jsonb_agg(jsonb_build_object('id', e.id, 'genre', e.genre, 'code', e.code, 'libelle', e.libelle, 'aide', e.aide,
                                                'provisoire', e.provisoire, 'rang', e.rang, 'created_at', e.created_at))
            from public.demande_elements e where e.demande_id = x.id)))
        from public.demandes x where x.dossier_id = d.id and x.destinataire = 'client'), '[]'),
      'liens_client', '[]'::jsonb
    )
  );
end;
$$;

create or replace function public.portail_visite(p_ordre text, p_signature text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ordre jsonb := interne.lire_ordre(p_ordre, p_signature, 'portail_visite');
  v record;
begin
  select * into v from interne.etat_lien(v_ordre);
  if v.etat <> 'ouvert' then
    return;
  end if;
  perform set_config('legalgo.role', 'client', true);
  update public.liens_client set premier_acces = now(), dernier_acces = now() where id = v.lien_id and premier_acces is null;
  if found then
    perform interne.journaliser((v.dossier).cabinet_id, (v.dossier).id, 'utilisateur', 'metier', 'lien_client_ouvert',
      'Le client a ouvert son lien sécurisé.', null);
  else
    update public.liens_client set dernier_acces = now() where id = v.lien_id;
  end if;
end;
$$;

-- 3. Demander un code : un geste du client, jamais la simple ouverture de la page. Un nouveau code remplace le précédent.
create function public.portail_demander_code(p_ordre text, p_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ordre jsonb := interne.lire_ordre(p_ordre, p_signature, 'portail_demander_code');
  v_maintenant timestamptz := interne.horloge();
  v_attente integer;
  v record;
  g public.reglages_courrier;
begin
  if v_ordre ->> 'appareil' is null then
    raise exception 'Navigateur inconnu.' using errcode = '22023';
  end if;
  -- Une demande à la fois : deux appels simultanés ne dépassent aucune limite.
  perform pg_advisory_xact_lock(hashtextextended('courrier:codes', 0));
  select * into v from interne.etat_lien(v_ordre);
  if v.etat <> 'code' then
    return jsonb_build_object('resultat', case v.etat when 'ouvert' then 'ouvert' else 'ferme' end);
  end if;
  v_attente := coalesce(interne.attente_code(v.lien_id), 0);
  if v_attente > 0 then
    return jsonb_build_object('resultat', 'attendre') || interne.suivi_code(v.lien_id, v_ordre ->> 'appareil');
  end if;
  select * into g from public.reglages_courrier;
  if g.mode <> 'actif' or (g.essai and not lower((v.dossier).client_email) = any (g.adresses_essai))
    -- Le plafond du jour vaut aussi pour les codes, comptés à part : une relance ne prive personne de son code.
    or g.plafond_jour <= (select count(*) from interne.codes_portail where demande_le >= date_trunc('day', v_maintenant, 'UTC')) then
    return jsonb_build_object('resultat', 'indisponible');
  end if;
  delete from interne.codes_portail where demande_le < v_maintenant - interval '2 days';
  insert into interne.codes_portail (lien_id, appareil, cle, demande_le, expire_le)
  values (v.lien_id, interne.empreinte(v_ordre ->> 'appareil'), g.cle_lien, v_maintenant, v_maintenant + interval '15 minutes');
  perform interne.reveiller_courrier();
  return jsonb_build_object('resultat', 'demande') || interne.suivi_code(v.lien_id, v_ordre ->> 'appareil');
end;
$$;

-- 4. Vérifier : cinq essais par code, et seul le dernier code de ce navigateur compte.
create function public.portail_verifier_code(p_ordre text, p_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ordre jsonb := interne.lire_ordre(p_ordre, p_signature, 'portail_verifier_code');
  v_appareil text := interne.empreinte(v_ordre ->> 'appareil');
  v record;
  c interne.codes_portail;
begin
  select * into v from interne.etat_lien(v_ordre);
  if v.etat <> 'code' then
    return jsonb_build_object('resultat', case v.etat when 'ouvert' then 'ouvert' else 'ferme' end);
  end if;
  select * into c from interne.codes_portail where lien_id = v.lien_id and appareil = v_appareil
  order by demande_le desc limit 1 for update;
  if not found or c.utilise_le is not null or c.essais >= 5 or c.expire_le <= interne.horloge() then
    return jsonb_build_object('resultat', 'expire');
  end if;
  perform set_config('legalgo.role', 'client', true);
  if interne.code_du_portail(c.id) is distinct from v_ordre ->> 'code' then
    update interne.codes_portail set essais = essais + 1 where id = c.id;
    if c.essais = 4 then
      perform interne.journaliser((v.dossier).cabinet_id, (v.dossier).id, 'utilisateur', 'metier', 'code_client_bloque',
        'Cinq codes faux de suite sur le lien du client. Ce code ne fonctionne plus.', null);
      return jsonb_build_object('resultat', 'expire');
    end if;
    return jsonb_build_object('resultat', 'faux', 'reste', 4 - c.essais);
  end if;
  update interne.codes_portail set utilise_le = interne.horloge() where id = c.id;
  insert into interne.appareils_portail (lien_id, appareil, reconnu_le) values (v.lien_id, v_appareil, interne.horloge())
  on conflict do nothing;
  perform interne.journaliser((v.dossier).cabinet_id, (v.dossier).id, 'utilisateur', 'metier', 'code_client_accepte',
    'Le client a confirmé son adresse e-mail avec un code.', null);
  return jsonb_build_object('resultat', 'ouvert');
end;
$$;

-- 5. L'envoi, par la fonction « courrier ». Un code n'est jamais renvoyé seul : trop tard, il ne sert plus à rien.
create function public.courrier_prendre_code(p_ordre text, p_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre_courrier(p_ordre, p_signature, 'courrier_prendre_code');
  g public.reglages_courrier;
  r record;
begin
  -- Partagé : une suspension générale attend la fin de cette prise, puis plus rien ne part.
  select * into g from public.reglages_courrier where mode = 'actif' for share;
  if not found then
    return null;
  end if;
  select c.id, d.client_email, b.name as cabinet, split_part(trim(d.client_full_name), ' ', 1) as prenom into r
  from interne.codes_portail c
  join public.liens_client l on l.id = c.lien_id and l.revoque_le is null
  join public.dossiers d on d.id = l.dossier_id and d.contact_autorise
  join public.cabinets b on b.id = d.cabinet_id
  where c.etat = 'a_envoyer' and c.expire_le > interne.horloge() + interval '5 minutes'
    and (not g.essai or lower(d.client_email) = any (g.adresses_essai))
  order by c.demande_le limit 1 for update of c skip locked;
  if not found then
    return null;
  end if;
  update interne.codes_portail set etat = 'en_cours' where id = r.id;
  return jsonb_build_object('id', r.id, 'test', g.essai, 'adresse', r.client_email, 'prenom', r.prenom, 'cabinet', r.cabinet,
    'code', interne.code_du_portail(r.id));
end;
$$;

create function public.courrier_conclure_code(p_ordre text, p_signature text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre_courrier(p_ordre, p_signature, 'courrier_conclure_code');
  v_dossier uuid;
begin
  update interne.codes_portail c set etat = case when v ->> 'issue' in ('refusee', 'reportee') then 'echec' else 'envoye' end
  from public.liens_client l where c.id = (v ->> 'id')::uuid and c.etat = 'en_cours' and l.id = c.lien_id
  returning l.dossier_id into v_dossier;
  -- Le client est bloqué devant sa page : une personne doit le savoir.
  if v_dossier is not null and v ->> 'issue' in ('refusee', 'reportee') then
    perform interne.alerter(v_dossier, 'client', case v ->> 'motif' when 'adresse_invalide' then 'adresse_refusee' when 'hors_essai' then 'hors_essai' else 'envoi_impossible' end);
  end if;
  return 'note';
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array['portail_demander_code', 'portail_verifier_code', 'courrier_prendre_code', 'courrier_conclure_code'] loop
    execute format('revoke execute on function public.%I(text, text) from public, authenticated', f);
    execute format('grant execute on function public.%I(text, text) to anon', f);
  end loop;
end;
$$;
revoke execute on all functions in schema interne from public, anon, authenticated, service_role;
