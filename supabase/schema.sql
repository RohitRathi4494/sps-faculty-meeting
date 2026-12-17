-- SPS Faculty Meeting — database schema
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.

-- ---------------------------------------------------------------------------
-- Departments and staff
-- ---------------------------------------------------------------------------
create table if not exists departments (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  created_at  timestamptz not null default now()
);

create table if not exists staff (
  id             uuid primary key default gen_random_uuid(),
  department_id  uuid not null references departments(id) on delete restrict,
  name           text not null,
  email          text not null unique,
  designation    text,
  -- teacher: gets invites; hod: runs meetings for own department;
  -- principal: can view every department's meetings
  role           text not null default 'teacher' check (role in ('teacher','hod','principal')),
  active         boolean not null default true,
  created_at     timestamptz not null default now()
);
create index if not exists staff_department_idx on staff(department_id);

-- ---------------------------------------------------------------------------
-- Meetings
-- ---------------------------------------------------------------------------
create table if not exists meetings (
  id                uuid primary key default gen_random_uuid(),
  department_id     uuid not null references departments(id) on delete restrict,
  title             text not null,
  meeting_date      date not null,
  start_time        time not null,
  duration_min      int  not null default 60 check (duration_min > 0),
  venue             text,
  points_deadline   timestamptz,           -- teachers can add points until this moment
  status            text not null default 'draft'
                    check (status in ('draft','scheduled','held','finalised','signed')),
  general_notes     text,                  -- any other business / closing remarks
  created_by        uuid references staff(id),
  invites_sent_at   timestamptz,
  reminder_sent_at  timestamptz,
  finalised_at      timestamptz,
  signed_copy_path  text,                  -- path in storage bucket 'signed-copies'
  created_at        timestamptz not null default now()
);
create index if not exists meetings_department_date_idx on meetings(department_id, meeting_date desc);

-- One row per invited staff member. The token is the teacher's personal link.
create table if not exists meeting_invitees (
  meeting_id        uuid not null references meetings(id) on delete cascade,
  staff_id          uuid not null references staff(id) on delete cascade,
  token             text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  token_expires_at  timestamptz,
  attendance        text check (attendance in ('present','absent','leave')),
  acknowledged_at   timestamptz,           -- "I have read the minutes"
  last_viewed_at    timestamptz,
  primary key (meeting_id, staff_id)
);

create table if not exists agenda_items (
  id            uuid primary key default gen_random_uuid(),
  meeting_id    uuid not null references meetings(id) on delete cascade,
  position      int  not null default 0,
  title         text not null,
  details       text,
  duration_min  int,
  source        text not null default 'hod' check (source in ('hod','teacher','carried')),
  raised_by     uuid references staff(id) on delete set null,
  discussion    text,                      -- filled in during/after the meeting
  decision      text,
  created_at    timestamptz not null default now()
);
create index if not exists agenda_items_meeting_idx on agenda_items(meeting_id, position);

create table if not exists teacher_points (
  id              uuid primary key default gen_random_uuid(),
  meeting_id      uuid not null references meetings(id) on delete cascade,
  staff_id        uuid not null references staff(id) on delete cascade,
  point           text not null,
  status          text not null default 'pending' check (status in ('pending','accepted','declined')),
  agenda_item_id  uuid references agenda_items(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index if not exists teacher_points_meeting_idx on teacher_points(meeting_id);

create table if not exists action_items (
  id               uuid primary key default gen_random_uuid(),
  meeting_id       uuid not null references meetings(id) on delete cascade,
  agenda_item_id   uuid references agenda_items(id) on delete set null,
  description      text not null,
  owner_staff_id   uuid references staff(id) on delete set null,
  owner_label      text,                   -- e.g. "All teachers" when no single owner
  due_date         date,
  status           text not null default 'open' check (status in ('open','done')),
  closed_at        timestamptz,
  created_at       timestamptz not null default now()
);
create index if not exists action_items_meeting_idx on action_items(meeting_id);
create index if not exists action_items_open_idx on action_items(status) where status = 'open';

create table if not exists email_log (
  id          uuid primary key default gen_random_uuid(),
  meeting_id  uuid references meetings(id) on delete cascade,
  staff_id    uuid references staff(id) on delete set null,
  kind        text not null check (kind in ('invite','reminder','minutes','update')),
  to_email    text not null,
  ok          boolean not null,
  error       text,
  sent_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Security: the app talks to the database only from the server, with the
-- service-role key. RLS on with no policies = the public anon key can read
-- or write nothing.
-- ---------------------------------------------------------------------------
alter table departments      enable row level security;
alter table staff            enable row level security;
alter table meetings         enable row level security;
alter table meeting_invitees enable row level security;
alter table agenda_items     enable row level security;
alter table teacher_points   enable row level security;
alter table action_items     enable row level security;
alter table email_log        enable row level security;

-- Newer Supabase projects no longer grant table privileges by default.
-- Only the server-side service role gets access; anon/authenticated get none.
grant usage on schema public to service_role;
grant select, insert, update, delete on
  departments, staff, meetings, meeting_invitees, agenda_items,
  teacher_points, action_items, email_log
to service_role;

-- Private bucket for scanned signed copies
insert into storage.buckets (id, name, public)
values ('signed-copies', 'signed-copies', false)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Starter data — edit the HOD's name and email before running.
-- The HOD must also be created under Authentication > Users with the SAME email.
-- ---------------------------------------------------------------------------
insert into departments (name) values ('Computer Science') on conflict (name) do nothing;

insert into staff (department_id, name, email, designation, role)
select id, 'Rohit Rathi', 'rohit.rathi@spsgurugram.com', 'Subject Coordinator, Computer Science', 'hod'
from departments where name = 'Computer Science'
on conflict (email) do nothing;
