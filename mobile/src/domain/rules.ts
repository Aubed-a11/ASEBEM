/**
 * Constantes métier du cahier technique v2. Une seule source de vérité côté client.
 * Rappel : le serveur reste l'autorité (§2) — ces valeurs servent à guider l'interface
 * (désactiver un bouton, afficher un compteur) et le backend simulé.
 */
export const RULES = {
  // R2 / R3 — montants par défaut (les montants en vigueur viennent de GET /products/)
  ADHESION_AMOUNT: '200.00',
  COTISATION_AMOUNT: '100.00',
  CURRENCY: 'MAD' as const,

  // R5 — délai de mise en règle
  GRACE_PERIOD_MONTHS: 6,

  // §12.2 — période de cotisation (à confirmer par le Bureau)
  MEMBERSHIP_PERIOD_MODE: 'fixed' as 'fixed' | 'rolling',
  FIXED_PERIOD_START: { month: 10, day: 1 }, // 1er octobre → 30 septembre

  // §7 — authentification
  PASSWORD_MIN_LENGTH: 10,
  LOGIN_MAX_FAILURES: 5,
  LOGIN_LOCK_MINUTES: 15,
  CODE_LENGTH: 6,
  CODE_TTL_MINUTES: 10,
  CODE_MAX_ATTEMPTS: 5,
  ACCESS_TOKEN_MINUTES: 15,
  REFRESH_TOKEN_DAYS: 30,

  // §8.1 — canaux
  MESSAGE_MAX_CHARS: 4000,
  MESSAGE_MAX_PHOTOS: 10,
  VIDEO_MAX_SECONDS: 60,
  PDF_MAX_MB: 20,
  VOICE_MAX_SECONDS: 120,
  EDIT_WINDOW_MINUTES: 15,
  POLL_MIN_OPTIONS: 2,
  POLL_MAX_OPTIONS: 6,
  MAX_PINNED: 5,
  REACTIONS: ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const,

  // §8.2 — fil d'actu
  POST_MAX_CHARS: 5000,
  POST_MAX_PHOTOS: 10,
  COMMENT_MAX_DEPTH: 2,

  // §8.3 — contacts / MP
  CONTACT_REQUESTS_PER_DAY: 20,
  GROUP_MAX_MEMBERS: 50,

  // §8.4 — stories
  STORY_TTL_HOURS: 24,
  STORY_VIDEO_MAX_SECONDS: 15,

  // §9 — modération
  MESSAGES_PER_MINUTE: 30,
  NEW_ACCOUNT_LINK_LIMIT_DAYS: 7,
  REPORTS_BEFORE_HIDE: 3,

  // §10 — IA
  AI_DAILY_QUOTA_MEMBER: 30,
  AI_DAILY_QUOTA_BUREAU: 100,
  AI_RETENTION_DAYS: 90,

  // §11 — jeux
  QUIZ_QUESTIONS: 10,
  QUIZ_SECONDS_PER_QUESTION: 20,
  QUIZ_POINTS_PER_CORRECT: 5,
  QUIZ_PERFECT_BONUS: 50,
  ADJI_WIN_POINTS: 20,
  ADJI_FINISHED_POINTS: 5,
  ADJI_SECONDS_PER_MOVE: 30,
  ADJI_SAME_PAIR_DAILY_CAP: 3,
  PRONO_WINNER_POINTS: 10,
  PRONO_EXACT_POINTS: 30,
  POINTS_EVENT_ATTENDANCE: 30,
  POINTS_ON_TIME_FEE: 50,
  POINTS_SPONSORSHIP: 40,
  SPONSORSHIP_YEARLY_CAP: 10,
  POINTS_PROFILE_COMPLETE: 20,

  // §12.6 — carte
  QR_ROTATION_SECONDS: 60,
  QR_OFFLINE_HOURS: 24,

  // §12.7 — rappels (jours relatifs à la fin de validité ; négatif = avant)
  REMINDER_OFFSETS_DAYS: [-30, -7, -1, 0],
  REMINDER_LATE_MONTHS: [1, 3, 5],

  // §13 — notifications
  QUIET_HOURS: { start: 23, end: 7 },
  PUSH_GROUPING_MINUTES: 5,

  // R9 — demandes de service
  SERVICE_RESPONSE_HOURS: 24,

  TIMEZONE: 'Africa/Casablanca',
} as const;

export type Reaction = (typeof RULES.REACTIONS)[number];
