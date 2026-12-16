-- Tighten function permissions flagged by the Supabase security advisor.

-- Trigger functions are never called directly.
alter function public.touch_updated_at() set search_path = '';
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- RLS helpers: signed-in users need them (policies run as the caller); signed-out visitors don't.
revoke execute on function public.can_view_activity(uuid) from public, anon;
revoke execute on function public.owns_activity(uuid) from public, anon;
revoke execute on function public.can_view_media(text) from public, anon;
grant execute on function public.can_view_activity(uuid) to authenticated;
grant execute on function public.owns_activity(uuid) to authenticated;
grant execute on function public.can_view_media(text) to authenticated;

-- username_available stays open to anon (signup form) and delete_my_account to authenticated, by design.
revoke execute on function public.username_available(text) from public;
