-- Private page-image bucket for the Mushaf reader.
-- Apply manually in the Supabase SQL editor. Do not add storage.objects
-- policies: only the server (SUPABASE_SECRET_KEY) reads and writes objects.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'mushaf',
    'mushaf',
    false,
    8388608,
    array['image/png', 'image/webp']
)
on conflict (id) do nothing;

-- Verify:
-- select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'mushaf';
