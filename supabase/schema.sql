-- Run this SQL in your Supabase project's SQL Editor

create table if not exists public.user_settings (
  user_id text primary key,
  cycle_length integer not null default 28,
  period_length integer not null default 5,
  updated_at timestamptz not null default now()
);

create table if not exists public.daily_logs (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  date date not null,
  flow text,
  mood text,
  symptoms text[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

-- Enable Realtime for live updates
alter publication supabase_realtime add table public.user_settings;
alter publication supabase_realtime add table public.daily_logs;

-- Row Level Security (RLS) for Supabase Email/Password Auth
alter table public.user_settings enable row level security;
alter table public.daily_logs enable row level security;

create policy "Users can manage their own settings"
  on public.user_settings
  for all
  to authenticated
  using (auth.uid()::text = user_id)
  with check (auth.uid()::text = user_id);

create policy "Users can manage their own logs"
  on public.daily_logs
  for all
  to authenticated
  using (auth.uid()::text = user_id)
  with check (auth.uid()::text = user_id);
