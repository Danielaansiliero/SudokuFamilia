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

-- Tentativas de login (anti força-bruta do PIN de 4 dígitos)
create table if not exists public.login_attempts (
  player_id uuid not null references public.players(id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index if not exists login_attempts_player_idx
  on public.login_attempts (player_id, attempted_at desc);

-- Sessões: o login devolve um token aleatório; só o hash (sha256) fica no banco.
-- O app envia o token no header "x-session-token" e as policies RLS usam isso.
create table if not exists public.player_sessions (
  token_hash text primary key,
  player_id uuid not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);
create index if not exists player_sessions_player_idx on public.player_sessions (player_id);

-- Quem é o jogador desta requisição? (nulo se não houver sessão válida)
create or replace function public.current_player_id() returns uuid
language sql stable security definer
set search_path = public, extensions
as $$
  select s.player_id
  from public.player_sessions s
  where s.expires_at > now()
    and s.token_hash = encode(
      digest(
        coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-session-token', ''),
        'sha256'
      ),
      'hex'
    )
$$;

create or replace function public.current_family_id() returns uuid
language sql stable security definer
set search_path = public, extensions
as $$
  select p.family_id from public.players p where p.id = public.current_player_id()
$$;

-- RLS
alter table public.login_attempts enable row level security;
alter table public.player_sessions enable row level security;
alter table public.families enable row level security;
alter table public.players enable row level security;
alter table public.player_secrets enable row level security;
alter table public.scores enable row level security;
alter table public.chat_messages enable row level security;

-- player_secrets, login_attempts e player_sessions não têm policies:
-- nunca ficam acessíveis pela API pública.

-- Remove policies antigas (abertas)
drop policy if exists "families_select" on public.families;
drop policy if exists "players_select" on public.players;
drop policy if exists "players_update_theme" on public.players;
drop policy if exists "players_update_self" on public.players;
drop policy if exists "scores_select" on public.scores;
drop policy if exists "scores_insert" on public.scores;
drop policy if exists "chat_select" on public.chat_messages;
drop policy if exists "chat_insert" on public.chat_messages;

-- Cada pessoa só enxerga a PRÓPRIA família
create policy "families_select" on public.families
  for select using (id = public.current_family_id());

create policy "players_select" on public.players
  for select using (family_id = public.current_family_id());

-- Só edita o próprio perfil, e apenas as colunas theme e avatar (via GRANT)
create policy "players_update_self" on public.players
  for update using (id = public.current_player_id())
  with check (id = public.current_player_id());

revoke update on public.players from anon, authenticated;
grant update (theme, avatar) on public.players to anon, authenticated;
alter table public.players drop constraint if exists players_theme_chk;
alter table public.players add constraint players_theme_chk
  check (theme in ('rose', 'ocean', 'mint', 'lavender', 'dark'));
alter table public.players drop constraint if exists players_avatar_len_chk;
alter table public.players add constraint players_avatar_len_chk check (char_length(avatar) <= 16);
alter table public.players drop constraint if exists players_nick_len_chk;
alter table public.players add constraint players_nick_len_chk check (char_length(nickname) between 2 and 30);

create policy "scores_select" on public.scores
  for select using (family_id = public.current_family_id());

-- Só registra pontuação em nome de si mesmo, com valores plausíveis
create policy "scores_insert" on public.scores for insert with check (
  player_id = public.current_player_id()
  and family_id = public.current_family_id()
  and points between 0 and 900
  and seconds between 0 and 172800
  and errors <= 200 and hints_used <= 200
);

create policy "chat_select" on public.chat_messages
  for select using (family_id = public.current_family_id());

-- Só escreve como si mesmo
create policy "chat_insert" on public.chat_messages for insert with check (
  player_id = public.current_player_id()
  and family_id = public.current_family_id()
  and char_length(trim(text)) between 1 and 500
);

-- Lista os membros de uma família para a tela de login (sem sessão).
-- Exige conhecer o código da família; não expõe mais nada.
create or replace function public.list_family_members(p_family_code text)
returns jsonb
language plpgsql stable security definer
set search_path = public, extensions
as $$
declare
  v_code text := upper(regexp_replace(trim(p_family_code), '\s+', '-', 'g'));
  v_family public.families;
begin
  select * into v_family from public.families where code = v_code;
  if not found then
    return jsonb_build_object('familyId', '', 'familyCode', v_code, 'members', '[]'::jsonb);
  end if;
  return jsonb_build_object(
    'familyId', v_family.id,
    'familyCode', v_family.code,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'nickname', p.nickname, 'avatar', p.avatar, 'theme', p.theme
      ) order by p.created_at)
      from public.players p where p.family_id = v_family.id
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.create_session(p_player_id uuid) returns text
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_token text := encode(gen_random_bytes(32), 'hex');
begin
  delete from public.player_sessions where expires_at < now();
  insert into public.player_sessions (token_hash, player_id)
  values (encode(digest(v_token, 'sha256'), 'hex'), p_player_id);
  return v_token;
end;
$$;
revoke execute on function public.create_session(uuid) from public, anon, authenticated;

-- A assinatura de retorno mudou (jsonb com token): remove as versões antigas
drop function if exists public.register_family_player(text, text, text, text, text);
drop function if exists public.login_family_player(text, uuid, text);
drop function if exists public.toggle_chat_reaction(uuid, uuid, text);

create or replace function public.register_family_player(
  p_family_code text,
  p_nickname text,
  p_avatar text,
  p_pin text,
  p_theme text default 'rose'
) returns jsonb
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

  return to_jsonb(v_player) || jsonb_build_object('token', public.create_session(v_player.id));
end;
$$;

create or replace function public.login_family_player(
  p_family_code text,
  p_player_id uuid,
  p_pin text
) returns jsonb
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

  -- Bloqueio: 5 erros nos últimos 15 minutos
  if (
    select count(*) from public.login_attempts
    where player_id = v_player.id and attempted_at > now() - interval '15 minutes'
  ) >= 5 then
    raise exception 'Muitas tentativas. Aguarde 15 minutos e tente de novo.';
  end if;

  select pin_hash into v_hash from public.player_secrets where player_id = v_player.id;
  if v_hash is null or crypt(p_pin, v_hash) <> v_hash then
    -- Não usa raise: a exceção desfaria o registro da tentativa. Retorna nulo.
    insert into public.login_attempts (player_id) values (v_player.id);
    return null;
  end if;

  delete from public.login_attempts where player_id = v_player.id;
  return to_jsonb(v_player) || jsonb_build_object('token', public.create_session(v_player.id));
end;
$$;

-- A sessão ainda é válida? (o app chama ao abrir)
create or replace function public.session_valid() returns boolean
language sql stable security definer
set search_path = public, extensions
as $$ select public.current_player_id() is not null $$;

create or replace function public.logout_session() returns void
language sql security definer
set search_path = public, extensions
as $$
  delete from public.player_sessions
  where token_hash = encode(
    digest(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-session-token', ''), 'sha256'),
    'hex'
  )
$$;

-- O jogador vem da sessão, não do parâmetro (impede reagir em nome de outro)
create or replace function public.toggle_chat_reaction(
  p_message_id uuid,
  p_emoji text
) returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_reactions jsonb;
  v_arr jsonb;
  v_pid text := public.current_player_id()::text;
begin
  if v_pid is null or char_length(p_emoji) > 16 then
    raise exception 'Sessão inválida.';
  end if;

  select reactions into v_reactions
  from public.chat_messages
  where id = p_message_id and family_id = public.current_family_id()
  for update;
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
