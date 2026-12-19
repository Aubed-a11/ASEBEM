create table member (
  id uuid primary key,
  user_id uuid not null unique,
  matricule varchar(16) unique,
  email varchar(255) not null,
  first_name varchar(100) not null,
  last_name varchar(100) not null,
  phone varchar(40),
  section_id varchar(40) not null,
  city varchar(80),
  school varchar(160),
  field varchar(160),
  arrival_date date,
  status varchar(20) not null,
  adhesion_paid_at timestamptz,
  adhesion_waived boolean not null default false,
  suspended boolean not null default false,
  struck_off boolean not null default false,
  privacy_json text not null default '{}',
  created_at timestamptz not null,
  version bigint not null default 0,
  constraint member_status_check check (status in ('CREATED','UP_TO_DATE','LATE','INACTIVE','SUSPENDED','STRUCK_OFF'))
);
create unique index member_email_lower on member (lower(email));

create table membership (
  id uuid primary key,
  member_id uuid not null references member(id),
  period_start timestamptz not null,
  period_end timestamptz not null,
  payment_id uuid,
  constraint membership_period check (period_end > period_start)
);
create index membership_member on membership (member_id, period_end desc);

create table payment (
  id uuid primary key,
  member_id uuid not null references member(id),
  product varchar(20) not null check (product in ('ADHESION','COTISATION')),
  amount numeric(10,2) not null check (amount >= 0),
  method varchar(20) not null,
  provider varchar(40),
  provider_reference varchar(120) unique,
  merchant_reference varchar(60) not null,
  status varchar(20) not null check (status in ('INITIATED','PENDING','PAID','REJECTED','REFUNDED')),
  initiated_at timestamptz not null,
  validated_at timestamptz,
  validated_by uuid,
  city_validated_by uuid,
  rejection_reason text,
  proof_file varchar(255),
  version bigint not null default 0
);
create index payment_member on payment (member_id, initiated_at desc);
create index payment_merchant on payment (merchant_reference);

create table receipt (
  id uuid primary key,
  payment_id uuid not null unique references payment(id),
  member_id uuid not null references member(id),
  number varchar(32) not null unique,
  product varchar(20) not null,
  amount numeric(10,2) not null,
  issued_at timestamptz not null
);

create table sequence_counter (
  name varchar(40) primary key,
  current_value bigint not null
);

create table card_verification (
  id uuid primary key,
  member_id uuid not null references member(id),
  verifier_id uuid not null,
  verifier_label varchar(120),
  result varchar(20) not null,
  verified_at timestamptz not null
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
