-- VIP plans: Standard (30,000 XOF), Premium (50,000 XOF) and custom requests.
-- Run in the Supabase SQL Editor after schema.sql and video-library.sql, then
-- run admin-dashboard.sql. Safe to run again.
--
-- The plan of a paid code comes from its order id: PASS-<n> is Standard,
-- PREM-<n> is Premium. The saspay-checkout function only issues a code after
-- SasPay reports SUCCESS for the exact price of that plan.

-- 1. Plan on each access code (manual codes and older codes are Standard).
alter table public.vip_access_codes
    add column if not exists plan text not null default 'standard';

alter table public.vip_access_codes
    drop constraint if exists vip_access_codes_plan_check;
alter table public.vip_access_codes
    add constraint vip_access_codes_plan_check check (plan in ('standard', 'premium'));

-- 2. Premium videos.
alter table public.vip_videos
    drop constraint if exists vip_videos_visibility_check;
alter table public.vip_videos
    add constraint vip_videos_visibility_check check (visibility in ('public', 'members', 'premium'));

-- 3. Paid codes: accept Premium order ids and record the plan.
create or replace function public.issue_vip_access_code(p_order_id text)
returns table (code text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
    generated_code text;
    generated_token text;
    generated_expiry timestamptz;
    order_plan text;
begin
    if p_order_id is null or p_order_id !~ '^(PASS|PREM)-[0-9]+$' then
        raise exception 'Invalid subscription order id';
    end if;
    order_plan := case when p_order_id like 'PREM-%' then 'premium' else 'standard' end;

    select vip_access_codes.code_value, vip_access_codes.expires_at
    into generated_code, generated_expiry
    from public.vip_access_codes
    where vip_access_codes.payment_order_id = p_order_id;

    if found then
        return query select generated_code, generated_expiry;
        return;
    end if;

    loop
        generated_token := pg_catalog.translate(
            pg_catalog.encode(extensions.gen_random_bytes(9), 'base64'),
            '+/',
            '-_'
        );
        generated_code := pg_catalog.substr(generated_token, 1, 6)
            || '-' || pg_catalog.substr(generated_token, 7, 6);
        generated_expiry := pg_catalog.now() + interval '30 days';

        begin
            insert into public.vip_access_codes (
                code_hash,
                code_value,
                payment_order_id,
                expires_at,
                plan
            )
            values (
                pg_catalog.encode(
                    extensions.digest(pg_catalog.lower(generated_code), 'sha256'),
                    'hex'
                ),
                generated_code,
                p_order_id,
                generated_expiry,
                order_plan
            );

            return query select generated_code, generated_expiry;
            return;
        exception when unique_violation then
            select vip_access_codes.code_value, vip_access_codes.expires_at
            into generated_code, generated_expiry
            from public.vip_access_codes
            where vip_access_codes.payment_order_id = p_order_id;

            if found then
                return query select generated_code, generated_expiry;
                return;
            end if;
        end;
    end loop;
end;
$$;

revoke all on function public.issue_vip_access_code(text) from public, anon, authenticated;
grant execute on function public.issue_vip_access_code(text) to service_role;

-- 4. Access check that also returns the plan (used by the video-library function).
create or replace function public.redeem_vip_access(
    p_code text,
    p_installation_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    access_expiry timestamptz;
    access_plan text;
begin
    access_expiry := public.redeem_vip_access_code(p_code, p_installation_id);
    if access_expiry is null then
        return null;
    end if;

    select vip_access_codes.plan into access_plan
    from public.vip_access_codes
    where code_hash = pg_catalog.encode(
        extensions.digest(pg_catalog.lower(pg_catalog.btrim(p_code)), 'sha256'),
        'hex'
    );

    return jsonb_build_object('expiresAt', access_expiry, 'plan', coalesce(access_plan, 'standard'));
end;
$$;

revoke all on function public.redeem_vip_access(text, text) from public, anon, authenticated;
grant execute on function public.redeem_vip_access(text, text) to service_role;

-- 5. Custom ("sur mesure") requests left from the payment page.
create table if not exists public.vip_custom_requests (
    id uuid primary key default gen_random_uuid(),
    name text not null check (length(btrim(name)) between 1 and 120),
    contact text not null check (length(btrim(contact)) between 5 and 120),
    message text not null check (length(btrim(message)) between 5 and 2000),
    handled boolean not null default false,
    created_at timestamptz not null default now()
);

alter table public.vip_custom_requests enable row level security;
revoke all on table public.vip_custom_requests from public, anon, authenticated;

create or replace function public.submit_vip_custom_request(
    p_name text,
    p_contact text,
    p_message text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
    if p_name is null or length(btrim(p_name)) not between 1 and 120
        or p_contact is null or length(btrim(p_contact)) not between 5 and 120
        or p_message is null or length(btrim(p_message)) not between 5 and 2000 then
        raise exception 'Invalid custom request' using errcode = '22023';
    end if;

    -- Basic flood guard: one request per contact every 10 minutes, 30 per hour overall.
    if exists (
        select 1 from public.vip_custom_requests
        where lower(contact) = lower(btrim(p_contact))
            and created_at > pg_catalog.now() - interval '10 minutes'
    ) or (
        select count(*) from public.vip_custom_requests
        where created_at > pg_catalog.now() - interval '1 hour'
    ) >= 30 then
        raise exception 'Too many requests' using errcode = '54000';
    end if;

    insert into public.vip_custom_requests (name, contact, message)
    values (btrim(p_name), btrim(p_contact), btrim(p_message));
    return true;
end;
$$;

revoke all on function public.submit_vip_custom_request(text, text, text) from public;
grant execute on function public.submit_vip_custom_request(text, text, text) to anon, authenticated;

create or replace function public.vip_admin_custom_requests()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
    if not exists (
        select 1 from public.profiles
        where profiles.id = (select auth.uid()) and profiles.role = 'admin'
    ) then
        raise exception 'Admin access required' using errcode = '42501';
    end if;

    return coalesce((
        select jsonb_agg(jsonb_build_object(
            'id', r.id,
            'name', r.name,
            'contact', r.contact,
            'message', r.message,
            'handled', r.handled,
            'createdAt', r.created_at
        ) order by r.handled, r.created_at desc)
        from (
            select * from public.vip_custom_requests
            order by created_at desc
            limit 100
        ) r
    ), '[]'::jsonb);
end;
$$;

revoke all on function public.vip_admin_custom_requests() from public, anon;
grant execute on function public.vip_admin_custom_requests() to authenticated;

create or replace function public.vip_admin_set_request_handled(p_id uuid, p_handled boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
    if not exists (
        select 1 from public.profiles
        where profiles.id = (select auth.uid()) and profiles.role = 'admin'
    ) then
        raise exception 'Admin access required' using errcode = '42501';
    end if;

    update public.vip_custom_requests set handled = coalesce(p_handled, false) where id = p_id;
    return found;
end;
$$;

revoke all on function public.vip_admin_set_request_handled(uuid, boolean) from public, anon;
grant execute on function public.vip_admin_set_request_handled(uuid, boolean) to authenticated;
