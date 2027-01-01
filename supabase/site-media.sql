-- Public bucket for the site's own images (backgrounds, default avatar).
-- Files: backgrounds/gate.jpg, backgrounds/payment.jpg, backgrounds/video.jpg.
-- Safe to rerun. Only the admin uploads here (dashboard or CLI).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-media', 'site-media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = true,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
