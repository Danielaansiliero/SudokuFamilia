-- Sudoku da Família - Schema Supabase
-- Cole e execute este script no SQL Editor do seu projeto Supabase.

create extension if not exists pgcrypto;

create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  family_code text not null,
  nickname text not null,
  avatar text not null default '🧩',
  theme text not null default 'rose',
  created_at timestamptz not null default now()
);

create unique index if not exists players_family_nickname_uidx
  on public.players (family_id, lower(nickname));

create table if not exists public.player_secrets (
  player_id uuid primary key references public.players(id) on delete cascade,
  pin_hash text not null
);

create table if not exists public.scores (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  player_nickname text not null,
  player_avatar text not null,
  mode text not null check (mode in ('classic', 'daily')),
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard', 'expert')),
  daily_date text,
  seconds int not null check (seconds >= 0),
  errors int not null default 0 check (errors >= 0),
  hints_used int not null default 0 check (hints_used >= 0),
  points int not null check (points >= 0),
  created_at timestamptz not null default now()
);

create index if not exists scores_family_created_idx
  on public.scores (family_id, created_at desc);

-- Only one daily score per player per day. Remove older duplicates first
-- (keeps the earliest submission) so the unique index can be created.
delete from public.scores s
using public.scores k
where s.mode = 'daily' and k.mode = 'daily'
  and s.player_id = k.player_id and s.daily_date = k.daily_date
  and (k.created_at, k.id) < (s.created_at, s.id);

create unique index if not exists scores_daily_once_uidx
  on public.scores (player_id, daily_date) where mode = 'daily';

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  player_nickname text not null,
  player_avatar text not null,
  kind text not null default 'text' check (kind in ('text', 'achievement')),
  text text not null,
  reactions jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_family_created_idx
  on public.chat_messages (family_id, created_at asc);

-- RLS
alter table public.families enable row level security;
alter table public.players enable row level security;
alter table public.player_secrets enable row level security;
alter table public.scores enable row level security;
alter table public.chat_messages enable row level security;

-- player_secrets não tem policies: nunca fica acessível pela API pública!

drop policy if exists "families_select" on public.families;
create policy "families_select" on public.families for select using (true);

drop policy if exists "players_select" on public.players;
create policy "players_select" on public.players for select using (true);

drop policy if exists "players_update_theme" on public.players;
create policy "players_update_theme" on public.players for update using (true) with check (true);

drop policy if exists "scores_select" on public.scores;
create policy "scores_select" on public.scores for select using (true);

drop policy if exists "scores_insert" on public.scores;
create policy "scores_insert" on public.scores for insert with check (true);

drop policy if exists "chat_select" on public.chat_messages;
create policy "chat_select" on public.chat_messages for select using (true);

drop policy if exists "chat_insert" on public.chat_messages;
create policy "chat_insert" on public.chat_messages for insert with check (char_length(trim(text)) > 0);

-- RPCs para cadastro e login seguro com PIN
create or replace function public.register_family_player(
  p_family_code text,
  p_nickname text,
  p_avatar text,
  p_pin text,
  p_theme text default 'rose'
) returns public.players
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text := coalesce(nullif(upper(regexp_replace(trim(p_family_code), '\s+', '-', 'g')), ''), 'FAMILIA');
  v_family public.families;
  v_player public.players;
begin
  if p_pin !~ '^\d{4}$' then
    raise exception 'O PIN deve ter exatamente 4 números.';
  end if;

  insert into public.families (code) values (v_code) on conflict (code) do nothing;
  select * into v_family from public.families where code = v_code;

  if exists (
    select 1 from public.players
    where family_id = v_family.id and lower(nickname) = lower(trim(p_nickname))
  ) then
    raise exception 'Já existe alguém com esse apelido.';
  end if;

  insert into public.players (family_id, family_code, nickname, avatar, theme)
  values (v_family.id, v_family.code, trim(p_nickname), p_avatar, p_theme)
  returning * into v_player;

  insert into public.player_secrets (player_id, pin_hash)
  values (v_player.id, crypt(p_pin, gen_salt('bf')));

  insert into public.chat_messages (family_id, player_id, player_nickname, player_avatar, kind, text)
  values (
    v_family.id,
    v_player.id,
    v_player.nickname,
    v_player.avatar,
    'achievement',
    '👋 ' || v_player.nickname || ' entrou no Sudoku da Família!'
  );

  return v_player;
end;
$$;

create or replace function public.login_family_player(
  p_family_code text,
  p_player_id uuid,
  p_pin text
) returns public.players
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text := upper(regexp_replace(trim(p_family_code), '\s+', '-', 'g'));
  v_player public.players;
  v_hash text;
begin
  select p.* into v_player
  from public.players p
  where p.id = p_player_id and p.family_code = v_code;

  if not found then
    raise exception 'Jogador não encontrado.';
  end if;

  select pin_hash into v_hash from public.player_secrets where player_id = v_player.id;
  if v_hash is null or crypt(p_pin, v_hash) <> v_hash then
    raise exception 'PIN incorreto.';
  end if;

  return v_player;
end;
$$;

create or replace function public.toggle_chat_reaction(
  p_message_id uuid,
  p_player_id uuid,
  p_emoji text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reactions jsonb;
  v_arr jsonb;
  v_pid text := p_player_id::text;
begin
  select reactions into v_reactions from public.chat_messages where id = p_message_id for update;
  if not found then
    return;
  end if;

  v_arr := coalesce(v_reactions -> p_emoji, '[]'::jsonb);
  if v_arr ? v_pid then
    select coalesce(jsonb_agg(elem), '[]'::jsonb) into v_arr
    from jsonb_array_elements_text(v_arr) elem
    where elem <> v_pid;
  else
    v_arr := v_arr || to_jsonb(v_pid);
  end if;

  if jsonb_array_length(v_arr) = 0 then
    v_reactions := v_reactions - p_emoji;
  else
    v_reactions := jsonb_set(v_reactions, array[p_emoji], v_arr, true);
  end if;

  update public.chat_messages set reactions = v_reactions where id = p_message_id;
end;
$$;

-- Habilita Realtime para chat e ranking
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages'
  ) then
    alter publication supabase_realtime add table public.chat_messages;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'scores'
  ) then
    alter publication supabase_realtime add table public.scores;
  end if;
end $$;
