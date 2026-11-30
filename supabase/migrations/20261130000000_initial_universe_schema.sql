create extension if not exists pgcrypto;

create type app_role as enum ('administrator','organizer','student');
create type event_status as enum ('draft','pending_approval','approved','rejected','upcoming','ongoing','completed','cancelled');
create type registration_status as enum ('pending','confirmed','waitlisted','cancelled','rejected');

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  role app_role not null default 'student',
  organizer_requested boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table departments (id uuid primary key default gen_random_uuid(), name text unique not null, created_at timestamptz not null default now());
create table societies (id uuid primary key default gen_random_uuid(), name text unique not null, department_id uuid references departments(id), created_at timestamptz not null default now());
create table categories (id uuid primary key default gen_random_uuid(), name text unique not null, created_at timestamptz not null default now());
create table venues (
  id uuid primary key default gen_random_uuid(), name text not null, location text not null, seating_capacity integer not null check(seating_capacity > 0),
  facilities text[] not null default '{}', availability boolean not null default true, image_url text, created_at timestamptz not null default now()
);
create table events (
  id uuid primary key default gen_random_uuid(), title text not null, description text not null default '',
  banner_url text, category_id uuid references categories(id), organizer_id uuid not null references profiles(id),
  department_id uuid references departments(id), society_id uuid references societies(id), venue_id uuid references venues(id),
  start_at timestamptz not null, end_at timestamptz not null, registration_deadline timestamptz not null,
  capacity integer not null check(capacity > 0), registration_type text not null default 'automatic',
  status event_status not null default 'draft', featured boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint event_dates check(end_at > start_at),
  constraint deadline_before_start check(registration_deadline <= start_at)
);
create table venue_bookings (id uuid primary key default gen_random_uuid(), event_id uuid not null references events(id) on delete cascade, venue_id uuid not null references venues(id), start_at timestamptz not null, end_at timestamptz not null, unique(event_id));
create table registrations (
  id uuid primary key default gen_random_uuid(), event_id uuid not null references events(id) on delete cascade,
  student_id uuid not null references profiles(id) on delete cascade, status registration_status not null default 'confirmed',
  waitlist_position integer, registered_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(event_id, student_id)
);
create table waiting_lists (id uuid primary key default gen_random_uuid(), registration_id uuid not null unique references registrations(id) on delete cascade, position integer not null, created_at timestamptz not null default now(), unique(position));
create table tickets (id uuid primary key default gen_random_uuid(), registration_id uuid not null unique references registrations(id) on delete cascade, qr_code text not null, valid boolean not null default true, issued_at timestamptz not null default now());
create table attendance (id uuid primary key default gen_random_uuid(), ticket_id uuid not null references tickets(id), student_id uuid not null references profiles(id), event_id uuid not null references events(id), checked_in_at timestamptz not null default now(), unique(ticket_id), unique(student_id,event_id));
create table certificates (id uuid primary key default gen_random_uuid(), attendance_id uuid not null unique references attendance(id), certificate_number text unique not null, pdf_url text, issued_at timestamptz not null default now());
create table notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade, title text not null, body text not null, read boolean not null default false, dedupe_key text unique, created_at timestamptz not null default now());
create table feedback (id uuid primary key default gen_random_uuid(), event_id uuid not null references events(id), student_id uuid not null references profiles(id), rating integer not null check(rating between 1 and 5), comment text, created_at timestamptz not null default now(), unique(event_id,student_id));
create table audit_logs (id uuid primary key default gen_random_uuid(), actor_id uuid references profiles(id), action text not null, entity_type text not null, entity_id uuid, metadata jsonb not null default '{}', created_at timestamptz not null default now());

create index events_status_idx on events(status);
create index events_category_idx on events(category_id);
create index registrations_event_idx on registrations(event_id);
create index registrations_student_idx on registrations(student_id);
create index notifications_user_idx on notifications(user_id);

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into public.profiles(id,name,role) values (new.id,coalesce(new.raw_user_meta_data->>'name','Student'),'student'); return new; end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function prevent_venue_conflict() returns trigger language plpgsql as $$
begin
  if exists (
    select 1 from venue_bookings vb join events e on e.id=vb.event_id
    where vb.venue_id=NEW.venue_id and vb.id is distinct from NEW.id
      and e.status in ('approved','upcoming','ongoing','pending_approval')
      and NEW.start_at < vb.end_at and NEW.end_at > vb.start_at
  ) then
    raise exception 'Venue is already booked for this time';
  end if;
  return NEW;
end; $$;
create trigger venue_booking_conflict before insert or update on venue_bookings for each row execute function prevent_venue_conflict();

create or replace function public.is_active_admin() returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.profiles where id=auth.uid() and role='administrator' and active);
$$;

create or replace function public.is_active_organizer() returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.profiles where id=auth.uid() and role='organizer' and active);
$$;

create or replace function public.prevent_self_privilege_change() returns trigger
language plpgsql set search_path=public as $$
begin
  if auth.uid()=old.id and not public.is_active_admin()
     and (new.role is distinct from old.role or new.active is distinct from old.active) then
    raise exception 'Only administrators can change account role or activation';
  end if;
  return new;
end; $$;
create trigger protect_profile_privileges before update on profiles
for each row execute function public.prevent_self_privilege_change();

alter table profiles enable row level security;
alter table departments enable row level security;
alter table societies enable row level security;
alter table categories enable row level security;
alter table venues enable row level security;
alter table events enable row level security;
alter table venue_bookings enable row level security;
alter table registrations enable row level security;
alter table waiting_lists enable row level security;
alter table tickets enable row level security;
alter table attendance enable row level security;
alter table certificates enable row level security;
alter table notifications enable row level security;
alter table feedback enable row level security;
alter table audit_logs enable row level security;

create policy profiles_read_own_or_admin on profiles for select
using (id=auth.uid() or public.is_active_admin());
create policy profiles_update_own_or_admin on profiles for update
using (id=auth.uid() or public.is_active_admin())
with check (id=auth.uid() or public.is_active_admin());
create policy profiles_admin_delete on profiles for delete using (public.is_active_admin());

create policy departments_public_read on departments for select using (true);
create policy departments_admin_write on departments for all
using (public.is_active_admin()) with check (public.is_active_admin());
create policy societies_public_read on societies for select using (true);
create policy societies_admin_write on societies for all
using (public.is_active_admin()) with check (public.is_active_admin());
create policy categories_public_read on categories for select using (true);
create policy categories_admin_write on categories for all
using (public.is_active_admin()) with check (public.is_active_admin());
create policy venues_public_read on venues for select using (availability or public.is_active_admin());
create policy venues_admin_write on venues for all
using (public.is_active_admin()) with check (public.is_active_admin());

create policy events_public_read on events for select
using (status in ('approved','upcoming','ongoing','completed'));
create policy events_organizer_read on events for select
using (organizer_id=auth.uid() and public.is_active_organizer());
create policy events_admin_read on events for select using (public.is_active_admin());
create policy events_organizer_create_draft on events for insert
with check (organizer_id=auth.uid() and public.is_active_organizer() and status='draft' and not featured);
create policy events_organizer_edit_unapproved on events for update
using (organizer_id=auth.uid() and public.is_active_organizer() and status in ('draft','rejected'))
with check (organizer_id=auth.uid() and public.is_active_organizer() and status in ('draft','pending_approval','rejected') and not featured);
create policy events_organizer_delete_unapproved on events for delete
using (organizer_id=auth.uid() and public.is_active_organizer() and status in ('draft','rejected'));
create policy events_admin_manage on events for all
using (public.is_active_admin()) with check (public.is_active_admin());

create policy venue_bookings_read_related on venue_bookings for select
using (public.is_active_admin() or exists (
  select 1 from events e where e.id=event_id and e.organizer_id=auth.uid()
));
create policy venue_bookings_admin_manage on venue_bookings for all
using (public.is_active_admin()) with check (public.is_active_admin());

create policy registrations_read_related on registrations for select
using (student_id=auth.uid() or public.is_active_admin() or exists (
  select 1 from events e where e.id=event_id and e.organizer_id=auth.uid() and public.is_active_organizer()
));
create policy waiting_lists_read_related on waiting_lists for select
using (public.is_active_admin() or exists (
  select 1 from registrations r left join events e on e.id=r.event_id
  where r.id=registration_id and (r.student_id=auth.uid() or (e.organizer_id=auth.uid() and public.is_active_organizer()))
));
create policy tickets_read_related on tickets for select
using (public.is_active_admin() or exists (
  select 1 from registrations r left join events e on e.id=r.event_id
  where r.id=registration_id and (r.student_id=auth.uid() or (e.organizer_id=auth.uid() and public.is_active_organizer()))
));
create policy attendance_read_related on attendance for select
using (student_id=auth.uid() or public.is_active_admin() or exists (
  select 1 from events e where e.id=event_id and e.organizer_id=auth.uid() and public.is_active_organizer()
));
create policy certificates_read_related on certificates for select
using (public.is_active_admin() or exists (
  select 1 from attendance a where a.id=attendance_id and a.student_id=auth.uid()
));
create policy notifications_read_own on notifications for select using (user_id=auth.uid());
create policy notifications_update_own on notifications for update
using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy feedback_read_related on feedback for select
using (student_id=auth.uid() or public.is_active_admin() or exists (
  select 1 from events e where e.id=event_id and e.organizer_id=auth.uid() and public.is_active_organizer()
));
create policy feedback_create_after_attendance on feedback for insert
with check (student_id=auth.uid() and exists (
  select 1 from attendance a join events e on e.id=a.event_id
  where a.student_id=auth.uid() and a.event_id=feedback.event_id and e.status='completed'
));
create policy feedback_update_own on feedback for update
using (student_id=auth.uid()) with check (student_id=auth.uid());
create policy audit_logs_admin_read on audit_logs for select using (public.is_active_admin());

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('event-banners','event-banners',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true,file_size_limit=5242880,
  allowed_mime_types=array['image/jpeg','image/png','image/webp'];
create policy event_banners_public_read on storage.objects for select
using (bucket_id='event-banners');
create policy event_banners_authorized_upload on storage.objects for insert
with check (
  bucket_id='event-banners'
  and (storage.foldername(name))[1]=auth.uid()::text
  and (public.is_active_admin() or public.is_active_organizer())
);
create policy event_banners_owner_update on storage.objects for update
using (
  bucket_id='event-banners' and (storage.foldername(name))[1]=auth.uid()::text
  and (public.is_active_admin() or public.is_active_organizer())
)
with check (
  bucket_id='event-banners' and (storage.foldername(name))[1]=auth.uid()::text
  and (public.is_active_admin() or public.is_active_organizer())
);
create policy event_banners_owner_delete on storage.objects for delete
using (
  bucket_id='event-banners' and (storage.foldername(name))[1]=auth.uid()::text
  and (public.is_active_admin() or public.is_active_organizer())
);
