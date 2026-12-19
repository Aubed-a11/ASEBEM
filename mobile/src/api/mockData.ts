/**
 * Données de démonstration du backend simulé. Noms, villes et chiffres sont fictifs.
 */
import type { Section } from '../domain/types';

export const DEMO_CODE = '123456'; // code reçu « par e-mail » dans le mode démo
export const DEMO_PASSWORD = 'Cotonou2026!';

export const SECTIONS: Section[] = [
  { id: 'sec-rabat', name: 'Rabat', slug: 'rabat' },
  { id: 'sec-casa', name: 'Casablanca', slug: 'casablanca' },
  { id: 'sec-fes', name: 'Fès', slug: 'fes' },
  { id: 'sec-marrakech', name: 'Marrakech', slug: 'marrakech' },
  { id: 'sec-tanger', name: 'Tanger', slug: 'tanger' },
  { id: 'sec-oujda', name: 'Oujda', slug: 'oujda' },
  { id: 'sec-agadir', name: 'Agadir', slug: 'agadir' },
  { id: 'sec-meknes', name: 'Meknès', slug: 'meknes' },
];

export const CHARTER_TEXT = `Charte de respect de la communauté ASEBEM, version 2

1. Identité. Chaque message, publication, commentaire et story est lié à votre compte et à votre matricule. Aucune publication anonyme n'est possible.

2. Respect. Les insultes, la diffamation, le harcèlement, les menaces et les contenus sexuels sont interdits, en français, en fon, en darija comme dans toute autre langue.

3. Signalement. Tout membre peut signaler un contenu. L'identité de la personne qui signale n'est jamais révélée.

4. Messages privés. Ils sont chiffrés pendant le transport et sur nos serveurs, mais pas de bout en bout. La modération ne peut lire un message privé que si l'un des participants le signale, et chaque consultation est inscrite au journal d'audit.

5. Sanctions. Avertissement, suspension d'écriture (24 h ou 7 jours), suspension de 30 jours et retrait des canaux, radiation. Chaque décision est motivée et peut faire l'objet d'un recours, traité par une autre personne.

6. Suites. Les menaces et la diffamation peuvent être signalées aux autorités. Les contenus supprimés sont conservés 12 mois à cette fin.

7. Cellule d'écoute. Elle est séparée du réseau social. Vous pouvez y utiliser un pseudonyme interne ; votre compte reste toutefois identifié côté serveur, et le président peut lever l'anonymat sur décision motivée en cas de menace ou d'insulte.

8. Canal officiel. Le Bureau ne répond plus via les numéros personnels : utilisez les demandes de service ou la messagerie officielle.`;

export const BANNED_TERMS = [
  { term: 'imbécile', language: 'fr' as const, action: 'block' as const },
  { term: 'connard', language: 'fr' as const, action: 'block' as const },
  { term: 'salope', language: 'fr' as const, action: 'block' as const },
  { term: 'je vais te tuer', language: 'fr' as const, action: 'block' as const },
  { term: 'hmar', language: 'darija' as const, action: 'block' as const },
  { term: 'arnaque', language: 'fr' as const, action: 'review' as const },
];

/** Base de connaissances simulée (textes officiels). */
export const KNOWLEDGE = [
  {
    id: 'kb-cotisation',
    title: 'Règlement intérieur : adhésion et cotisation',
    keywords: ['cotisation', 'adhésion', 'adhesion', 'payer', 'paiement', 'renouveler', '200', '100', 'carte'],
    text:
      'Le droit d’adhésion est de 200 DH, payé une seule fois à la première adhésion. La cotisation annuelle est de 100 DH. ' +
      'Elle rend la carte membre valide pour l’année universitaire. Le paiement se fait dans l’application (Mobile Money, carte, virement) ' +
      'ou en espèces auprès du trésorier de votre bureau de ville.',
    checklist: ['Ouvrir Profil > Cotisations et reçus', 'Choisir le moyen de paiement', 'Déposer le justificatif si virement', 'Télécharger le reçu'],
  },
  {
    id: 'kb-sejour',
    title: 'Guide d’accueil : titre de séjour',
    keywords: ['séjour', 'sejour', 'titre', 'carte de séjour', 'police', 'renouvellement', 'préfecture'],
    text:
      'La demande ou le renouvellement du titre de séjour se fait auprès du service des étrangers de la préfecture de police de votre ville. ' +
      'Pièces habituelles : passeport valide, attestation d’inscription de l’année en cours, justificatif de domicile, photos d’identité, ' +
      'attestation de bourse ou de ressources. Déposez votre dossier au moins un mois avant l’expiration.',
    checklist: ['Passeport valide (copie + original)', 'Attestation d’inscription de l’année', 'Justificatif de domicile', 'Photos d’identité', 'Attestation de bourse ou de ressources', 'Dépôt au moins un mois avant l’expiration'],
  },
  {
    id: 'kb-amci',
    title: 'Procédures : AMCI',
    keywords: ['amci', 'bourse', 'inscription', 'coopération'],
    text:
      'Les démarches auprès de l’AMCI (bourses, attestations) passent par une demande de service dans l’application, rubrique AMCI. ' +
      'Une carte membre valide est nécessaire. Le bureau répond sous 24 h.',
    checklist: ['Vérifier que ma carte est valide', 'Profil > Demandes de service > AMCI', 'Joindre les pièces demandées', 'Suivre la réponse sous 24 h'],
  },
  {
    id: 'kb-carte',
    title: 'FAQ : carte membre',
    keywords: ['carte membre', 'qr', 'wallet', 'vérification', 'ambassade'],
    text:
      'La carte membre numérique prouve votre appartenance à l’ASEBEM. Son QR change toutes les 60 secondes et reste consultable hors ligne pendant 24 h. ' +
      'Seule une carte valide donne accès aux services (administration, AMCI, Ambassade, scolarité). Les urgences graves restent prises en charge sans condition.',
    checklist: [],
  },
  {
    id: 'kb-logement',
    title: 'Guide d’accueil : logement',
    keywords: ['logement', 'loyer', 'appartement', 'cité', 'chambre', 'colocation'],
    text:
      'Les cités universitaires sont attribuées par l’établissement ou l’ONOUSC. Pour un logement privé, demandez un contrat de bail écrit et un reçu pour chaque loyer. ' +
      'Le canal de votre ville permet d’échanger des annonces de colocation entre membres.',
    checklist: ['Demander une place en cité via l’établissement', 'Exiger un bail écrit', 'Garder les reçus de loyer'],
  },
];

export const QUIZ_BANK = [
  { text: 'Quelle est la capitale politique du Bénin ?', choices: ['Cotonou', 'Porto-Novo', 'Parakou', 'Abomey'], correct: 1, category: 'benin', explanation: 'Porto-Novo est la capitale officielle ; Cotonou est le siège du gouvernement.' },
  { text: 'Quelles sont les couleurs du drapeau béninois ?', choices: ['Vert, jaune, rouge', 'Bleu, blanc, rouge', 'Vert, blanc, orange', 'Rouge, noir, vert'], correct: 0, category: 'benin', explanation: 'Une bande verte verticale, puis le jaune et le rouge horizontaux.' },
  { text: 'Quelle est la capitale du Maroc ?', choices: ['Casablanca', 'Marrakech', 'Rabat', 'Fès'], correct: 2, category: 'maroc', explanation: 'Rabat est la capitale administrative du Maroc.' },
  { text: 'Combien coûte le droit d’adhésion à l’ASEBEM ?', choices: ['100 DH', '150 DH', '200 DH', '300 DH'], correct: 2, category: 'asebem', explanation: '200 DH, payé une seule fois.' },
  { text: 'Quelle est la monnaie du Maroc ?', choices: ['Le franc CFA', 'Le dirham', 'Le dinar', 'L’euro'], correct: 1, category: 'maroc', explanation: 'Le dirham marocain (MAD).' },
  { text: 'Le royaume du Danxomè avait pour capitale…', choices: ['Ouidah', 'Abomey', 'Allada', 'Kétou'], correct: 1, category: 'benin', explanation: 'Abomey, dont les palais royaux sont inscrits à l’UNESCO.' },
  { text: 'Combien de temps dure une story ASEBEM ?', choices: ['12 h', '24 h', '48 h', '7 jours'], correct: 1, category: 'asebem', explanation: 'Les stories disparaissent après 24 heures.' },
  { text: 'Quel fleuve traverse Rabat ?', choices: ['Le Sebou', 'Le Bouregreg', 'L’Oum Er-Rbia', 'La Moulouya'], correct: 1, category: 'maroc', explanation: 'Le Bouregreg sépare Rabat et Salé.' },
  { text: 'L’awalé se joue au Bénin sous le nom de…', choices: ['Adji', 'Songo', 'Oware', 'Bao'], correct: 0, category: 'benin', explanation: 'Adji est le nom béninois de l’awalé.' },
  { text: 'Combien de temps le Bureau vise-t-il pour répondre à une demande de service ?', choices: ['2 h', '24 h', '72 h', '1 semaine'], correct: 1, category: 'asebem', explanation: 'Le délai de réponse cible est de 24 h.' },
  { text: 'Quelle ville marocaine est surnommée « la ville ocre » ?', choices: ['Marrakech', 'Tanger', 'Agadir', 'Oujda'], correct: 0, category: 'maroc', explanation: 'Marrakech, pour la couleur de ses remparts.' },
  { text: 'Quel est le plus grand marché à ciel ouvert d’Afrique de l’Ouest, à Cotonou ?', choices: ['Dantokpa', 'Ganhi', 'Ouando', 'Zongo'], correct: 0, category: 'benin', explanation: 'Le marché Dantokpa (« Tokpa »).' },
];

export const DEMO_MEMBERS = [
  { matricule: 'ASEBEM-2026-0142', first: 'Aïcha', last: 'Kpossou', email: 'aicha.kpossou@gmail.com', section: 'sec-rabat', school: 'ENSIAS', field: 'Génie logiciel', state: 'up_to_date' as const, roles: ['member'], password: true },
  { matricule: 'ASEBEM-2025-0087', first: 'Rodrigue', last: 'Hounkpè', email: 'rodrigue.h@gmail.com', section: 'sec-casa', school: 'ENCG Casablanca', field: 'Finance', state: 'late' as const, roles: ['member'], password: true },
  { matricule: 'ASEBEM-2024-0031', first: 'Koffi', last: 'Agbodjan', email: 'koffi.a@gmail.com', section: 'sec-fes', school: 'USMBA', field: 'Médecine', state: 'up_to_date' as const, roles: ['member'], password: false },
  { matricule: 'ASEBEM-2023-0001', first: 'Sèna', last: 'Dossou', email: 'president@asebem.ma', section: 'sec-rabat', school: 'Université Mohammed V', field: 'Droit public', state: 'up_to_date' as const, roles: ['president'], password: true },
  { matricule: 'ASEBEM-2026-0201', first: 'Mariam', last: 'Bio', email: 'mariam.bio@gmail.com', section: 'sec-rabat', school: 'INPT', field: 'Télécoms', state: 'up_to_date' as const, roles: ['member'], password: true },
  { matricule: 'ASEBEM-2025-0110', first: 'Fiacre', last: 'Zinsou', email: 'fiacre.z@gmail.com', section: 'sec-rabat', school: 'EMI', field: 'Génie civil', state: 'up_to_date' as const, roles: ['city_bureau'], password: true },
  { matricule: 'ASEBEM-2026-0177', first: 'Grâce', last: 'Ahouandjinou', email: 'grace.a@gmail.com', section: 'sec-marrakech', school: 'UCA', field: 'Pharmacie', state: 'up_to_date' as const, roles: ['member'], password: true },
  { matricule: 'ASEBEM-2024-0059', first: 'Yannick', last: 'Gbaguidi', email: 'yannick.g@gmail.com', section: 'sec-tanger', school: 'ENSA Tanger', field: 'Informatique', state: 'up_to_date' as const, roles: ['member'], password: true },
];

export const CHAT_REPLIES = [
  'Bien vu, merci pour l’info !',
  'Quelqu’un sait si la préfecture est ouverte samedi ?',
  'Je serai là 🙌',
  'On peut en parler à la prochaine réunion de ville.',
  'Merci au bureau pour l’organisation.',
  'Je confirme, c’est passé pour moi aussi.',
];
