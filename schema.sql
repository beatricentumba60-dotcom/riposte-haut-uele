-- Tableau de bord Riposte MVE Haut-Uélé : serveur de synchronisation (Supabase)
-- SQL Editor > New query : coller tout ce fichier, puis « Run ». Peut être relancé sans risque.
-- Les deux comptes à créer (Authentication > Users > Add user) portent exactement ces adresses :
--     admin@riposte.invalid     mot de passe = code ADMINISTRATEUR
--     lecture@riposte.invalid   mot de passe = code UTILISATEUR (lecture seule)
begin;
create extension if not exists pgcrypto with schema extensions;
create table if not exists public.documents (id text primary key, data jsonb, supprime boolean not null default false, maj timestamptz not null default now(), par uuid default auth.uid());
create index if not exists documents_maj on public.documents (maj, id);
create table if not exists public.profils (id uuid primary key references auth.users(id) on delete cascade, email text, role text not null default 'attente');
create schema if not exists prive;

create or replace function prive.mon_role() returns text language sql stable security definer set search_path = '' as $$ select role from public.profils where id = auth.uid() $$;
create or replace function prive.role_de(adresse text) returns text language sql immutable set search_path = '' as $$ select case lower(adresse) when 'admin@riposte.invalid' then 'admin' when 'lecture@riposte.invalid' then 'lecteur' else 'attente' end $$;

-- L'heure du serveur fait foi pour la synchronisation
create or replace function prive.horodater() returns trigger language plpgsql set search_path = '' as $$ begin new.maj := clock_timestamp(); new.par := auth.uid(); return new; end $$;
create or replace trigger documents_horodater before insert or update on public.documents for each row execute function prive.horodater();

-- Le rôle dépend de l'adresse du compte. Tout autre compte n'a aucun accès.
create or replace function prive.nouveau_compte() returns trigger language plpgsql security definer set search_path = '' as $$
begin insert into public.profils (id, email, role) values (new.id, new.email, prive.role_de(new.email)) on conflict (id) do nothing; return new; end $$;
create or replace trigger riposte_nouveau_compte after insert on auth.users for each row execute function prive.nouveau_compte();
insert into public.profils (id, email, role) select id, email, prive.role_de(email) from auth.users on conflict (id) do update set email = excluded.email, role = excluded.role;

-- Un code ne se change que par la fonction ci-dessous : une personne qui a le code de lecture ne peut pas bloquer les autres.
create or replace function prive.proteger_code() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if prive.role_de(old.email) <> 'attente' and current_setting('riposte.code', true) is distinct from 'ok' then raise exception 'Ce code se change depuis l''application, avec le code administrateur.'; end if;
  return new;
end $$;
create or replace trigger riposte_proteger_code before update of encrypted_password, email on auth.users for each row
  when (old.encrypted_password is distinct from new.encrypted_password or old.email is distinct from new.email) execute function prive.proteger_code();

create or replace function prive.definir_code(cible text, nouveau text) returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_session text := coalesce(auth.jwt() ->> 'session_id', '');
begin
  if cible not in ('admin', 'lecteur') or cible is null then raise exception 'Choisissez le code à changer.'; end if;
  if nouveau is null or nouveau <> btrim(nouveau) or length(nouveau) < 10 or length(nouveau) > 64 or octet_length(nouveau) > 72 then raise exception 'Le code doit avoir entre 10 et 64 caractères.'; end if;
  if exists (select 1 from auth.users u where prive.role_de(u.email) not in ('attente', cible) and u.encrypted_password = extensions.crypt(nouveau, u.encrypted_password)) then raise exception 'Les deux codes doivent être différents.'; end if;
  select id into v_id from auth.users where prive.role_de(email) = cible;
  if v_id is null then raise exception 'Le compte correspondant n''existe pas encore dans Supabase.'; end if;
  perform set_config('riposte.code', 'ok', true);
  update auth.users set encrypted_password = extensions.crypt(nouveau, extensions.gen_salt('bf', 10)), updated_at = now() where id = v_id;
  perform set_config('riposte.code', '', true);
  delete from auth.sessions where user_id = v_id and id::text <> v_session; -- les autres appareils devront saisir le nouveau code
end $$;
create or replace function public.changer_code(cible text, nouveau text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if prive.mon_role() is distinct from 'admin' then raise exception 'Réservé à l''administrateur.'; end if;
  perform prive.definir_code(cible, nouveau);
end $$;

-- Droits : l'administrateur lit et écrit, l'utilisateur lit, tous les autres n'ont rien
revoke all on schema prive from public; grant usage on schema prive to authenticated;
revoke all on all functions in schema prive from public, anon, authenticated; grant execute on function prive.mon_role() to authenticated;
revoke all on function public.changer_code(text, text) from public, anon; grant execute on function public.changer_code(text, text) to authenticated;
alter table public.documents enable row level security; alter table public.profils enable row level security;
revoke all on public.documents, public.profils from anon, authenticated;
grant select on public.documents, public.profils to authenticated;
grant insert (id, data, supprime), update (id, data, supprime) on public.documents to authenticated;
drop policy if exists lecture on public.documents; drop policy if exists ajout on public.documents; drop policy if exists correction on public.documents;
create policy lecture on public.documents for select to authenticated using ((select prive.mon_role()) in ('admin', 'lecteur'));
create policy ajout on public.documents for insert to authenticated with check ((select prive.mon_role()) = 'admin');
create policy correction on public.documents for update to authenticated using ((select prive.mon_role()) = 'admin') with check ((select prive.mon_role()) = 'admin');
drop policy if exists profil_lecture on public.profils; drop policy if exists profil_admin on public.profils;
create policy profil_lecture on public.profils for select to authenticated using (id = (select auth.uid()));
commit;

-- Contrôle : les deux lignes doivent afficher « prêt » (relancez le fichier après avoir créé les comptes)
select c.adresse, c.code, case when p.id is null then 'compte à créer' else 'prêt' end as etat
from (values ('admin@riposte.invalid', 'administrateur'), ('lecture@riposte.invalid', 'utilisateur')) as c(adresse, code)
left join public.profils p on lower(p.email) = c.adresse;
