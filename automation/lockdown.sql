-- lockdown.sql — run ONCE in Supabase → SQL Editor for Tammy's project (and any client built from this template).
-- Requires the updated admin.html + api/admin-db.js to be deployed first, or the admin panel stops saving.
--
-- What it does:
--   • testimonials / products / content_blocks: public key can READ only (admin edits now go through the server)
--   • settings (holds the admin password): no public access at all
--   • orders / subscribers / messages: unchanged (public can still submit, not read)
--   • product-images storage: public can view images but no longer upload/overwrite/delete

do $$
declare r record;
begin
  -- Drop every non-read policy on the content tables, and every policy on settings
  for r in
    select policyname, tablename from pg_policies
    where schemaname = 'public'
      and ((tablename in ('testimonials','products','content_blocks') and cmd <> 'SELECT')
           or tablename = 'settings')
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;

  -- Drop any storage policy that lets the public write to the product-images bucket
  for r in
    select policyname from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and cmd <> 'SELECT'
      and (coalesce(qual,'') ilike '%product-images%' or coalesce(with_check,'') ilike '%product-images%')
  loop
    execute format('drop policy %I on storage.objects', r.policyname);
  end loop;
end $$;

alter table public.testimonials   enable row level security;
alter table public.products       enable row level security;
alter table public.content_blocks enable row level security;
alter table public.settings       enable row level security;

-- Check the result: settings should have no rows here, the content tables only SELECT.
select tablename, policyname, cmd from pg_policies
where schemaname in ('public','storage') order by schemaname, tablename;
