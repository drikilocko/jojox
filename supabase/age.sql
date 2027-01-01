-- 18+ only: every new account must carry a birth date (user metadata
-- `birthdate`, format YYYY-MM-DD) showing the person is at least 18.
-- The app checks it first; this trigger makes sure nobody can skip the check
-- by calling the sign-up API directly. Runs after social.sql. Safe to rerun.
--
-- Note: accounts created by hand in the Supabase dashboard have no birth date
-- and are refused too. Create them through the site instead.

alter table public.profiles
    add column if not exists birth_date date;

create or replace function public.vip_birthdate_from_meta(meta jsonb)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
    raw text := pg_catalog.btrim(coalesce(meta ->> 'birthdate', ''));
begin
    if raw !~ '^\d{4}-\d{2}-\d{2}$' then
        return null;
    end if;
    return raw::date;
exception when others then
    return null;
end;
$$;

revoke all on function public.vip_birthdate_from_meta(jsonb) from public, anon, authenticated;

create or replace function public.enforce_adult_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    born date := public.vip_birthdate_from_meta(new.raw_user_meta_data);
begin
    if born is null
        or born < date '1900-01-01'
        or born > (pg_catalog.now() at time zone 'utc')::date - interval '18 years' then
        raise exception 'You must be 18 or older to create an account' using errcode = '42501';
    end if;
    return new;
end;
$$;

revoke all on function public.enforce_adult_signup() from public, anon, authenticated;

drop trigger if exists enforce_adult_signup on auth.users;
create trigger enforce_adult_signup
    before insert on auth.users
    for each row execute procedure public.enforce_adult_signup();

-- Keep the birth date on the profile (after handle_new_user created it).
create or replace function public.store_signup_birthdate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    update public.profiles
    set birth_date = public.vip_birthdate_from_meta(new.raw_user_meta_data)
    where id = new.id and birth_date is null;
    return new;
end;
$$;

revoke all on function public.store_signup_birthdate() from public, anon, authenticated;

-- Trigger names run in alphabetical order: this one fires after
-- on_auth_user_created, which inserts the profile.
drop trigger if exists on_auth_user_created_zz_birthdate on auth.users;
create trigger on_auth_user_created_zz_birthdate
    after insert on auth.users
    for each row execute procedure public.store_signup_birthdate();
