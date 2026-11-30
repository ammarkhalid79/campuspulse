alter table public.waiting_lists
  drop constraint if exists waiting_lists_position_key;

create or replace function public.register_for_event(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_event public.events%rowtype;
  v_registration public.registrations%rowtype;
  v_confirmed_count integer;
  v_status public.registration_status;
  v_waitlist_position integer;
  v_ticket_id uuid;
  v_ticket_code text;
begin
  if v_user_id is null then
    raise exception 'Sign in to register for events.';
  end if;

  select * into v_profile
  from public.profiles
  where id = v_user_id and active and role = 'student';
  if not found then
    raise exception 'An active student account is required to register.';
  end if;

  select * into v_event
  from public.events
  where id = p_event_id
  for update;
  if not found or v_event.status not in ('approved', 'upcoming') then
    raise exception 'This event is not open for registration.';
  end if;
  if now() >= v_event.registration_deadline or now() >= v_event.start_at then
    raise exception 'Registration for this event has closed.';
  end if;

  select * into v_registration
  from public.registrations
  where event_id = p_event_id and student_id = v_user_id
  for update;
  if found and v_registration.status not in ('cancelled', 'rejected') then
    raise exception 'You already have an active registration for this event.';
  end if;

  select count(*) into v_confirmed_count
  from public.registrations
  where event_id = p_event_id and status in ('confirmed', 'pending');

  if v_confirmed_count >= v_event.capacity then
    v_status := 'waitlisted';
    select coalesce(max(waitlist_position), 0) + 1 into v_waitlist_position
    from public.registrations
    where event_id = p_event_id and status = 'waitlisted';
  elsif v_event.registration_type in ('manual', 'approval_required') then
    v_status := 'pending';
    v_waitlist_position := null;
  else
    v_status := 'confirmed';
    v_waitlist_position := null;
  end if;

  if v_registration.id is not null then
    update public.registrations
    set status = v_status,
        waitlist_position = v_waitlist_position,
        registered_at = now(),
        updated_at = now()
    where id = v_registration.id
    returning * into v_registration;
  else
    insert into public.registrations(event_id, student_id, status, waitlist_position)
    values (p_event_id, v_user_id, v_status, v_waitlist_position)
    returning * into v_registration;
  end if;

  delete from public.waiting_lists where registration_id = v_registration.id;
  update public.tickets set valid = false where registration_id = v_registration.id;

  if v_status = 'waitlisted' then
    insert into public.waiting_lists(registration_id, position)
    select v_registration.id, coalesce(max(position), 0) + 1
    from public.waiting_lists
    on conflict (registration_id) do nothing;
  elsif v_status = 'confirmed' then
    v_ticket_code := gen_random_uuid()::text;
    insert into public.tickets(registration_id, qr_code, valid)
    values (v_registration.id, v_ticket_code, true)
    on conflict (registration_id) do update
      set qr_code = excluded.qr_code, valid = true, issued_at = now()
    returning id into v_ticket_id;
  end if;

  insert into public.notifications(user_id, title, body, dedupe_key)
  values (
    v_user_id,
    case v_status
      when 'confirmed' then 'Registration confirmed'
      when 'pending' then 'Registration submitted'
      else 'Added to waiting list'
    end,
    'Your registration for ' || v_event.title || ' is ' || replace(v_status::text, '_', ' ') || '.',
    'registration:' || v_registration.id::text || ':' || now()::date::text
  )
  on conflict (dedupe_key) do nothing;

  return jsonb_build_object(
    'registration_id', v_registration.id,
    'status', v_status,
    'waitlist_position', v_waitlist_position,
    'ticket_id', v_ticket_id
  );
end;
$$;

create or replace function public.cancel_event_registration(p_registration_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_registration public.registrations%rowtype;
  v_event public.events%rowtype;
  v_promoted public.registrations%rowtype;
  v_next_status public.registration_status;
  v_ticket_code text;
  v_ticket_id uuid;
begin
  if v_user_id is null then
    raise exception 'Sign in to cancel your registration.';
  end if;

  select * into v_registration
  from public.registrations
  where id = p_registration_id and student_id = v_user_id;
  if not found then
    raise exception 'Registration not found.';
  end if;
  if v_registration.status = 'cancelled' then
    raise exception 'This registration is already cancelled.';
  end if;

  select * into v_event
  from public.events
  where id = v_registration.event_id
  for update;
  if not found or now() >= v_event.start_at then
    raise exception 'Registration can no longer be cancelled after the event starts.';
  end if;

  select * into v_registration
  from public.registrations
  where id = p_registration_id and student_id = v_user_id
  for update;
  if v_registration.status = 'cancelled' then
    raise exception 'This registration is already cancelled.';
  end if;

  update public.registrations
  set status = 'cancelled', waitlist_position = null, updated_at = now()
  where id = v_registration.id;
  update public.tickets set valid = false where registration_id = v_registration.id;
  delete from public.waiting_lists where registration_id = v_registration.id;

  if v_registration.status in ('confirmed', 'pending') then
    select * into v_promoted
    from public.registrations
    where event_id = v_event.id and status = 'waitlisted'
    order by registered_at, id
    limit 1
    for update;

    if found then
      if v_event.registration_type in ('manual', 'approval_required') then
        v_next_status := 'pending';
      else
        v_next_status := 'confirmed';
      end if;

      update public.registrations
      set status = v_next_status, waitlist_position = null, updated_at = now()
      where id = v_promoted.id;
      delete from public.waiting_lists where registration_id = v_promoted.id;

      if v_next_status = 'confirmed' then
        v_ticket_code := gen_random_uuid()::text;
        insert into public.tickets(registration_id, qr_code, valid)
        values (v_promoted.id, v_ticket_code, true)
        on conflict (registration_id) do update
          set qr_code = excluded.qr_code, valid = true, issued_at = now()
        returning id into v_ticket_id;
      end if;

      insert into public.notifications(user_id, title, body, dedupe_key)
      values (
        v_promoted.student_id,
        'A place is available',
        'A place is now available for ' || v_event.title || '. Your registration is ' || v_next_status::text || '.',
        'waitlist-promotion:' || v_promoted.id::text
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end if;

  insert into public.notifications(user_id, title, body, dedupe_key)
  values (
    v_user_id,
    'Registration cancelled',
    'Your registration for ' || v_event.title || ' has been cancelled.',
    'registration-cancelled:' || v_registration.id::text || ':' || now()::date::text
  )
  on conflict (dedupe_key) do nothing;

  return jsonb_build_object(
    'registration_id', v_registration.id,
    'status', 'cancelled',
    'promoted_registration_id', v_promoted.id,
    'promoted_status', v_next_status,
    'promoted_ticket_id', v_ticket_id
  );
end;
$$;

revoke all on function public.register_for_event(uuid) from public;
revoke all on function public.cancel_event_registration(uuid) from public;
grant execute on function public.register_for_event(uuid) to authenticated;
grant execute on function public.cancel_event_registration(uuid) to authenticated;

create or replace function public.verify_certificate(p_certificate_number text)
returns table (
  certificate_number text,
  student_name text,
  event_title text,
  event_date timestamptz,
  issued_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.certificate_number, p.name, e.title, e.start_at, c.issued_at
  from public.certificates c
  join public.attendance a on a.id = c.attendance_id
  join public.events e on e.id = a.event_id
  join public.profiles p on p.id = a.student_id
  where c.certificate_number = trim(p_certificate_number)
  limit 1;
$$;

revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;
