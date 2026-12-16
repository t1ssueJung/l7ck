-- Run in the Supabase SQL editor. Each teacher can access only their own row.
create table if not exists public.classrooms (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.classrooms enable row level security;
revoke all on public.classrooms from anon;
grant select, insert, update, delete on public.classrooms to authenticated;

create policy "Teachers read their own classroom"
on public.classrooms for select to authenticated
using ((select auth.uid()) = user_id);

create policy "Teachers create their own classroom"
on public.classrooms for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy "Teachers update their own classroom"
on public.classrooms for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Teachers delete their own classroom"
on public.classrooms for delete to authenticated
using ((select auth.uid()) = user_id);
