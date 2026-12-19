create extension if not exists vector;

create table knowledge_document (
  id uuid primary key,
  title varchar(200) not null,
  audience varchar(10) not null check (audience in ('members','bureau')),
  status varchar(10) not null check (status in ('draft','published')),
  owner_id uuid,
  valid_until date,
  created_at timestamptz not null default now()
);

create table knowledge_chunk (
  id uuid primary key,
  document_id uuid not null references knowledge_document(id) on delete cascade,
  position int not null,
  content text not null,
  embedding vector(384)
);
create index knowledge_chunk_fts on knowledge_chunk using gin (to_tsvector('french', content));
create index knowledge_chunk_hnsw on knowledge_chunk using hnsw (embedding vector_cosine_ops);

create table ai_quota (
  user_id uuid not null,
  day date not null,
  used int not null,
  primary key (user_id, day)
);

create table unanswered_question (
  id uuid primary key,
  question text not null,
  asked_at timestamptz not null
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

with docs as (
  insert into knowledge_document (id, title, audience, status) values
    ('11111111-1111-1111-1111-111111111111', 'Règlement intérieur : adhésion et cotisation', 'members', 'published'),
    ('22222222-2222-2222-2222-222222222222', 'Guide d’accueil : titre de séjour', 'members', 'published'),
    ('33333333-3333-3333-3333-333333333333', 'Procédures : AMCI', 'members', 'published'),
    ('44444444-4444-4444-4444-444444444444', 'FAQ : carte membre', 'members', 'published')
  returning id
)
insert into knowledge_chunk (id, document_id, position, content) values
  (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 1, 'Le droit d’adhésion est de 200 DH, payé une seule fois à la première adhésion. La cotisation annuelle est de 100 DH. Elle rend la carte membre valide pour l’année universitaire. Le paiement se fait dans l’application par Mobile Money, carte ou virement, ou en espèces auprès du trésorier de votre bureau de ville.'),
  (gen_random_uuid(), '22222222-2222-2222-2222-222222222222', 1, 'La demande ou le renouvellement du titre de séjour se fait auprès du service des étrangers de la préfecture de police de votre ville. Pièces habituelles : passeport valide, attestation d’inscription de l’année en cours, justificatif de domicile, photos d’identité, attestation de bourse ou de ressources. Déposez votre dossier au moins un mois avant l’expiration.'),
  (gen_random_uuid(), '33333333-3333-3333-3333-333333333333', 1, 'Les démarches auprès de l’AMCI, bourses et attestations, passent par une demande de service dans l’application, rubrique AMCI. Une carte membre valide est nécessaire. Le bureau répond sous 24 heures.'),
  (gen_random_uuid(), '44444444-4444-4444-4444-444444444444', 1, 'La carte membre numérique prouve votre appartenance à l’ASEBEM. Son QR change toutes les 60 secondes et reste consultable hors ligne pendant 24 heures. Seule une carte valide donne accès aux services. Les urgences graves restent prises en charge sans condition.');
