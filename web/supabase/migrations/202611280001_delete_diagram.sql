-- Deleting a diagram also removes what was published or shared from it.
-- publications and share_links point at a document by (owner_id, document_id)
-- with no foreign key, so a plain delete left the gallery snapshot and every
-- share link live. The trigger covers the API route, MCP and direct PostgREST.
create function public.clean_deleted_diagram() returns trigger
 language plpgsql security definer set search_path=public as $$
begin
 delete from public.catalog_counts where item_id in (
  select 'publication:'||id::text from public.publications
   where owner_id=old.owner_id and document_id=old.id);
 -- Reports cascade from publications.
 delete from public.publications where owner_id=old.owner_id and document_id=old.id;
 delete from public.share_links where owner_id=old.owner_id and document_id=old.id;
 return old;
end $$;
revoke all on function public.clean_deleted_diagram() from public,anon,authenticated;
create trigger documents_cleanup after delete on public.documents
 for each row execute function public.clean_deleted_diagram();
