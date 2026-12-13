-- MAYA companion profile shared by Android and website.
create table if not exists public.companion_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  character jsonb not null default '{"name":"MAYA","tone":"স্নেহশীল, স্বাভাবিক ও বন্ধুত্বপূর্ণ","instructions":""}'::jsonb,
  skills jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.companion_settings enable row level security;
drop policy if exists "companion settings owner access" on public.companion_settings;
create policy "companion settings owner access"
  on public.companion_settings for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
