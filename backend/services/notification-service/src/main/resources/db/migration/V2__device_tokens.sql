create table device_token (
  id uuid primary key,
  user_id uuid not null,
  token varchar(512) not null unique,
  platform varchar(10) not null check (platform in ('android','ios')),
  updated_at timestamptz not null
);
create index device_token_user on device_token (user_id);
