-- Tableau de bord riposte Haut-Uélé : base partagée (facultative)
-- Supabase > SQL Editor > New query : coller, puis « Run ». Peut être relancé sans risque.
begin;
create table if not exists public.documents (id text primary key, data jsonb, supprime boolean not null default false, maj timestamptz not null default now(), par uuid default auth.uid());
create index if not exists documents_maj on public.documents (maj, id);
create table if not exists public.profils (id uuid primary key references auth.users(id) on delete cascade, email text, role text not null default 'attente' check (role in ('admin','importateur','lecteur','attente')));
create schema if not exists prive;

create or replace function prive.mon_role() returns text language sql stable security definer set search_path = '' as $$ select role from public.profils where id = auth.uid() $$;

create or replace function prive.horodater() returns trigger language plpgsql set search_path = '' as $$ begin new.maj := clock_timestamp(); new.par := auth.uid(); return new; end $$;
drop trigger if exists documents_horodater on public.documents;
create trigger documents_horodater before insert or update on public.documents for each row execute function prive.horodater();

-- Le premier compte créé devient administrateur, les suivants attendent un rôle.
create or replace function prive.nouveau_compte() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profils (id, email, role) values (new.id, new.email, case when exists (select 1 from public.profils where role = 'admin') then 'attente' else 'admin' end) on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists riposte_nouveau_compte on auth.users;
create trigger riposte_nouveau_compte after insert on auth.users for each row execute function prive.nouveau_compte();
insert into public.profils (id, email, role) select id, email, case when row_number() over (order by created_at, id) = 1 and not exists (select 1 from public.profils where role = 'admin') then 'admin' else 'attente' end from auth.users on conflict (id) do nothing;

create or replace function prive.garder_admin() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and new.role <> 'admin' and not exists (select 1 from public.profils where role = 'admin' and id <> old.id) then raise exception 'Il doit rester au moins un administrateur.'; end if;
  return new;
end $$;
drop trigger if exists profils_garder_admin on public.profils;
create trigger profils_garder_admin before update on public.profils for each row execute function prive.garder_admin();

revoke all on schema prive from public; grant usage on schema prive to authenticated; grant execute on function prive.mon_role() to authenticated;
alter table public.documents enable row level security; alter table public.profils enable row level security;
revoke all on public.documents, public.profils from anon, authenticated;
grant select on public.documents, public.profils to authenticated;
grant insert (id, data, supprime), update (id, data, supprime) on public.documents to authenticated;
grant update (role) on public.profils to authenticated;
drop policy if exists lecture on public.documents; drop policy if exists ajout on public.documents; drop policy if exists correction on public.documents;
create policy lecture on public.documents for select to authenticated using ((select prive.mon_role()) in ('admin','importateur','lecteur'));
create policy ajout on public.documents for insert to authenticated with check ((select prive.mon_role()) in ('admin','importateur'));
create policy correction on public.documents for update to authenticated using ((select prive.mon_role()) in ('admin','importateur')) with check ((select prive.mon_role()) in ('admin','importateur'));
drop policy if exists profil_lecture on public.profils; drop policy if exists profil_admin on public.profils;
create policy profil_lecture on public.profils for select to authenticated using (id = (select auth.uid()) or (select prive.mon_role()) = 'admin');
create policy profil_admin on public.profils for update to authenticated using ((select prive.mon_role()) = 'admin') with check ((select prive.mon_role()) = 'admin');
commit;
select email, role from public.profils order by role, email;
