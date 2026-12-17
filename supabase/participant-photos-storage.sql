-- Private bucket for participant passport photos.
-- Kept in sync with scripts/participant-photos-storage-setup.mjs, which runs
-- automatically during deploy/build. Objects are written and read only by the
-- server using SUPABASE_SECRET_KEY, so no storage.objects policies are required.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'participant-photos',
    'participant-photos',
    false,
    2097152,
    array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;
