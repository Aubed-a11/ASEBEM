create table channel (
  id uuid primary key,
  type varchar(20) not null check (type in ('GENERAL','ANNOUNCEMENTS','CITY','CLUB','BUREAU')),
  name varchar(120) not null,
  slug varchar(80) not null unique,
  description text,
  section_id varchar(40),
  read_only boolean not null default false,
  slow_mode_seconds int not null default 0,
  pinned boolean not null default false
);

create table channel_membership (
  id uuid primary key,
  channel_id uuid not null references channel(id),
  user_id uuid not null,
  role varchar(20) not null check (role in ('admin','moderator','member','follower')),
  last_read_at timestamptz,
  last_sent_at timestamptz,
  unique (channel_id, user_id)
);

create table message (
  id uuid primary key,
  channel_id uuid references channel(id),
  conversation_id uuid,
  author_id uuid not null,
  author_name varchar(200) not null,
  author_matricule varchar(16) not null,
  author_city varchar(80),
  author_official boolean not null default false,
  body text,
  kind varchar(20) not null default 'text',
  poll_json text,
  reply_to_id uuid,
  is_pinned boolean not null default false,
  hidden_by_moderation boolean not null default false,
  needs_review boolean not null default false,
  created_at timestamptz not null,
  edited_at timestamptz,
  deleted_at timestamptz,
  constraint message_one_target check ((channel_id is null) <> (conversation_id is null))
);
create index message_channel_page on message (channel_id, created_at desc);
create index message_conversation_page on message (conversation_id, created_at desc);
create index message_body_fts on message using gin (to_tsvector('french', coalesce(body, '')));

create table reaction (
  id uuid primary key,
  message_id uuid not null references message(id),
  user_id uuid not null,
  emoji varchar(8) not null,
  unique (message_id, user_id, emoji)
);

create table poll_vote (
  id uuid primary key,
  message_id uuid not null references message(id),
  user_id uuid not null,
  option_index int not null,
  unique (message_id, user_id)
);

create table conversation (
  id uuid primary key,
  kind varchar(10) not null check (kind in ('direct','group')),
  title varchar(120),
  created_at timestamptz not null
);

create table conversation_participant (
  id uuid primary key,
  conversation_id uuid not null references conversation(id),
  user_id uuid not null,
  display_name varchar(200),
  last_read_at timestamptz,
  unique (conversation_id, user_id)
);

create table contact_request (
  id uuid primary key,
  from_id uuid not null,
  to_id uuid not null,
  from_name varchar(200),
  from_matricule varchar(16),
  to_name varchar(200),
  to_matricule varchar(16),
  status varchar(10) not null check (status in ('pending','accepted','ignored')),
  source varchar(10) not null,
  created_at timestamptz not null,
  unique (from_id, to_id)
);

create table contact (
  id uuid primary key,
  user_id uuid not null,
  contact_id uuid not null,
  contact_name varchar(200),
  contact_matricule varchar(16),
  unique (user_id, contact_id)
);

create table block (
  id uuid primary key,
  blocker_id uuid not null,
  blocked_id uuid not null,
  unique (blocker_id, blocked_id)
);

create table post (
  id uuid primary key,
  author_id uuid not null,
  author_name varchar(200) not null,
  author_city varchar(80),
  section_id varchar(40),
  body text not null,
  scope varchar(10) not null default 'all',
  is_official boolean not null default false,
  is_pinned boolean not null default false,
  hashtags varchar(500) not null default '',
  created_at timestamptz not null,
  deleted_at timestamptz
);
create index post_feed on post (is_official desc, is_pinned desc, created_at desc) where deleted_at is null;

create table post_like (
  id uuid primary key,
  post_id uuid not null references post(id),
  user_id uuid not null,
  unique (post_id, user_id)
);

create table comment (
  id uuid primary key,
  post_id uuid not null references post(id),
  parent_id uuid references comment(id),
  author_id uuid not null,
  author_name varchar(200) not null,
  body text not null,
  created_at timestamptz not null,
  deleted_at timestamptz
);

create table story (
  id uuid primary key,
  author_id uuid not null,
  author_name varchar(200) not null,
  author_matricule varchar(16),
  author_section_id varchar(40),
  kind varchar(10) not null,
  media_url varchar(500),
  text varchar(500),
  background varchar(16),
  visibility varchar(10) not null,
  is_official boolean not null default false,
  cta_label varchar(60),
  cta_link varchar(300),
  created_at timestamptz not null,
  expires_at timestamptz not null
);
create index story_expiry on story (expires_at);

create table story_view (
  id uuid primary key,
  story_id uuid not null references story(id) on delete cascade,
  user_id uuid not null,
  viewer_name varchar(200),
  viewed_at timestamptz not null,
  unique (story_id, user_id)
);

create table active_sanction (
  user_id uuid primary key,
  level int not null,
  ends_at timestamptz,
  reason text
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

-- Canaux créés au lancement (§8.1)
insert into channel (id, type, name, slug, description, pinned) values
  (gen_random_uuid(), 'GENERAL', 'général', 'general', 'Le canal de tous les membres de l''ASEBEM.', true),
  (gen_random_uuid(), 'ANNOUNCEMENTS', 'annonces', 'annonces', 'Communiqués officiels du Bureau national.', false),
  (gen_random_uuid(), 'BUREAU', 'Bureau national', 'bureau-national', 'Espace privé du Bureau.', false),
  (gen_random_uuid(), 'CLUB', 'Innovation & Research Club', 'innovation', 'Projets tech, recherche, hackathons.', false),
  (gen_random_uuid(), 'CLUB', 'ASEBEM Football Cup', 'football-cup', 'Calendrier, équipes, résultats.', false);
insert into channel (id, type, name, slug, description, section_id)
select gen_random_uuid(), 'CITY', s.slug, s.slug, 'Membres de ' || s.name || '.', s.id
from (values ('sec-rabat','rabat','Rabat'),('sec-casa','casablanca','Casablanca'),('sec-fes','fes','Fès'),('sec-marrakech','marrakech','Marrakech'),
             ('sec-tanger','tanger','Tanger'),('sec-oujda','oujda','Oujda'),('sec-agadir','agadir','Agadir'),('sec-meknes','meknes','Meknès')) as s(id, slug, name);
