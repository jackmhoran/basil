-- New Supabase projects don't auto-grant API roles access to new tables.
-- Grant signed-in users exactly the operations the RLS policies allow; RLS still decides which rows.

grant select, update on public.profiles to authenticated;
grant select, insert, delete on public.follows to authenticated;
grant select on public.activity_types to authenticated;
grant select, insert on public.tags to authenticated;
grant select, insert, update, delete on public.activities to authenticated;
grant select, insert, delete on public.activity_tags to authenticated;
grant select, insert, update, delete on public.activity_media to authenticated;
grant select, insert, delete on public.snaps to authenticated;
grant select, insert, update, delete on public.comments to authenticated;

grant usage on sequence public.tags_id_seq, public.comments_id_seq to authenticated;
