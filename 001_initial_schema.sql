-- Saudplay public platform schema for Supabase (Postgres).
-- Run this in Supabase SQL Editor. Review before production deployment.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null default 'Player' check (char_length(display_name) between 1 and 40),
  avatar_url text,
  bio text not null default '' check (char_length(bio) <= 240),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  desired_username text;
begin
  desired_username := lower(coalesce(new.raw_user_meta_data ->> 'username', 'player_' || substr(new.id::text, 1, 8)));
  if desired_username !~ '^[a-z0-9_]{3,20}$' then
    desired_username := 'player_' || substr(new.id::text, 1, 8);
  end if;
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    desired_username,
    left(coalesce(new.raw_user_meta_data ->> 'display_name', desired_username), 40)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined','blocked')),
  created_at timestamptz not null default now(),
  unique (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);

create table if not exists public.games (
  id text primary key check (id ~ '^[a-zA-Z0-9_-]{1,60}$'),
  title text not null,
  description text not null default '',
  version text not null,
  cover_url text,
  package_url text not null,
  package_sha256 text not null check (package_sha256 ~ '^[a-fA-F0-9]{64}$'),
  executable text not null,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  game_id text not null references public.games(id) on delete cascade,
  achievement_key text not null,
  unlocked_at timestamptz not null default now(),
  unique (user_id, game_id, achievement_key)
);

alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.games enable row level security;
alter table public.user_achievements enable row level security;

drop policy if exists "Profiles are visible to signed-in players" on public.profiles;
create policy "Profiles are visible to signed-in players"
on public.profiles for select to authenticated using (true);

drop policy if exists "Players can update their own profile" on public.profiles;
create policy "Players can update their own profile"
on public.profiles for update to authenticated using (auth.uid() = id)
with check (auth.uid() = id);

drop policy if exists "Players can see their friendships" on public.friendships;
create policy "Players can see their friendships"
on public.friendships for select to authenticated
using (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "Players can send friend requests" on public.friendships;
create policy "Players can send friend requests"
on public.friendships for insert to authenticated
with check (auth.uid() = requester_id and status = 'pending');

drop policy if exists "Recipient can respond to friend requests" on public.friendships;
create policy "Recipient can respond to friend requests"
on public.friendships for update to authenticated
using (auth.uid() = addressee_id and status = 'pending')
with check (auth.uid() = addressee_id and status in ('accepted','declined','blocked'));

drop policy if exists "Published games visible to everyone" on public.games;
create policy "Published games visible to everyone"
on public.games for select to anon, authenticated using (published = true);

drop policy if exists "Players can see their achievements" on public.user_achievements;
create policy "Players can see their achievements"
on public.user_achievements for select to authenticated using (auth.uid() = user_id);

-- IMPORTANT:
-- Do not allow the desktop app to insert achievements or publish games.
-- Add server-side Edge Functions using a protected service role secret to validate
-- gameplay events and grant achievements. Never embed the service role key in Electron.
-- Add publisher/admin roles and protected server functions before allowing game uploads.
