-- Supabase-only setup. Run after 001_init.sql in the Supabase SQL Editor.

-- 1. Link profiles to Supabase auth users (deleting a user deletes their profile and posts).
alter table public.profiles
  drop constraint if exists profiles_id_fkey,
  add constraint profiles_id_fkey foreign key (id) references auth.users(id) on delete cascade;

-- 2. Create a profile automatically when someone signs up.
--    The frontend passes full_name and phone_whatsapp in signUp options.data.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  phone text := regexp_replace(coalesce(new.raw_user_meta_data ->> 'phone_whatsapp', ''), '\D', '', 'g');
begin
  -- Malaysian local format 012... becomes 6012...
  if phone like '0%' and phone not like '00%' then
    phone := '60' || substr(phone, 2);
  elsif phone like '00%' then
    phone := substr(phone, 3);
  end if;

  insert into public.profiles (id, email, full_name, phone_whatsapp)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    phone
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3. Public storage bucket for photos (only used when STORAGE_BACKEND=supabase).
--    Files get random UUID names; the backend uploads with the service role key.
insert into storage.buckets (id, name, public)
values ('ifoundu', 'ifoundu', true)
on conflict (id) do nothing;
