-- Private chat between members and Jojo (the admin). Messages are deleted
-- after 24 hours. Run in the Supabase SQL Editor AFTER social.sql (it uses
-- its helpers). Safe to run again.
--
-- Who can chat: signed in, not blocked, with an active Standard or Premium
-- subscription. The admin can always answer.

create table if not exists public.vip_messages (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade, -- member side of the conversation
    sender_is_admin boolean not null,
    body text not null check (char_length(btrim(body)) between 1 and 1000),
    created_at timestamptz not null default now(),
    read_at timestamptz
);

create index if not exists vip_messages_user_idx on public.vip_messages (user_id, created_at);
create index if not exists vip_messages_created_idx on public.vip_messages (created_at);

alter table public.vip_messages enable row level security;
revoke all on table public.vip_messages from public, anon, authenticated;
grant select, insert, update, delete on table public.vip_messages to service_role;

create or replace function public.purge_old_messages()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    removed integer;
begin
    delete from public.vip_messages where created_at <= pg_catalog.now() - interval '24 hours';
    get diagnostics removed = row_count;
    return removed;
end;
$$;

revoke all on function public.purge_old_messages() from public, anon, authenticated;
grant execute on function public.purge_old_messages() to service_role;

create or replace function public.vip_message_json(m public.vip_messages)
returns jsonb
language sql
immutable
set search_path = ''
as $$
    select jsonb_build_object(
        'id', m.id,
        'body', m.body,
        'fromAdmin', m.sender_is_admin,
        'createdAt', m.created_at,
        'readAt', m.read_at
    );
$$;

revoke all on function public.vip_message_json(public.vip_messages) from public, anon, authenticated;

-- null when the caller may chat, else 'signin' | 'blocked' | 'subscribe'.
create or replace function public.vip_chat_refusal(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
    select case
        when p_user_id is null then 'signin'
        when public.vip_is_admin(p_user_id) then null
        when exists (select 1 from public.profiles where id = p_user_id and is_blocked) then 'blocked'
        when public.vip_active_plan(p_user_id) = 'none' then 'subscribe'
        else null
    end;
$$;

revoke all on function public.vip_chat_refusal(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Member side.
-- ---------------------------------------------------------------------------
create or replace function public.chat_my_messages()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    uid uuid := auth.uid();
    refusal text := public.vip_chat_refusal(uid);
    result jsonb;
begin
    if uid is null then
        return jsonb_build_object('canChat', false, 'reason', 'signin', 'messages', '[]'::jsonb);
    end if;

    select coalesce(jsonb_agg(public.vip_message_json(m) order by m.created_at, m.id), '[]'::jsonb)
    into result
    from public.vip_messages m
    where m.user_id = uid and m.created_at > pg_catalog.now() - interval '24 hours';

    update public.vip_messages
    set read_at = pg_catalog.now()
    where user_id = uid and sender_is_admin and read_at is null
        and created_at > pg_catalog.now() - interval '24 hours';

    return jsonb_build_object('canChat', refusal is null, 'reason', refusal, 'messages', result);
end;
$$;

revoke all on function public.chat_my_messages() from public, anon;
grant execute on function public.chat_my_messages() to authenticated;

create or replace function public.chat_send(p_body text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    uid uuid := auth.uid();
    refusal text := public.vip_chat_refusal(uid);
    clean_body text := pg_catalog.btrim(coalesce(p_body, ''));
    msg public.vip_messages%rowtype;
begin
    if refusal = 'signin' then
        raise exception 'Sign-in required' using errcode = '42501';
    elsif refusal = 'blocked' then
        raise exception 'This account is blocked' using errcode = '42501';
    elsif refusal = 'subscribe' then
        raise exception 'An active subscription is required to chat' using errcode = '42501';
    end if;
    if public.vip_is_admin(uid) then
        raise exception 'Use admin_chat_send to answer a member' using errcode = '22023';
    end if;
    if char_length(clean_body) not between 1 and 1000 then
        raise exception 'A message must be 1 to 1000 characters' using errcode = '22023';
    end if;
    if (
        select count(*) from public.vip_messages
        where user_id = uid and not sender_is_admin and created_at > pg_catalog.now() - interval '1 minute'
    ) >= 20 then
        raise exception 'Too many messages, try again in a minute' using errcode = '54000';
    end if;

    perform public.purge_old_messages();

    insert into public.vip_messages (user_id, sender_is_admin, body)
    values (uid, false, clean_body)
    returning * into msg;
    return public.vip_message_json(msg);
end;
$$;

revoke all on function public.chat_send(text) from public, anon;
grant execute on function public.chat_send(text) to authenticated;

-- Admin: unread member messages; member: unread admin messages (last 24 h).
create or replace function public.chat_unread_count()
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    uid uuid := auth.uid();
begin
    if uid is null then
        return 0;
    end if;
    if public.vip_is_admin(uid) then
        return (select count(*) from public.vip_messages
                where not sender_is_admin and read_at is null
                    and created_at > pg_catalog.now() - interval '24 hours');
    end if;
    return (select count(*) from public.vip_messages
            where user_id = uid and sender_is_admin and read_at is null
                and created_at > pg_catalog.now() - interval '24 hours');
end;
$$;

revoke all on function public.chat_unread_count() from public, anon;
grant execute on function public.chat_unread_count() to authenticated;

-- ---------------------------------------------------------------------------
-- Admin side.
-- ---------------------------------------------------------------------------
create or replace function public.admin_chat_threads()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
    perform public.vip_require_admin();
    return coalesce((
        select jsonb_agg(jsonb_build_object(
            'userId', t.user_id,
            'username', p.username,
            'avatarUrl', p.avatar_url,
            'plan', public.vip_active_plan(t.user_id),
            'lastBody', t.last_body,
            'lastAt', t.last_at,
            'unread', t.unread
        ) order by t.last_at desc)
        from (
            select distinct on (m.user_id)
                m.user_id,
                m.body as last_body,
                m.created_at as last_at,
                (select count(*)::int from public.vip_messages u
                 where u.user_id = m.user_id and not u.sender_is_admin and u.read_at is null
                     and u.created_at > pg_catalog.now() - interval '24 hours') as unread
            from public.vip_messages m
            where m.created_at > pg_catalog.now() - interval '24 hours'
            order by m.user_id, m.created_at desc, m.id desc
        ) t
        left join public.profiles p on p.id = t.user_id
    ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_chat_threads() from public, anon;
grant execute on function public.admin_chat_threads() to authenticated;

create or replace function public.admin_chat_messages(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    result jsonb;
begin
    perform public.vip_require_admin();

    select coalesce(jsonb_agg(public.vip_message_json(m) order by m.created_at, m.id), '[]'::jsonb)
    into result
    from public.vip_messages m
    where m.user_id = p_user_id and m.created_at > pg_catalog.now() - interval '24 hours';

    update public.vip_messages
    set read_at = pg_catalog.now()
    where user_id = p_user_id and not sender_is_admin and read_at is null
        and created_at > pg_catalog.now() - interval '24 hours';

    return result;
end;
$$;

revoke all on function public.admin_chat_messages(uuid) from public, anon;
grant execute on function public.admin_chat_messages(uuid) to authenticated;

create or replace function public.admin_chat_send(p_user_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    clean_body text := pg_catalog.btrim(coalesce(p_body, ''));
    msg public.vip_messages%rowtype;
begin
    perform public.vip_require_admin();
    if char_length(clean_body) not between 1 and 1000 then
        raise exception 'A message must be 1 to 1000 characters' using errcode = '22023';
    end if;
    if p_user_id is null or not exists (select 1 from auth.users where id = p_user_id) then
        raise exception 'Member not found' using errcode = 'P0002';
    end if;
    if public.vip_is_admin(p_user_id) then
        raise exception 'Choose a member conversation' using errcode = '22023';
    end if;

    perform public.purge_old_messages();

    insert into public.vip_messages (user_id, sender_is_admin, body)
    values (p_user_id, true, clean_body)
    returning * into msg;
    return public.vip_message_json(msg);
end;
$$;

revoke all on function public.admin_chat_send(uuid, text) from public, anon;
grant execute on function public.admin_chat_send(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Hourly purge with pg_cron (reads already ignore messages older than 24 h).
-- ---------------------------------------------------------------------------
create extension if not exists pg_cron;

do $$
begin
    if exists (select 1 from cron.job where jobname = 'purge-vip-messages') then
        perform cron.unschedule('purge-vip-messages');
    end if;
    perform cron.schedule('purge-vip-messages', '0 * * * *', 'select public.purge_old_messages()');
end;
$$;
