create table points_ledger (
  id uuid primary key,
  user_id uuid not null,
  section_id varchar(40),
  user_name varchar(200),
  points int not null check (points > 0),
  reason varchar(30) not null,
  source_id varchar(80),
  season varchar(7) not null,
  created_at timestamptz not null
);
create index points_season_section on points_ledger (season, section_id);
create unique index points_idempotent on points_ledger (user_id, reason, source_id) where source_id is not null;

create table quiz_question (
  id uuid primary key,
  text text not null,
  choices_json text not null,
  correct_index int not null,
  category varchar(20) not null,
  explanation text
);

create table quiz_session (
  id uuid primary key,
  user_id uuid not null,
  day date not null,
  question_ids text not null,
  answered_ids text not null default '',
  correct int not null default 0,
  finished boolean not null default false,
  current_started_at timestamptz,
  unique (user_id, day)
);

create table adji_game (
  id uuid primary key,
  player0 uuid not null,
  player1 uuid not null,
  opponent_name varchar(200),
  state_json text not null,
  finished boolean not null default false,
  created_at timestamptz not null
);

create table football_match (
  id uuid primary key,
  home varchar(80) not null,
  away varchar(80) not null,
  kickoff timestamptz not null,
  home_score int,
  away_score int
);

create table prediction (
  id uuid primary key,
  match_id uuid not null references football_match(id),
  user_id uuid not null,
  home_score int not null,
  away_score int not null,
  unique (match_id, user_id)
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

insert into quiz_question (id, text, choices_json, correct_index, category, explanation) values
 (gen_random_uuid(), 'Quelle est la capitale politique du Bénin ?', '["Cotonou","Porto-Novo","Parakou","Abomey"]', 1, 'benin', 'Porto-Novo est la capitale officielle ; Cotonou est le siège du gouvernement.'),
 (gen_random_uuid(), 'Quelles sont les couleurs du drapeau béninois ?', '["Vert, jaune, rouge","Bleu, blanc, rouge","Vert, blanc, orange","Rouge, noir, vert"]', 0, 'benin', 'Une bande verte verticale, puis le jaune et le rouge.'),
 (gen_random_uuid(), 'Quelle est la capitale du Maroc ?', '["Casablanca","Marrakech","Rabat","Fès"]', 2, 'maroc', 'Rabat est la capitale administrative.'),
 (gen_random_uuid(), 'Combien coûte le droit d’adhésion à l’ASEBEM ?', '["100 DH","150 DH","200 DH","300 DH"]', 2, 'asebem', '200 DH, payé une seule fois.'),
 (gen_random_uuid(), 'Quelle est la monnaie du Maroc ?', '["Le franc CFA","Le dirham","Le dinar","L’euro"]', 1, 'maroc', 'Le dirham marocain (MAD).'),
 (gen_random_uuid(), 'Le royaume du Danxomè avait pour capitale…', '["Ouidah","Abomey","Allada","Kétou"]', 1, 'benin', 'Abomey, dont les palais royaux sont inscrits à l’UNESCO.'),
 (gen_random_uuid(), 'Combien de temps dure une story ASEBEM ?', '["12 h","24 h","48 h","7 jours"]', 1, 'asebem', 'Les stories disparaissent après 24 heures.'),
 (gen_random_uuid(), 'Quel fleuve traverse Rabat ?', '["Le Sebou","Le Bouregreg","L’Oum Er-Rbia","La Moulouya"]', 1, 'maroc', 'Le Bouregreg sépare Rabat et Salé.'),
 (gen_random_uuid(), 'L’awalé se joue au Bénin sous le nom de…', '["Adji","Songo","Oware","Bao"]', 0, 'benin', 'Adji est le nom béninois de l’awalé.'),
 (gen_random_uuid(), 'En combien de temps le Bureau vise-t-il à répondre à une demande de service ?', '["2 h","24 h","72 h","1 semaine"]', 1, 'asebem', 'Le délai de réponse cible est de 24 h.'),
 (gen_random_uuid(), 'Quelle ville marocaine est surnommée la ville ocre ?', '["Marrakech","Tanger","Agadir","Oujda"]', 0, 'maroc', 'Marrakech, pour la couleur de ses remparts.'),
 (gen_random_uuid(), 'Quel est le grand marché de Cotonou ?', '["Dantokpa","Ganhi","Ouando","Zongo"]', 0, 'benin', 'Le marché Dantokpa.');

insert into football_match (id, home, away, kickoff) values
 (gen_random_uuid(), 'Rabat', 'Casablanca', now() + interval '2 days'),
 (gen_random_uuid(), 'Fès', 'Marrakech', now() + interval '3 days');
