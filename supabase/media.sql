-- Photo posts and 24 h stories (admin only).
--
-- Run in the Supabase SQL Editor AFTER social.sql and chat.sql. Safe to run
-- again. It redefines vip_feed_for() and admin_posts() (adds mediaType) and the
-- allowed types of the vip-videos bucket: if you rerun social.sql or
-- video-library.sql, rerun this file afterwards.

-- ---------------------------------------------------------------------------
-- 1. Photo posts. For a photo, object_path is the image; cover_path is the
--    blurred teaser shown to visitors without access (may be null).
-- ---------------------------------------------------------------------------
alter table public.vip_videos add column if not exists media_type text not null default 'video';
alter table public.vip_videos drop constraint if exists vip_videos_media_type_check;
alter table public.vip_videos add constraint vip_videos_media_type_check
    check (media_type in ('video', 'photo'));

update storage.buckets
set allowed_mime_types = array['video/mp4', 'video/webm', 'video/quicktime', 'image/jpeg', 'image/webp', 'image/png']
where id = 'vip-videos';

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
                'mediaType', v.media_type,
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
-- 2. Stories: visible 24 hours. Only the admin creates them. Files live in the
--    vip-videos bucket under stories/ (the existing admin storage policy
--    applies; everyone else gets signed URLs from the video-library function).
-- ---------------------------------------------------------------------------
create table if not exists public.vip_stories (
    id uuid primary key default gen_random_uuid(),
    media_type text not null check (media_type in ('video', 'photo')),
    object_path text not null unique,
    visibility text not null default 'public' check (visibility in ('public', 'members', 'premium')),
    created_at timestamptz not null default now()
);

create index if not exists vip_stories_created_idx on public.vip_stories (created_at);

alter table public.vip_stories enable row level security;
revoke all on table public.vip_stories from public, anon, authenticated;
grant select, insert, update, delete on table public.vip_stories to service_role;

create table if not exists public.vip_story_views (
    story_id uuid not null references public.vip_stories(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (story_id, user_id)
);

alter table public.vip_story_views enable row level security;
revoke all on table public.vip_story_views from public, anon, authenticated;
grant select, insert, update, delete on table public.vip_story_views to service_role;

-- Files of deleted stories. SQL must not delete from storage.objects (Supabase
-- blocks it, and it would leave the file itself in storage), so the paths are
-- queued here and the video-library function removes them with the Storage API.
create table if not exists public.vip_story_trash (
    object_path text primary key,
    queued_at timestamptz not null default now()
);

alter table public.vip_story_trash enable row level security;
revoke all on table public.vip_story_trash from public, anon, authenticated;
grant select, insert, delete on table public.vip_story_trash to service_role;

create or replace function public.vip_queue_story_file()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.vip_story_trash (object_path) values (old.object_path)
    on conflict (object_path) do nothing;
    return old;
end;
$$;

revoke all on function public.vip_queue_story_file() from public, anon, authenticated;

drop trigger if exists vip_stories_queue_file on public.vip_stories;
create trigger vip_stories_queue_file
    after delete on public.vip_stories
    for each row execute procedure public.vip_queue_story_file();

-- Same access rule as posts, and only for 24 hours.
create or replace function public.vip_can_see_story(p_story_id uuid, p_user_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    story public.vip_stories%rowtype;
    viewer_plan text;
begin
    select * into story from public.vip_stories
    where id = p_story_id and created_at > pg_catalog.now() - interval '24 hours';
    if not found then return false; end if;
    if public.vip_is_admin(p_user_id) then return true; end if;
    if story.visibility = 'public' then return true; end if;
    if p_user_id is null then return false; end if;
    viewer_plan := public.vip_active_plan(p_user_id);
    if story.visibility = 'members' then return viewer_plan in ('standard', 'premium'); end if;
    return viewer_plan = 'premium';
end;
$$;

revoke all on function public.vip_can_see_story(uuid, uuid) from public, anon, authenticated;

-- Service role only (video-library): stories of the last 24 h, oldest first.
create or replace function public.vip_stories_for(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id,
        'mediaType', s.media_type,
        'objectPath', s.object_path,
        'visibility', s.visibility,
        'createdAt', s.created_at,
        'canSee', public.vip_can_see_story(s.id, p_user_id),
        'seen', p_user_id is not null and exists (
            select 1 from public.vip_story_views w where w.story_id = s.id and w.user_id = p_user_id)
    ) order by s.created_at, s.id), '[]'::jsonb)
    from public.vip_stories s
    where s.created_at > pg_catalog.now() - interval '24 hours';
$$;

revoke all on function public.vip_stories_for(uuid) from public, anon, authenticated;
grant execute on function public.vip_stories_for(uuid) to service_role;

create or replace function public.record_story_view(p_story_id uuid)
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
    if not public.vip_can_see_story(p_story_id, uid) then
        raise exception 'Story not available' using errcode = '42501';
    end if;
    insert into public.vip_story_views (story_id, user_id) values (p_story_id, uid)
    on conflict do nothing;
end;
$$;

revoke all on function public.record_story_view(uuid) from public, anon;
grant execute on function public.record_story_view(uuid) to authenticated;

create or replace function public.admin_create_story(p_object_path text, p_media_type text, p_visibility text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    story public.vip_stories%rowtype;
begin
    perform public.vip_require_admin();
    if p_object_path is null or p_object_path !~ '^stories/[A-Za-z0-9._/-]{1,200}$' or p_object_path like '%..%' then
        raise exception 'Invalid story file path' using errcode = '22023';
    end if;
    if p_media_type is null or p_media_type not in ('video', 'photo') then
        raise exception 'Invalid story type' using errcode = '22023';
    end if;
    if p_visibility is null or p_visibility not in ('public', 'members', 'premium') then
        raise exception 'Invalid audience' using errcode = '22023';
    end if;
    insert into public.vip_stories (object_path, media_type, visibility)
    values (p_object_path, p_media_type, p_visibility)
    returning * into story;
    return jsonb_build_object(
        'id', story.id,
        'mediaType', story.media_type,
        'objectPath', story.object_path,
        'visibility', story.visibility,
        'createdAt', story.created_at,
        'viewCount', 0
    );
end;
$$;

revoke all on function public.admin_create_story(text, text, text) from public, anon;
grant execute on function public.admin_create_story(text, text, text) to authenticated;

create or replace function public.admin_delete_story(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform public.vip_require_admin();
    delete from public.vip_stories where id = p_id;
end;
$$;

revoke all on function public.admin_delete_story(uuid) from public, anon;
grant execute on function public.admin_delete_story(uuid) to authenticated;

create or replace function public.admin_stories()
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
            'id', s.id,
            'mediaType', s.media_type,
            'objectPath', s.object_path,
            'visibility', s.visibility,
            'createdAt', s.created_at,
            'viewCount', (select count(*) from public.vip_story_views w
                          where w.story_id = s.id and not public.vip_is_admin(w.user_id))
        ) order by s.created_at, s.id)
        from public.vip_stories s
        where s.created_at > pg_catalog.now() - interval '24 hours'
    ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_stories() from public, anon;
grant execute on function public.admin_stories() to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Purge. Rows go hourly with pg_cron (reads already ignore stories older
--    than 24 h); their files are removed by the video-library function.
-- ---------------------------------------------------------------------------
create or replace function public.purge_old_stories()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    removed integer;
begin
    delete from public.vip_stories where created_at <= pg_catalog.now() - interval '24 hours';
    get diagnostics removed = row_count;
    return removed;
end;
$$;

revoke all on function public.purge_old_stories() from public, anon, authenticated;
grant execute on function public.purge_old_stories() to service_role;

create extension if not exists pg_cron;

do $$
begin
    if exists (select 1 from cron.job where jobname = 'purge-vip-stories') then
        perform cron.unschedule('purge-vip-stories');
    end if;
    perform cron.schedule('purge-vip-stories', '10 * * * *', 'select public.purge_old_stories()');
end;
$$;
