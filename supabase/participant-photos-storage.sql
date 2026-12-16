-- Private bucket for participant passport photos.
-- Objects are written and read only by the server using SUPABASE_SECRET_KEY,
-- so no storage.objects policies are required.
insert into storage.buckets (id, name, public)
values ('participant-photos', 'participant-photos', false)
on conflict (id) do nothing;
