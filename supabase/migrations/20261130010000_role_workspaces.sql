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

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  created_at timestamptz not null default now()
);
create table if not exists public.societies (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  department_id uuid references public.departments(id),
  created_at timestamptz not null default now()
);
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  created_at timestamptz not null default now()
);
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

drop trigger if exists protect_profile_privileges on public.profiles;
create trigger protect_profile_privileges before update on public.profiles
for each row execute function public.prevent_self_privilege_change();

alter table public.profiles enable row level security;
alter table public.departments enable row level security;
alter table public.societies enable row level security;
alter table public.categories enable row level security;
alter table public.venues enable row level security;
alter table public.events enable row level security;
alter table public.venue_bookings enable row level security;
alter table public.registrations enable row level security;
alter table public.waiting_lists enable row level security;
alter table public.tickets enable row level security;
alter table public.attendance enable row level security;
alter table public.certificates enable row level security;
alter table public.notifications enable row level security;
alter table public.feedback enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists public_profiles_read on public.profiles;
drop policy if exists self_profile_update on public.profiles;
drop policy if exists profiles_read_own_or_admin on public.profiles;
drop policy if exists profiles_update_own_or_admin on public.profiles;
drop policy if exists profiles_admin_delete on public.profiles;
create policy profiles_read_own_or_admin on public.profiles for select
using (id=auth.uid() or public.is_active_admin());
create policy profiles_update_own_or_admin on public.profiles for update
using (id=auth.uid() or public.is_active_admin())
with check (id=auth.uid() or public.is_active_admin());
create policy profiles_admin_delete on public.profiles for delete using (public.is_active_admin());

drop policy if exists departments_public_read on public.departments;
drop policy if exists departments_admin_write on public.departments;
create policy departments_public_read on public.departments for select using (true);
create policy departments_admin_write on public.departments for all
using (public.is_active_admin()) with check (public.is_active_admin());

drop policy if exists societies_public_read on public.societies;
drop policy if exists societies_admin_write on public.societies;
create policy societies_public_read on public.societies for select using (true);
create policy societies_admin_write on public.societies for all
using (public.is_active_admin()) with check (public.is_active_admin());

drop policy if exists categories_public_read on public.categories;
drop policy if exists categories_admin_write on public.categories;
create policy categories_public_read on public.categories for select using (true);
create policy categories_admin_write on public.categories for all
using (public.is_active_admin()) with check (public.is_active_admin());

drop policy if exists venues_public_read on public.venues;
drop policy if exists venues_admin_write on public.venues;
create policy venues_public_read on public.venues for select using (true);
create policy venues_admin_write on public.venues for all
using (public.is_active_admin()) with check (public.is_active_admin());

drop policy if exists public_events_read on public.events;
drop policy if exists organizer_manage_events on public.events;
drop policy if exists events_public_read on public.events;
drop policy if exists events_organizer_read on public.events;
drop policy if exists events_admin_read on public.events;
drop policy if exists events_organizer_create_draft on public.events;
drop policy if exists events_organizer_edit_unapproved on public.events;
drop policy if exists events_organizer_delete_unapproved on public.events;
drop policy if exists events_admin_manage on public.events;
create policy events_public_read on public.events for select
using (status in ('approved','upcoming','ongoing','completed'));
create policy events_organizer_read on public.events for select
using (organizer_id=auth.uid() and public.is_active_organizer());
create policy events_admin_read on public.events for select using (public.is_active_admin());
create policy events_organizer_create_draft on public.events for insert
with check (organizer_id=auth.uid() and public.is_active_organizer() and status='draft' and not featured);
create policy events_organizer_edit_unapproved on public.events for update
using (organizer_id=auth.uid() and public.is_active_organizer() and status in ('draft','rejected'))
with check (organizer_id=auth.uid() and public.is_active_organizer() and status in ('draft','pending_approval','rejected') and not featured);
create policy events_organizer_delete_unapproved on public.events for delete
using (organizer_id=auth.uid() and public.is_active_organizer() and status in ('draft','rejected'));
create policy events_admin_manage on public.events for all
using (public.is_active_admin()) with check (public.is_active_admin());

drop policy if exists venue_bookings_read_related on public.venue_bookings;
drop policy if exists venue_bookings_admin_manage on public.venue_bookings;
create policy venue_bookings_read_related on public.venue_bookings for select
using (public.is_active_admin() or exists (
  select 1 from public.events e where e.id=event_id and e.organizer_id=auth.uid()
));
create policy venue_bookings_admin_manage on public.venue_bookings for all
using (public.is_active_admin()) with check (public.is_active_admin());

drop policy if exists student_own_registrations on public.registrations;
drop policy if exists registrations_read_related on public.registrations;
create policy registrations_read_related on public.registrations for select
using (student_id=auth.uid() or public.is_active_admin() or exists (
  select 1 from public.events e where e.id=event_id and e.organizer_id=auth.uid() and public.is_active_organizer()
));

drop policy if exists waiting_lists_read_related on public.waiting_lists;
create policy waiting_lists_read_related on public.waiting_lists for select
using (public.is_active_admin() or exists (
  select 1 from public.registrations r left join public.events e on e.id=r.event_id
  where r.id=registration_id and (r.student_id=auth.uid() or (e.organizer_id=auth.uid() and public.is_active_organizer()))
));

drop policy if exists own_tickets on public.tickets;
drop policy if exists tickets_read_related on public.tickets;
create policy tickets_read_related on public.tickets for select
using (public.is_active_admin() or exists (
  select 1 from public.registrations r left join public.events e on e.id=r.event_id
  where r.id=registration_id and (r.student_id=auth.uid() or (e.organizer_id=auth.uid() and public.is_active_organizer()))
));

drop policy if exists own_attendance on public.attendance;
drop policy if exists attendance_read_related on public.attendance;
create policy attendance_read_related on public.attendance for select
using (public.is_active_admin() or exists (
  select 1 from public.registrations r
  join public.events e on e.id=r.event_id
  where r.id=registration_id
    and (r.student_id=auth.uid() or (e.organizer_id=auth.uid() and public.is_active_organizer()))
));

drop policy if exists public_certificate_verify on public.certificates;
drop policy if exists certificates_read_related on public.certificates;
create policy certificates_read_related on public.certificates for select
using (public.is_active_admin() or exists (
  select 1 from public.registrations r
  join public.events e on e.id=r.event_id
  where r.id=registration_id
    and (r.student_id=auth.uid() or (e.organizer_id=auth.uid() and public.is_active_organizer()))
));

drop policy if exists own_notifications on public.notifications;
drop policy if exists notifications_read_own on public.notifications;
drop policy if exists notifications_update_own on public.notifications;
create policy notifications_read_own on public.notifications for select using (user_id=auth.uid());
create policy notifications_update_own on public.notifications for update
using (user_id=auth.uid()) with check (user_id=auth.uid());

drop policy if exists own_feedback on public.feedback;
drop policy if exists feedback_read_related on public.feedback;
drop policy if exists feedback_create_after_attendance on public.feedback;
drop policy if exists feedback_update_own on public.feedback;
create policy feedback_read_related on public.feedback for select
using (public.is_active_admin() or exists (
  select 1 from public.registrations r
  join public.events e on e.id=r.event_id
  where r.id=registration_id
    and (r.student_id=auth.uid() or (e.organizer_id=auth.uid() and public.is_active_organizer()))
));
create policy feedback_create_after_attendance on public.feedback for insert
with check (exists (
  select 1 from public.registrations r
  join public.attendance a on a.registration_id=r.id
  join public.events e on e.id=r.event_id
  where r.id=feedback.registration_id and r.student_id=auth.uid() and e.status='completed'
));
create policy feedback_update_own on public.feedback for update
using (exists (
  select 1 from public.registrations r
  where r.id=registration_id and r.student_id=auth.uid()
))
with check (exists (
  select 1 from public.registrations r
  where r.id=registration_id and r.student_id=auth.uid()
));

drop policy if exists audit_logs_admin_read on public.audit_logs;
create policy audit_logs_admin_read on public.audit_logs for select using (public.is_active_admin());

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('event-banners','event-banners',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true,file_size_limit=5242880,
  allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists event_banners_public_read on storage.objects;
drop policy if exists event_banners_authorized_upload on storage.objects;
drop policy if exists event_banners_owner_update on storage.objects;
drop policy if exists event_banners_owner_delete on storage.objects;
create policy event_banners_public_read on storage.objects for select
using (bucket_id='event-banners');
create policy event_banners_authorized_upload on storage.objects for insert
with check (
  bucket_id='event-banners' and (storage.foldername(name))[1]=auth.uid()::text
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
