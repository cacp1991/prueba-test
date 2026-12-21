-- Harden trigger functions against mutable search_path and unintended RPC execution
alter function public.set_updated_at() set search_path = public;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
