-- Run once in Supabase: SQL Editor > New query > paste > Run.
create table public.admins (user_id uuid primary key references auth.users(id) on delete cascade);
create table public.reviews (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null default 'review' check (kind in ('review','suggestion','bug')),
  rating int not null check (rating between 1 and 5),
  name text not null default '' check (char_length(name) <= 60),
  message text not null check (char_length(message) between 3 and 2000),
  status text not null default 'new' check (status in ('new','seen','done'))
);
alter table public.admins enable row level security;   -- no policies: nobody can read or change it through the API
alter table public.reviews enable row level security;

create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

revoke all on public.admins, public.reviews from anon, authenticated;
grant insert (kind, rating, name, message) on public.reviews to anon, authenticated;
grant select, delete on public.reviews to authenticated;
grant update (status) on public.reviews to authenticated;

create policy "anyone can send feedback" on public.reviews for insert to anon, authenticated with check (status = 'new');
create policy "admins read"   on public.reviews for select to authenticated using (public.is_admin());
create policy "admins update" on public.reviews for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins delete" on public.reviews for delete to authenticated using (public.is_admin());

-- After creating your own user (Authentication > Users > Add user), make it the admin:
-- insert into public.admins (user_id) select id from auth.users where email = 'YOUR_EMAIL';
