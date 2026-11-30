insert into departments(name) values ('Computer Science'),('Engineering'),('Business'),('Arts') on conflict do nothing;
insert into categories(name) values ('Academic'),('Cultural'),('Sports'),('Technical'),('Career'),('Social') on conflict do nothing;
insert into venues(name,location,seating_capacity,facilities) values
('Innovation Hall','Academic Block A',300,array['Projector','Wi-Fi','Audio']),
('Main Auditorium','Central Campus',800,array['Stage','Projector','Audio']),
('University Stadium','Sports Complex',1500,array['Floodlights','Seating']);
