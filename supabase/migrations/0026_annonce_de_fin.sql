-- 0026 : à la clôture, le cabinet reçoit un e-mail. Il dit que les documents sont à télécharger, sans en joindre aucun.
-- Même file, mêmes garde-fous que les demandes : mode essai, plafond du jour, suspension, doublons. Jamais au client.
-- Retour : supabase/retour/avant_0026.sql.
alter table public.communications drop constraint communications_genre_check;
alter table public.communications add constraint communications_genre_check check (genre in ('demande', 'relance', 'fin'));
-- Une demande ou une relance dit ses dossiers dans `communication_demandes`. L'annonce de fin n'en a qu'un, sans demande.
alter table public.communications add column dossier_id uuid references public.dossiers (id) on delete cascade;
alter table public.communications add constraint communications_fin check ((genre = 'fin') = (dossier_id is not null) and (genre <> 'fin' or destinataire = 'cabinet'));
create index communications_dossier_id_idx on public.communications (dossier_id) where dossier_id is not null;

create function interne.annoncer_fin(p_dossier public.dossiers)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_personne uuid := (interne.collaborateur(p_dossier)).user_id;
begin
  -- Sans envoi possible, l'écran de l'équipe propose le message à copier.
  if (select mode from public.reglages_courrier) = 'manuel' or v_personne is null then
    return;
  end if;
  insert into public.communications (cabinet_id, destinataire, user_id, genre, dossier_id, preparee_par)
  values (p_dossier.cabinet_id, 'cabinet', v_personne, 'fin', p_dossier.id, auth.uid());
  perform interne.reveiller_courrier();
end;
$$;

create or replace function public.cloturer_dossier(p_ordre text, p_signature text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre(p_ordre, p_signature, 'cloturer');
  v_dossier public.dossiers;
  v_documents uuid[] := array(select jsonb_array_elements_text(v -> 'documents')::uuid);
begin
  if not public.est_equipe() then
    raise exception 'Réservé à l''équipe Légalgo.' using errcode = '42501';
  end if;
  select * into strict v_dossier from public.dossiers where id = (v ->> 'dossier_id')::uuid for update;
  if interne.dossier_clos(v_dossier.id) then
    return;
  end if;
  -- Un fait arrivé depuis la vérification l'annule.
  if (select revision from public.suivi_dossiers where dossier_id = v_dossier.id) is distinct from (v ->> 'revision')::bigint then
    raise exception 'Le dossier a changé entre-temps.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.depots where dossier_id = v_dossier.id and etat = 'accepte')
    or cardinality(v_documents) = 0
    or (select count(*) from public.documents where dossier_id = v_dossier.id and id = any (v_documents)) <> cardinality(v_documents) then
    raise exception 'Il manque un élément pour clore ce dossier.' using errcode = 'P0001';
  end if;
  insert into public.clotures (dossier_id, cabinet_id, documents, par) values (v_dossier.id, v_dossier.cabinet_id, v_documents, auth.uid());
  -- Plus rien n'est attendu de personne : aucune relance ne doit partir.
  perform interne.reviser_relances(v_dossier.id);
  perform interne.journaliser(v_dossier.cabinet_id, v_dossier.id, 'utilisateur', 'metier', 'dossier_cloture',
    'Dossier remis au cabinet et clos par l''équipe Légalgo : ' || cardinality(v_documents) || ' documents.', jsonb_build_object('documents', to_jsonb(v_documents)));
  perform interne.annoncer_fin(v_dossier);
end;
$$;

create or replace function public.rouvrir_dossier(p_dossier_id uuid, p_motif text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.clotures;
begin
  if not public.est_equipe() then
    raise exception 'Réservé à l''équipe Légalgo.' using errcode = '42501';
  end if;
  if nullif(trim(p_motif), '') is null then
    raise exception 'Dites pourquoi vous rouvrez ce dossier.' using errcode = 'P0001';
  end if;
  update public.clotures set rouverte_le = now(), motif = trim(p_motif) where dossier_id = p_dossier_id and rouverte_le is null returning * into c;
  if found then
    update public.communications set etat = 'annulee', motif = 'dossier_rouvert' where dossier_id = p_dossier_id and genre = 'fin' and etat = 'preparee';
    perform interne.journaliser(c.cabinet_id, c.dossier_id, 'utilisateur', 'metier', 'dossier_rouvert',
      'Dossier rouvert par l''équipe Légalgo.', jsonb_build_object('cloture_id', c.id));
  end if;
end;
$$;

create or replace function interne.noter_courrier(p_id uuid, p_type text, p_categorie text)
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
  if c.genre = 'fin' then
    -- Un nom à part : le cabinet n'a pas à lire dans son suivi qu'un e-mail lui a été envoyé.
    perform interne.journaliser(c.cabinet_id, c.dossier_id, 'systeme', p_categorie, replace(p_type, 'courriel_', 'annonce_fin_'),
      case p_type
        when 'courriel_envoye' then 'E-mail de fin envoyé au cabinet.'
        when 'courriel_remis' then 'E-mail de fin remis au serveur de messagerie du cabinet.'
        when 'courriel_incertain' then 'E-mail de fin interrompu : impossible de savoir s''il est parti.'
        else 'E-mail de fin non remis au cabinet.' end,
      jsonb_strip_nulls(jsonb_build_object('communication_id', c.id, 'motif', c.motif, 'essais', c.essais, 'prestataire', c.prestataire)));
    return;
  end if;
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

create or replace function public.courrier_prendre(p_ordre text, p_signature text)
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

    if c.genre = 'fin' then
      -- Rouvert avant le départ : l'annonce serait fausse.
      select jsonb_build_array(jsonb_build_object('ref', y.ref, 'nom', coalesce(nullif(y.company_name, ''), y.client_full_name),
        'formalite', (select label from public.formality_types where code = y.formality_type), 'id', y.id, 'elements', '[]'::jsonb)) into v_dossiers
      from public.dossiers y where y.id = c.dossier_id and interne.dossier_clos(y.id);
      if v_dossiers is null then
        update public.communications set etat = 'annulee', motif = 'dossier_rouvert' where id = c.id;
        continue;
      end if;
    else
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

revoke execute on all functions in schema interne from public, anon, authenticated, service_role;
