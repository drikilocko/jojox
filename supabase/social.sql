-- Jojo social: real accounts, subscriptions, likes, saves, views, comments,
-- avatars and the admin (page owner) rights.
--
-- Run in the Supabase SQL Editor AFTER schema.sql, video-library.sql,
-- plans.sql and admin-dashboard.sql. Safe to run again (idempotent).
-- It redefines vip_admin_stats(): do not rerun admin-dashboard.sql after it.
--
-- Access rule ("can see video"):
--   public   -> anyone
--   members  -> active subscription (any plan) or admin
--   premium  -> active Premium subscription or admin
--   archived -> admin only
-- Blocked users cannot like or comment. Likes, comments, saves and views
-- require being signed in and able to see the video.

-- ---------------------------------------------------------------------------
-- 1. Profiles: username, bio, blocked flag.
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists bio text not null default '';
alter table public.profiles add column if not exists is_blocked boolean not null default false;

alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles add constraint profiles_username_format
    check (username is null or username ~ '^[a-z0-9._]{3,30}$');
alter table public.profiles drop constraint if exists profiles_bio_length;
alter table public.profiles add constraint profiles_bio_length
    check (char_length(bio) <= 150);

create unique index if not exists profiles_username_key on public.profiles (username);

-- Names nobody but the admin may take.
create or replace function public.vip_username_reserved(p_username text)
returns boolean
language sql
immutable
set search_path = ''
as $$
    select p_username in (
        'jojo', 'admin', 'administrateur', 'administrator', 'support',
        'officiel', 'official', 'moderateur', 'moderator', 'jojox'
    );
$$;

revoke all on function public.vip_username_reserved(text) from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    wanted text := pg_catalog.lower(pg_catalog.btrim(coalesce(new.raw_user_meta_data ->> 'username', '')));
begin
    if wanted !~ '^[a-z0-9._]{3,30}$'
        or public.vip_username_reserved(wanted)
        or exists (select 1 from public.profiles where profiles.username = wanted) then
        wanted := null;
    end if;

    begin
        insert into public.profiles (id, full_name, avatar_url, username)
        values (
            new.id,
            coalesce(new.raw_user_meta_data ->> 'full_name', ''),
            new.raw_user_meta_data ->> 'avatar_url',
            wanted
        )
        on conflict (id) do nothing;
    exception when unique_violation or check_violation then
        -- Username taken at the same moment: create the profile without it,
        -- the app then asks for one.
        insert into public.profiles (id, full_name)
        values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
        on conflict (id) do nothing;
    end;
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute procedure public.handle_new_user();

-- Admin profile: username "jojo" when not set yet.
update public.profiles
set username = 'jojo',
    full_name = case when full_name = '' then 'Jojo' else full_name end
where role = 'admin'
    and username is null
    and id = (select id from auth.users where lower(email) = lower('jojo@gmail.com') limit 1)
    and not exists (select 1 from public.profiles p where p.username = 'jojo');

-- ---------------------------------------------------------------------------
-- 2. Subscriptions and payments.
-- ---------------------------------------------------------------------------
create table if not exists public.vip_subscriptions (
    user_id uuid primary key references auth.users(id) on delete cascade,
    plan text not null check (plan in ('standard', 'premium')),
    expires_at timestamptz not null,
    updated_at timestamptz not null default now()
);

alter table public.vip_subscriptions enable row level security;
revoke all on table public.vip_subscriptions from public, anon, authenticated;
grant select on table public.vip_subscriptions to authenticated;
grant select, insert, update, delete on table public.vip_subscriptions to service_role;

drop policy if exists "Members read their own subscription" on public.vip_subscriptions;
create policy "Members read their own subscription"
    on public.vip_subscriptions for select to authenticated
    using (user_id = (select auth.uid()));

create table if not exists public.vip_payments (
    order_id text primary key check (order_id ~ '^(PASS|PREM)-[0-9]{1,20}$'),
    user_id uuid not null references auth.users(id) on delete cascade,
    plan text not null check (plan in ('standard', 'premium')),
    amount_xof integer not null check (amount_xof > 0),
    duration_months integer not null default 1,
    status text not null default 'pending' check (status in ('pending', 'completed', 'failed')),
    created_at timestamptz not null default now(),
    completed_at timestamptz
);

alter table public.vip_payments add column if not exists duration_months integer not null default 1;
alter table public.vip_payments drop constraint if exists vip_payments_duration_months_check;
alter table public.vip_payments
    add constraint vip_payments_duration_months_check check (duration_months between 1 and 100);

create index if not exists vip_payments_user_idx on public.vip_payments (user_id, created_at desc);
create index if not exists vip_payments_completed_idx on public.vip_payments (completed_at desc) where status = 'completed';

alter table public.vip_payments enable row level security;
revoke all on table public.vip_payments from public, anon, authenticated;
grant select, insert, update on table public.vip_payments to service_role;

-- Service role only: records a new order for a user (p_create), or returns the
-- existing one. The edge function refuses the order when userId is someone
-- else. Returns {orderId, userId, plan, amountXof, status}, or null when the
-- order does not exist and p_create is false (status checks never create).
drop function if exists public.register_vip_payment(text, uuid);
create or replace function public.register_vip_payment(
    p_order_id text,
    p_user_id uuid,
    p_create boolean,
    p_months integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    pay public.vip_payments%rowtype;
    order_plan text;
begin
    if p_order_id is null or p_order_id !~ '^(PASS|PREM)-[0-9]{1,20}$' then
        raise exception 'Invalid subscription order id' using errcode = '22023';
    end if;
    if p_user_id is null then
        raise exception 'Sign-in required' using errcode = '42501';
    end if;
    if p_months is null or p_months < 1 or p_months > 100 then
        raise exception 'Subscription duration must be between 1 and 100 months' using errcode = '22023';
    end if;
    order_plan := case when p_order_id like 'PREM-%' then 'premium' else 'standard' end;

    if p_create then
        insert into public.vip_payments (order_id, user_id, plan, amount_xof, duration_months)
        values (
            p_order_id,
            p_user_id,
            order_plan,
            (case when order_plan = 'premium' then 50000 else 30000 end) * p_months,
            p_months
        )
        on conflict (order_id) do nothing;
    end if;

    select * into pay from public.vip_payments where order_id = p_order_id;
    if not found then
        return null;
    end if;
    return jsonb_build_object(
        'orderId', pay.order_id,
        'userId', pay.user_id,
        'plan', pay.plan,
        'amountXof', pay.amount_xof,
        'durationMonths', pay.duration_months,
        'status', pay.status
    );
end;
$$;

create or replace function public.register_vip_payment(
    p_order_id text,
    p_user_id uuid,
    p_create boolean default true
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
    select public.register_vip_payment(p_order_id, p_user_id, p_create, 1);
$$;

revoke all on function public.register_vip_payment(text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.register_vip_payment(text, uuid, boolean) to service_role;
revoke all on function public.register_vip_payment(text, uuid, boolean, integer) from public, anon, authenticated;
grant execute on function public.register_vip_payment(text, uuid, boolean, integer) to service_role;

-- Service role only: called once SasPay confirmed the payment. Idempotent.
create or replace function public.activate_vip_subscription(p_order_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    pay public.vip_payments%rowtype;
    sub public.vip_subscriptions%rowtype;
begin
    select * into pay from public.vip_payments where order_id = p_order_id for update;
    if not found then
        raise exception 'Unknown subscription order' using errcode = 'P0002';
    end if;

    if pay.status = 'completed' then
        select * into sub from public.vip_subscriptions where user_id = pay.user_id;
        return jsonb_build_object('plan', coalesce(sub.plan, pay.plan), 'expiresAt', sub.expires_at);
    end if;

    update public.vip_payments
    set status = 'completed', completed_at = pg_catalog.now()
    where order_id = p_order_id;

    insert into public.vip_subscriptions as s (user_id, plan, expires_at, updated_at)
    values (
        pay.user_id,
        pay.plan,
        pg_catalog.now() + interval '30 days' * pay.duration_months,
        pg_catalog.now()
    )
    on conflict (user_id) do update
    set expires_at = case
            when s.plan = excluded.plan and s.expires_at > pg_catalog.now()
                then s.expires_at + interval '30 days' * pay.duration_months
            else pg_catalog.now() + interval '30 days' * pay.duration_months
        end,
        plan = excluded.plan,
        updated_at = pg_catalog.now()
    returning * into sub;

    return jsonb_build_object('plan', sub.plan, 'expiresAt', sub.expires_at);
end;
$$;

revoke all on function public.activate_vip_subscription(text) from public, anon, authenticated;
grant execute on function public.activate_vip_subscription(text) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Posts (vip_videos) and interactions.
-- ---------------------------------------------------------------------------
alter table public.vip_videos add column if not exists pinned boolean not null default false;
alter table public.vip_videos add column if not exists archived boolean not null default false;
alter table public.vip_videos add column if not exists comments_enabled boolean not null default true;

-- Archived posts are no longer readable by visitors.
drop policy if exists "Anyone can read public VIP videos" on public.vip_videos;
create policy "Anyone can read public VIP videos"
    on public.vip_videos for select to anon, authenticated
    using (visibility = 'public' and not archived);

create table if not exists public.vip_video_likes (
    video_id uuid not null references public.vip_videos(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (video_id, user_id)
);
create index if not exists vip_video_likes_user_idx on public.vip_video_likes (user_id, created_at desc);

create table if not exists public.vip_video_saves (
    video_id uuid not null references public.vip_videos(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (video_id, user_id)
);
create index if not exists vip_video_saves_user_idx on public.vip_video_saves (user_id, created_at desc);

create table if not exists public.vip_video_views (
    video_id uuid not null references public.vip_videos(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (video_id, user_id)
);

create table if not exists public.vip_video_comments (
    id uuid primary key default gen_random_uuid(),
    video_id uuid not null references public.vip_videos(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    parent_id uuid references public.vip_video_comments(id) on delete cascade,
    body text not null check (char_length(btrim(body)) between 1 and 500),
    hidden boolean not null default false,
    created_at timestamptz not null default now()
);
create index if not exists vip_video_comments_video_idx on public.vip_video_comments (video_id, created_at);
create index if not exists vip_video_comments_user_idx on public.vip_video_comments (user_id, created_at desc);

alter table public.vip_video_likes enable row level security;
alter table public.vip_video_saves enable row level security;
alter table public.vip_video_views enable row level security;
alter table public.vip_video_comments enable row level security;
revoke all on table public.vip_video_likes, public.vip_video_saves, public.vip_video_views, public.vip_video_comments
    from public, anon, authenticated;
grant select on table public.vip_video_likes, public.vip_video_saves, public.vip_video_views, public.vip_video_comments
    to service_role;

-- ---------------------------------------------------------------------------
-- 4. Avatars bucket: public read, 2 MB, JPEG/PNG/WebP, own folder only.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = true,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users read their own avatar files" on storage.objects;
create policy "Users read their own avatar files"
    on storage.objects for select to authenticated
    using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users upload their own avatar files" on storage.objects;
create policy "Users upload their own avatar files"
    on storage.objects for insert to authenticated
    with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users update their own avatar files" on storage.objects;
create policy "Users update their own avatar files"
    on storage.objects for update to authenticated
    using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
    with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users delete their own avatar files" on storage.objects;
create policy "Users delete their own avatar files"
    on storage.objects for delete to authenticated
    using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- 5. Internal helpers (not callable by clients).
-- ---------------------------------------------------------------------------
create or replace function public.vip_is_admin(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select p_user_id is not null and exists (
        select 1 from public.profiles where id = p_user_id and role = 'admin'
    );
$$;

create or replace function public.vip_active_plan(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
    select coalesce((
        select plan from public.vip_subscriptions
        where user_id = p_user_id and expires_at > pg_catalog.now()
    ), 'none');
$$;

create or replace function public.vip_can_see_video(p_video_id uuid, p_user_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    video public.vip_videos%rowtype;
    viewer_plan text;
begin
    select * into video from public.vip_videos where id = p_video_id;
    if not found then return false; end if;
    if public.vip_is_admin(p_user_id) then return true; end if;
    if video.archived then return false; end if;
    if video.visibility = 'public' then return true; end if;
    if p_user_id is null then return false; end if;
    viewer_plan := public.vip_active_plan(p_user_id);
    if video.visibility = 'members' then return viewer_plan in ('standard', 'premium'); end if;
    if video.visibility = 'premium' then return viewer_plan = 'premium'; end if;
    return false;
end;
$$;

-- Signed-in, not blocked, and able to see the video; raises otherwise.
create or replace function public.vip_require_interaction(p_video_id uuid, p_check_blocked boolean)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    uid uuid := auth.uid();
begin
    if uid is null then
        raise exception 'Sign-in required' using errcode = '42501';
    end if;
    if p_check_blocked and exists (select 1 from public.profiles where id = uid and is_blocked) then
        raise exception 'This account is blocked' using errcode = '42501';
    end if;
    if not public.vip_can_see_video(p_video_id, uid) then
        raise exception 'Video not available' using errcode = '42501';
    end if;
    return uid;
end;
$$;

create or replace function public.vip_account_json(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
    select jsonb_build_object(
        'id', u.id,
        'email', u.email,
        'username', p.username,
        'bio', coalesce(p.bio, ''),
        'avatarUrl', p.avatar_url,
        'role', coalesce(p.role, 'customer'),
        'isBlocked', coalesce(p.is_blocked, false),
        'plan', public.vip_active_plan(u.id),
        'expiresAt', (select s.expires_at from public.vip_subscriptions s
                      where s.user_id = u.id and s.expires_at > pg_catalog.now())
    )
    from auth.users u
    left join public.profiles p on p.id = u.id
    where u.id = p_user_id;
$$;

create or replace function public.vip_comment_json(p_comment_id uuid, p_viewer uuid, p_viewer_is_admin boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
    select jsonb_build_object(
        'id', c.id,
        'parentId', c.parent_id,
        'body', c.body,
        'createdAt', c.created_at,
        'user', jsonb_build_object(
            'id', c.user_id,
            'username', p.username,
            'avatarUrl', p.avatar_url,
            'isAdmin', coalesce(p.role = 'admin', false)
        ),
        'mine', p_viewer is not null and c.user_id = p_viewer
    ) || case when p_viewer_is_admin then jsonb_build_object('hidden', c.hidden) else '{}'::jsonb end
    from public.vip_video_comments c
    left join public.profiles p on p.id = c.user_id
    where c.id = p_comment_id;
$$;

create or replace function public.vip_require_admin()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    uid uuid := auth.uid();
begin
    if not public.vip_is_admin(uid) then
        raise exception 'Admin access required' using errcode = '42501';
    end if;
    return uid;
end;
$$;

revoke all on function public.vip_is_admin(uuid) from public, anon, authenticated;
revoke all on function public.vip_active_plan(uuid) from public, anon, authenticated;
revoke all on function public.vip_can_see_video(uuid, uuid) from public, anon, authenticated;
revoke all on function public.vip_require_interaction(uuid, boolean) from public, anon, authenticated;
revoke all on function public.vip_account_json(uuid) from public, anon, authenticated;
revoke all on function public.vip_comment_json(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.vip_require_admin() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Feed (service role only, used by the video-library edge function).
-- Returns {plan, isAdmin, videos:[{id, title, caption, visibility, createdAt,
-- pinned, archived, commentsEnabled, objectPath, coverPath, canSee, likeCount,
-- commentCount, viewCount, likedByMe, savedByMe}]}, pinned first then newest.
-- Archived posts are included for the admin only.
-- ---------------------------------------------------------------------------
create or replace function public.vip_feed_for(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    admin boolean := public.vip_is_admin(p_user_id);
    viewer_plan text := case when p_user_id is null then 'none' else public.vip_active_plan(p_user_id) end;
begin
    return jsonb_build_object(
        'plan', viewer_plan,
        'isAdmin', admin,
        'videos', coalesce((
            select jsonb_agg(jsonb_build_object(
                'id', v.id,
                'title', v.title,
                'caption', v.description,
                'visibility', v.visibility,
                'createdAt', v.created_at,
                'pinned', v.pinned,
                'archived', v.archived,
                'commentsEnabled', v.comments_enabled,
                'objectPath', v.object_path,
                'coverPath', v.cover_path,
                'canSee', admin
                    or v.visibility = 'public'
                    or (v.visibility = 'members' and viewer_plan in ('standard', 'premium'))
                    or (v.visibility = 'premium' and viewer_plan = 'premium'),
                'likeCount', (select count(*) from public.vip_video_likes l where l.video_id = v.id),
                'commentCount', (select count(*) from public.vip_video_comments c where c.video_id = v.id and not c.hidden),
                'viewCount', (select count(*) from public.vip_video_views w where w.video_id = v.id),
                'likedByMe', p_user_id is not null and exists (
                    select 1 from public.vip_video_likes l where l.video_id = v.id and l.user_id = p_user_id),
                'savedByMe', p_user_id is not null and exists (
                    select 1 from public.vip_video_saves s where s.video_id = v.id and s.user_id = p_user_id)
            ) order by v.pinned desc, v.created_at desc)
            from public.vip_videos v
            where admin or not v.archived
        ), '[]'::jsonb)
    );
end;
$$;

revoke all on function public.vip_feed_for(uuid) from public, anon, authenticated;
grant execute on function public.vip_feed_for(uuid) to service_role;

-- Admin grid: every post (archived included) with its counts and storage
-- paths. Same shape as vip_feed_for.
create or replace function public.admin_posts()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
    return public.vip_feed_for(public.vip_require_admin());
end;
$$;

revoke all on function public.admin_posts() from public, anon;
grant execute on function public.admin_posts() to authenticated;

-- ---------------------------------------------------------------------------
-- 7. User RPCs.
-- ---------------------------------------------------------------------------
create or replace function public.get_my_account()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    uid uuid := auth.uid();
begin
    if uid is null then
        raise exception 'Sign-in required' using errcode = '42501';
    end if;
    -- Accounts created before the profile trigger existed.
    insert into public.profiles (id) values (uid) on conflict (id) do nothing;
    return public.vip_account_json(uid);
end;
$$;

revoke all on function public.get_my_account() from public, anon;
grant execute on function public.get_my_account() to authenticated;

-- Null keeps the current value. p_bio '' clears the bio; p_avatar_url ''
-- removes the avatar. The avatar must be a public URL of the caller's own
-- folder in the avatars bucket. A username already taken raises 23505.
create or replace function public.update_my_profile(p_username text, p_bio text, p_avatar_url text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    uid uuid := auth.uid();
    admin boolean;
    new_username text;
    new_bio text;
    new_avatar text;
begin
    if uid is null then
        raise exception 'Sign-in required' using errcode = '42501';
    end if;
    insert into public.profiles (id) values (uid) on conflict (id) do nothing;
    admin := public.vip_is_admin(uid);

    if p_username is not null then
        new_username := pg_catalog.lower(pg_catalog.btrim(p_username));
        if new_username !~ '^[a-z0-9._]{3,30}$' then
            raise exception 'Username must be 3 to 30 characters: lowercase letters, digits, dots and underscores'
                using errcode = '22023';
        end if;
        if not admin and public.vip_username_reserved(new_username) then
            raise exception 'This username is already taken' using errcode = '23505';
        end if;
        if exists (select 1 from public.profiles where username = new_username and id <> uid) then
            raise exception 'This username is already taken' using errcode = '23505';
        end if;
    end if;

    if p_bio is not null then
        new_bio := pg_catalog.btrim(p_bio);
        if char_length(new_bio) > 150 then
            raise exception 'Bio must be 150 characters or less' using errcode = '22023';
        end if;
    end if;

    if p_avatar_url is not null then
        new_avatar := pg_catalog.btrim(p_avatar_url);
        if new_avatar = '' then
            new_avatar := null;
        elsif char_length(new_avatar) > 500
            or new_avatar !~ ('^https://[a-z0-9-]+\.supabase\.co/storage/v1/object/public/avatars/'
                || uid::text || '/[A-Za-z0-9._/-]+(\?[A-Za-z0-9=&._-]*)?$') then
            raise exception 'Invalid avatar URL' using errcode = '22023';
        end if;
    end if;

    begin
        update public.profiles
        set username = coalesce(new_username, username),
            bio = coalesce(new_bio, bio),
            avatar_url = case when p_avatar_url is null then avatar_url else new_avatar end
        where id = uid;
    exception when unique_violation then
        raise exception 'This username is already taken' using errcode = '23505';
    end;

    return public.vip_account_json(uid);
end;
$$;

revoke all on function public.update_my_profile(text, text, text) from public, anon;
grant execute on function public.update_my_profile(text, text, text) to authenticated;

create or replace function public.toggle_like(p_video_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    uid uuid := public.vip_require_interaction(p_video_id, true);
    now_liked boolean;
begin
    delete from public.vip_video_likes where video_id = p_video_id and user_id = uid;
    if found then
        now_liked := false;
    else
        insert into public.vip_video_likes (video_id, user_id) values (p_video_id, uid)
        on conflict do nothing;
        now_liked := true;
    end if;
    return jsonb_build_object(
        'liked', now_liked,
        'likeCount', (select count(*) from public.vip_video_likes where video_id = p_video_id)
    );
end;
$$;

revoke all on function public.toggle_like(uuid) from public, anon;
grant execute on function public.toggle_like(uuid) to authenticated;

create or replace function public.toggle_save(p_video_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    uid uuid := public.vip_require_interaction(p_video_id, false);
begin
    delete from public.vip_video_saves where video_id = p_video_id and user_id = uid;
    if found then
        return jsonb_build_object('saved', false);
    end if;
    insert into public.vip_video_saves (video_id, user_id) values (p_video_id, uid)
    on conflict do nothing;
    return jsonb_build_object('saved', true);
end;
$$;

revoke all on function public.toggle_save(uuid) from public, anon;
grant execute on function public.toggle_save(uuid) to authenticated;

create or replace function public.record_view(p_video_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    uid uuid := public.vip_require_interaction(p_video_id, false);
begin
    insert into public.vip_video_views (video_id, user_id) values (p_video_id, uid)
    on conflict do nothing;
end;
$$;

revoke all on function public.record_view(uuid) from public, anon;
grant execute on function public.record_view(uuid) to authenticated;

-- Oldest first. Non-admins do not get hidden comments, and get none at all
-- while comments are turned off on the post.
create or replace function public.list_comments(p_video_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    uid uuid := auth.uid();
    admin boolean := public.vip_is_admin(uid);
begin
    if not public.vip_can_see_video(p_video_id, uid) then
        raise exception 'Video not available' using errcode = '42501';
    end if;
    if not admin and not (select comments_enabled from public.vip_videos where id = p_video_id) then
        return '[]'::jsonb;
    end if;

    return coalesce((
        select jsonb_agg(public.vip_comment_json(c.id, uid, admin) order by c.created_at, c.id)
        from (
            select id, created_at from public.vip_video_comments
            where video_id = p_video_id and (admin or not hidden)
            order by created_at, id
            limit 1000
        ) c
    ), '[]'::jsonb);
end;
$$;

revoke all on function public.list_comments(uuid) from public;
grant execute on function public.list_comments(uuid) to anon, authenticated;

create or replace function public.add_comment(p_video_id uuid, p_body text, p_parent_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    uid uuid := public.vip_require_interaction(p_video_id, true);
    admin boolean := public.vip_is_admin(uid);
    clean_body text := pg_catalog.btrim(coalesce(p_body, ''));
    root_id uuid;
    new_id uuid;
begin
    if char_length(clean_body) not between 1 and 500 then
        raise exception 'A comment must be 1 to 500 characters' using errcode = '22023';
    end if;
    if not admin and not (select comments_enabled from public.vip_videos where id = p_video_id) then
        raise exception 'Comments are turned off for this post' using errcode = '42501';
    end if;
    if not admin and (
        select count(*) from public.vip_video_comments
        where user_id = uid and created_at > pg_catalog.now() - interval '1 minute'
    ) >= 8 then
        raise exception 'Too many comments, try again in a minute' using errcode = '54000';
    end if;

    if p_parent_id is not null then
        -- Replies stay one level deep: a reply to a reply goes under its root.
        select coalesce(c.parent_id, c.id) into root_id
        from public.vip_video_comments c
        where c.id = p_parent_id and c.video_id = p_video_id;
        if root_id is null then
            raise exception 'Comment not found' using errcode = 'P0002';
        end if;
    end if;

    insert into public.vip_video_comments (video_id, user_id, parent_id, body)
    values (p_video_id, uid, root_id, clean_body)
    returning id into new_id;

    return public.vip_comment_json(new_id, uid, admin);
end;
$$;

revoke all on function public.add_comment(uuid, text, uuid) from public, anon;
grant execute on function public.add_comment(uuid, text, uuid) to authenticated;

create or replace function public.delete_comment(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    uid uuid := auth.uid();
begin
    if uid is null then
        raise exception 'Sign-in required' using errcode = '42501';
    end if;
    delete from public.vip_video_comments
    where id = p_id and (user_id = uid or public.vip_is_admin(uid));
    if not found then
        raise exception 'Comment not found' using errcode = 'P0002';
    end if;
end;
$$;

revoke all on function public.delete_comment(uuid) from public, anon;
grant execute on function public.delete_comment(uuid) to authenticated;

create or replace function public.my_saved_videos()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    uid uuid := auth.uid();
begin
    if uid is null then
        raise exception 'Sign-in required' using errcode = '42501';
    end if;
    return coalesce((
        select jsonb_agg(s.video_id order by s.created_at desc)
        from public.vip_video_saves s
        join public.vip_videos v on v.id = s.video_id
        where s.user_id = uid and (not v.archived or public.vip_is_admin(uid))
    ), '[]'::jsonb);
end;
$$;

revoke all on function public.my_saved_videos() from public, anon;
grant execute on function public.my_saved_videos() to authenticated;

create or replace function public.my_liked_videos()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    uid uuid := auth.uid();
begin
    if uid is null then
        raise exception 'Sign-in required' using errcode = '42501';
    end if;
    return coalesce((
        select jsonb_agg(l.video_id order by l.created_at desc)
        from public.vip_video_likes l
        join public.vip_videos v on v.id = l.video_id
        where l.user_id = uid and (not v.archived or public.vip_is_admin(uid))
    ), '[]'::jsonb);
end;
$$;

revoke all on function public.my_liked_videos() from public, anon;
grant execute on function public.my_liked_videos() to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Admin RPCs (profiles.role = 'admin').
-- ---------------------------------------------------------------------------
-- Null keeps the current value.
create or replace function public.admin_update_post(
    p_id uuid,
    p_title text,
    p_caption text,
    p_visibility text,
    p_pinned boolean,
    p_archived boolean,
    p_comments_enabled boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform public.vip_require_admin();
    if p_title is not null and char_length(pg_catalog.btrim(p_title)) not between 1 and 120 then
        raise exception 'The title must be 1 to 120 characters' using errcode = '22023';
    end if;
    if p_caption is not null and char_length(pg_catalog.btrim(p_caption)) > 2200 then
        raise exception 'The caption must be 2200 characters or less' using errcode = '22023';
    end if;
    if p_visibility is not null and p_visibility not in ('public', 'members', 'premium') then
        raise exception 'Invalid audience' using errcode = '22023';
    end if;

    update public.vip_videos
    set title = coalesce(pg_catalog.btrim(p_title), title),
        description = coalesce(pg_catalog.btrim(p_caption), description),
        visibility = coalesce(p_visibility, visibility),
        pinned = coalesce(p_pinned, pinned),
        archived = coalesce(p_archived, archived),
        comments_enabled = coalesce(p_comments_enabled, comments_enabled)
    where id = p_id;
    if not found then
        raise exception 'Post not found' using errcode = 'P0002';
    end if;
end;
$$;

revoke all on function public.admin_update_post(uuid, text, text, text, boolean, boolean, boolean) from public, anon;
grant execute on function public.admin_update_post(uuid, text, text, text, boolean, boolean, boolean) to authenticated;

create or replace function public.admin_post_likes(p_id uuid)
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
            'userId', l.user_id,
            'username', p.username,
            'avatarUrl', p.avatar_url,
            'createdAt', l.created_at
        ) order by l.created_at desc)
        from public.vip_video_likes l
        left join public.profiles p on p.id = l.user_id
        where l.video_id = p_id
    ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_post_likes(uuid) from public, anon;
grant execute on function public.admin_post_likes(uuid) to authenticated;

create or replace function public.admin_set_comment_hidden(p_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform public.vip_require_admin();
    update public.vip_video_comments set hidden = coalesce(p_hidden, false) where id = p_id;
    if not found then
        raise exception 'Comment not found' using errcode = 'P0002';
    end if;
end;
$$;

revoke all on function public.admin_set_comment_hidden(uuid, boolean) from public, anon;
grant execute on function public.admin_set_comment_hidden(uuid, boolean) to authenticated;

-- Registered users (admins excluded), newest first, max 200.
-- plan is the active plan ('none' when expired); expiresAt is the last known end.
create or replace function public.admin_members(p_search text default '')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    needle text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_search, '')));
begin
    perform public.vip_require_admin();
    return coalesce((
        select jsonb_agg(jsonb_build_object(
            'id', m.id,
            'email', m.email,
            'username', m.username,
            'avatarUrl', m.avatar_url,
            'createdAt', m.created_at,
            'plan', case when m.expires_at > pg_catalog.now() then m.plan else 'none' end,
            'expiresAt', m.expires_at,
            'isBlocked', m.is_blocked
        ) order by m.created_at desc)
        from (
            select u.id, u.email, p.username, p.avatar_url, u.created_at,
                s.plan, s.expires_at, coalesce(p.is_blocked, false) as is_blocked
            from auth.users u
            left join public.profiles p on p.id = u.id
            left join public.vip_subscriptions s on s.user_id = u.id
            where coalesce(p.role, 'customer') <> 'admin'
                and (
                    needle = ''
                    or pg_catalog.strpos(pg_catalog.lower(coalesce(u.email, '')), needle) > 0
                    or pg_catalog.strpos(coalesce(p.username, ''), needle) > 0
                    or pg_catalog.strpos(pg_catalog.lower(coalesce(p.full_name, '')), needle) > 0
                )
            order by u.created_at desc
            limit 200
        ) m
    ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_members(text) from public, anon;
grant execute on function public.admin_members(text) to authenticated;

create or replace function public.admin_set_blocked(p_user_id uuid, p_blocked boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform public.vip_require_admin();
    if public.vip_is_admin(p_user_id) then
        raise exception 'An admin cannot be blocked' using errcode = '42501';
    end if;
    update public.profiles set is_blocked = coalesce(p_blocked, false) where id = p_user_id;
    if not found then
        if not exists (select 1 from auth.users where id = p_user_id) then
            raise exception 'Member not found' using errcode = 'P0002';
        end if;
        insert into public.profiles (id, is_blocked) values (p_user_id, coalesce(p_blocked, false));
    end if;
end;
$$;

revoke all on function public.admin_set_blocked(uuid, boolean) from public, anon;
grant execute on function public.admin_set_blocked(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 9. Dashboard stats, now from vip_payments + vip_subscriptions. Same fields
-- as before (manual-code fields are 0) plus members (registered users).
-- ---------------------------------------------------------------------------
create or replace function public.vip_admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    price_xof constant integer := 30000;
    premium_xof constant integer := 50000;
    month_start timestamptz := pg_catalog.date_trunc('month', pg_catalog.now());
    result jsonb;
begin
    perform public.vip_require_admin();

    select jsonb_build_object(
        'priceXof', price_xof,
        'premiumPriceXof', premium_xof,
        'members', (select count(*) from public.profiles p where p.role <> 'admin'),
        'activePremium', (select count(*) from public.vip_subscriptions s
                          where s.plan = 'premium' and s.expires_at > pg_catalog.now()),
        'openRequests', (select count(*) from public.vip_custom_requests q where not q.handled),
        'activeSubscribers', (select count(*) from public.vip_subscriptions s where s.expires_at > pg_catalog.now()),
        'activePaid', (select count(*) from public.vip_subscriptions s where s.expires_at > pg_catalog.now()),
        'activeCodes', 0,
        'paidTotal', count(*),
        'paidThisMonth', count(*) filter (where pay.completed_at >= month_start),
        'paidLast7Days', count(*) filter (where pay.completed_at >= pg_catalog.now() - interval '7 days'),
        'revenueTotalXof', coalesce(sum(pay.amount_xof), 0),
        'revenueThisMonthXof', coalesce(sum(pay.amount_xof) filter (where pay.completed_at >= month_start), 0),
        'codesUnused', 0,
        'codesUsed', 0,
        'recentPayments', coalesce((
            select jsonb_agg(jsonb_build_object(
                'orderId', r.order_id,
                'paidAt', r.completed_at,
                'expiresAt', r.expires_at,
                'active', coalesce(r.expires_at > pg_catalog.now(), false),
                'plan', r.plan,
                'amountXof', r.amount_xof,
                'username', r.username,
                'email', r.email
            ) order by r.completed_at desc)
            from (
                select x.order_id, x.completed_at, x.plan, x.amount_xof, s.expires_at, p.username, u.email
                from public.vip_payments x
                left join public.vip_subscriptions s on s.user_id = x.user_id
                left join public.profiles p on p.id = x.user_id
                left join auth.users u on u.id = x.user_id
                where x.status = 'completed'
                order by x.completed_at desc
                limit 10
            ) r
        ), '[]'::jsonb)
    )
    into result
    from public.vip_payments pay
    where pay.status = 'completed';

    return result;
end;
$$;

revoke all on function public.vip_admin_stats() from public, anon;
grant execute on function public.vip_admin_stats() to authenticated;
