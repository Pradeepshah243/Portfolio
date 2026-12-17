-- Review and back up existing database and storage before applying.
-- Existing key-value table and album data are retained; no table or media is deleted.
begin;
alter table public.kv_store_b0d9ba53 enable row level security;
revoke all on table public.kv_store_b0d9ba53 from anon, authenticated;
grant select, insert, update, delete on table public.kv_store_b0d9ba53 to service_role;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-public-assets','portfolio-public-assets',true,10485760,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
-- This protects these two buckets even if a broad permissive storage policy exists.
drop policy if exists "Portfolio protected insert" on storage.objects;
create policy "Portfolio protected insert" on storage.objects as restrictive for insert to anon,authenticated
with check (bucket_id not in ('portfolio-public-assets','make-b0d9ba53-travel'));
drop policy if exists "Portfolio protected update" on storage.objects;
create policy "Portfolio protected update" on storage.objects as restrictive for update to anon,authenticated
using (bucket_id not in ('portfolio-public-assets','make-b0d9ba53-travel'))
with check (bucket_id not in ('portfolio-public-assets','make-b0d9ba53-travel'));
drop policy if exists "Portfolio protected delete" on storage.objects;
create policy "Portfolio protected delete" on storage.objects as restrictive for delete to anon,authenticated
using (bucket_id not in ('portfolio-public-assets','make-b0d9ba53-travel'));
drop policy if exists "Portfolio travel no direct read" on storage.objects;
create policy "Portfolio travel no direct read" on storage.objects as restrictive for select to anon,authenticated
using (bucket_id <> 'make-b0d9ba53-travel');
commit;
