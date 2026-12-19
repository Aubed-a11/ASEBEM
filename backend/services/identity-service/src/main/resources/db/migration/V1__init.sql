create table app_user (
  id uuid primary key,
  matricule varchar(16) unique,
  email varchar(255) not null unique,
  password_hash varchar(255),
  roles varchar(255) not null default 'member',
  section_id varchar(40),
  two_factor_enabled boolean not null default false,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  charter_version_accepted int,
  charter_accepted_at timestamptz,
  created_at timestamptz not null,
  active boolean not null default true
);

create table verification_code (
  id uuid primary key,
  user_id uuid references app_user(id),
  registration_id uuid,
  purpose varchar(20) not null check (purpose in ('activation','reset','2fa','registration')),
  code_hash varchar(64) not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  used_at timestamptz
);

create table refresh_token (
  id uuid primary key,
  user_id uuid not null references app_user(id),
  token_hash varchar(64) not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  device_name varchar(120),
  created_at timestamptz not null
);
create index refresh_token_user on refresh_token (user_id) where revoked_at is null;

create table pending_registration (
  id uuid primary key,
  payload text not null,
  email varchar(255) not null,
  created_at timestamptz not null
);

create table charter_version (
  version int primary key,
  text text not null,
  published_at timestamptz not null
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

insert into charter_version (version, text, published_at) values (2,
'Charte de respect de la communauté ASEBEM, version 2. Chaque contenu est lié à votre compte et à votre matricule. Insultes, diffamation, harcèlement, menaces et contenus sexuels sont interdits. Les messages privés sont chiffrés en transit et au repos, mais pas de bout en bout : la modération ne peut lire un message privé que s''il est signalé, et chaque consultation est journalisée. Sanctions : avertissement, suspension d''écriture, suspension de 30 jours, radiation. Un recours est possible pour chaque décision.',
now());
