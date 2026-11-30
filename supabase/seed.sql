insert into departments(name) values ('Computer Science'),('Engineering'),('Business'),('Arts') on conflict do nothing;
insert into categories(name) values ('Academic'),('Cultural'),('Sports'),('Technical'),('Career'),('Social') on conflict do nothing;
insert into venues(name,location,seating_capacity,facilities)
select sample.name,sample.location,sample.seating_capacity,sample.facilities
from (values
  ('Innovation Hall','Academic Block A',300,array['Projector','Wi-Fi','Audio']::text[]),
  ('Main Auditorium','Central Campus',800,array['Stage','Projector','Audio']::text[]),
  ('University Stadium','Sports Complex',1500,array['Floodlights','Seating']::text[]),
  ('Engineering Lab','Engineering Block',120,array['Workstations','Wi-Fi','Projector']::text[]),
  ('Career Center','Business Block',200,array['Wi-Fi','Presentation screens']::text[]),
  ('Central Campus Lawn','Central Campus',500,array['Outdoor seating','Accessible paths']::text[])
) as sample(name,location,seating_capacity,facilities)
where not exists (select 1 from venues where venues.name=sample.name);

with sample_events(title,description,category_name,venue_name,day_offset,capacity) as (
  values
    ('AI & Machine Learning Summit','A student-focused day of talks and demonstrations exploring practical artificial intelligence.','Technical','Innovation Hall',4,120),
    ('Campus Cultural Night','An evening of performances, food, and creative work from campus communities.','Cultural','Main Auditorium',7,240),
    ('Inter-University Sports Meet','A friendly campus tournament with track, team, and recreational events.','Sports','University Stadium',10,500),
    ('Future Careers Fair','Meet employers, alumni, and career advisers at the university careers showcase.','Career','Career Center',13,180),
    ('Robotics Build Workshop','A hands-on introduction to robotics with guided team challenges.','Academic','Engineering Lab',16,60),
    ('Community Service Day','Join local volunteer projects and campus-wide community activities.','Social','Central Campus Lawn',20,150)
)
insert into events(
  title,description,category_id,organizer_id,venue_id,start_at,end_at,
  registration_deadline,capacity,registration_type,status
)
select
  sample.title,
  sample.description,
  categories.id,
  organizers.id,
  venues.id,
  starts.start_at,
  starts.start_at + interval '3 hours',
  starts.start_at - interval '1 day',
  sample.capacity,
  'automatic',
  'approved'
from sample_events sample
join categories on categories.name=sample.category_name
join venues on venues.name=sample.venue_name
cross join lateral (select now() + make_interval(days => sample.day_offset) as start_at) starts
cross join lateral (
  select id from profiles
  where active and role in ('organizer','administrator')
  order by case role when 'organizer' then 0 else 1 end, created_at
  limit 1
) organizers
where not exists (select 1 from events where events.title=sample.title);
