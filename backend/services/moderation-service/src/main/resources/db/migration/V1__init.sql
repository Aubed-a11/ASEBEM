create table banned_term (
  id uuid primary key,
  term varchar(120) not null unique,
  language varchar(10) not null check (language in ('fr','fon','darija')),
  action varchar(10) not null check (action in ('block','review'))
);

create table report (
  id uuid primary key,
  target_type varchar(20) not null check (target_type in ('message','post','comment','story','profile')),
  target_id uuid not null,
  reporter_id uuid not null,
  author_id uuid,
  section_id varchar(40),
  reason varchar(20) not null,
  comment text,
  excerpt text,
  status varchar(20) not null,
  severity int not null,
  created_at timestamptz not null,
  unique (target_id, reporter_id)
);
create index report_queue on report (status, severity desc, created_at);

create table moderation_action (
  id uuid primary key,
  report_id uuid references report(id),
  target_id uuid,
  target_user_id uuid,
  moderator_id uuid not null,
  action varchar(30) not null,
  reason text not null,
  level int,
  ends_at timestamptz,
  appeal_status varchar(20),
  appeal_text text,
  created_at timestamptz not null
);

create table outbox_event (
  id uuid primary key,
  topic varchar(80) not null,
  event_key varchar(120) not null,
  payload text not null,
  created_at timestamptz not null,
  published_at timestamptz,
  attempts int not null default 0
);
create index outbox_pending on outbox_event (created_at) where published_at is null;

insert into banned_term (id, term, language, action) values
  (gen_random_uuid(), 'imbécile', 'fr', 'block'),
  (gen_random_uuid(), 'connard', 'fr', 'block'),
  (gen_random_uuid(), 'salope', 'fr', 'block'),
  (gen_random_uuid(), 'je vais te tuer', 'fr', 'block'),
  (gen_random_uuid(), 'hmar', 'darija', 'block'),
  (gen_random_uuid(), 'arnaque', 'fr', 'review');
