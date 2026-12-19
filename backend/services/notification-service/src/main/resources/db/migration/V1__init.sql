create table outbox_event (
  id uuid primary key,
  topic varchar(80) not null,
  event_key varchar(120) not null,
  payload text not null,
  created_at timestamptz not null,
  published_at timestamptz,
  attempts int not null default 0
);
