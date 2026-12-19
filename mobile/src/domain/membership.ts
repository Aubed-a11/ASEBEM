/**
 * États du membre, périodes de cotisation, droits et rappels (R2–R5, §2, §12).
 *
 * DÉCISION D-01 (incohérence R5 / tableau des états, voir DECISIONS.md) :
 *   - À l'expiration de la cotisation → « en retard » : lecture partout, écriture limitée
 *     à #général et aux messages privés. Les canaux réservés (ville, club, fil d'actu,
 *     stories) passent en lecture seule immédiatement.
 *   - 6 mois après l'expiration → « inactif » : profil, paiement, contenus publics.
 *   R5 est donc lu ainsi : « garde un accès en lecture et une écriture limitée pendant
 *   6 mois, puis perd toute écriture ».
 */
import { RULES } from './rules';
import type { Adhesion, MemberStatus, Membership } from './types';

const DAY = 86_400_000;

export function addMonths(date: Date, months: number): Date {
  const d = new Date(date.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

/** Période couverte par une cotisation payée à `paidAt` (§12.2, paramètre MEMBERSHIP_PERIOD_MODE). */
export function computePeriod(
  paidAt: Date,
  mode: 'fixed' | 'rolling' = RULES.MEMBERSHIP_PERIOD_MODE,
): { start: Date; end: Date } {
  if (mode === 'rolling') {
    const start = paidAt;
    const end = new Date(addMonths(start, 12).getTime() - 1);
    return { start, end };
  }
  const { month, day } = RULES.FIXED_PERIOD_START;
  const y = paidAt.getUTCFullYear();
  let start = new Date(Date.UTC(y, month - 1, day));
  if (paidAt < start) start = new Date(Date.UTC(y - 1, month - 1, day));
  const end = new Date(addMonths(start, 12).getTime() - 1);
  return { start, end };
}

/** Dernière date de fin de validité parmi les cotisations payées. */
export function latestPaidEnd(memberships: Membership[]): Date | null {
  const ends = memberships
    .filter((m) => m.status === 'paid' || m.status === 'expired')
    .map((m) => new Date(m.periodEnd).getTime());
  return ends.length ? new Date(Math.max(...ends)) : null;
}

export interface StatusInput {
  adhesion: Adhesion | null;
  memberships: Membership[];
  suspended?: boolean;
  struckOff?: boolean;
  now: Date;
}

/** Calcule l'état du membre (§2, tableau « États d'un membre »). */
export function computeStatus(input: StatusInput): MemberStatus {
  if (input.struckOff) return 'struck_off';
  if (input.suspended) return 'suspended';
  const adhesionOk = !!input.adhesion && (input.adhesion.paidAt !== null || input.adhesion.waived);
  if (!adhesionOk) return 'created';
  const end = latestPaidEnd(input.memberships);
  if (!end) return 'inactive'; // adhésion payée mais aucune cotisation : pas de carte valide
  if (input.now <= end) return 'up_to_date';
  const graceEnd = addMonths(end, RULES.GRACE_PERIOD_MONTHS);
  return input.now <= graceEnd ? 'late' : 'inactive';
}

/** Nombre de jours avant la fin de validité (négatif si expirée). */
export function daysUntil(end: Date, now: Date): number {
  return Math.ceil((end.getTime() - now.getTime()) / DAY);
}

// --- Droits ---------------------------------------------------------------

export type Capability =
  | 'read_public'
  | 'read_members'
  | 'write_general'
  | 'write_reserved_channels' // ville, clubs
  | 'write_dm'
  | 'send_contact_request'
  | 'post_feed'
  | 'post_story'
  | 'use_services' // AMCI, Ambassade, scolarité, attestations (R4)
  | 'emergency' // urgences graves santé/sécurité : sans condition (R4)
  | 'listening_cell' // cellule d'écoute (R4/R10, décision D-02)
  | 'use_ai'
  | 'play_games'
  | 'pay'
  | 'show_card';

const ALL: Capability[] = [
  'read_public', 'read_members', 'write_general', 'write_reserved_channels', 'write_dm',
  'send_contact_request', 'post_feed', 'post_story', 'use_services', 'emergency',
  'listening_cell', 'use_ai', 'play_games', 'pay', 'show_card',
];

/**
 * Matrice état → capacités. DÉCISION D-02 : l'urgence et la cellule d'écoute restent
 * accessibles à tout compte non radié, quel que soit l'état de la cotisation (R4).
 */
const MATRIX: Record<MemberStatus, Capability[]> = {
  created: ['read_public', 'pay', 'emergency', 'listening_cell'],
  up_to_date: ALL,
  late: [
    'read_public', 'read_members', 'write_general', 'write_dm', 'pay', 'show_card',
    'emergency', 'listening_cell', 'use_ai', 'play_games',
  ],
  inactive: ['read_public', 'pay', 'emergency', 'listening_cell'],
  suspended: ['read_public', 'read_members', 'pay', 'emergency', 'listening_cell', 'show_card'],
  struck_off: [],
};

export function capabilitiesFor(status: MemberStatus): Set<Capability> {
  return new Set(MATRIX[status]);
}

export function can(status: MemberStatus, cap: Capability): boolean {
  return MATRIX[status].includes(cap);
}

export const STATUS_LABEL: Record<MemberStatus, string> = {
  created: 'Adhésion à régler',
  up_to_date: 'À jour',
  late: 'En retard',
  inactive: 'Inactif',
  suspended: 'Suspendu',
  struck_off: 'Radié',
};

export const STATUS_HELP: Record<MemberStatus, string> = {
  created: 'Réglez le droit d’adhésion (200 DH) et la cotisation (100 DH) pour recevoir votre matricule et votre carte.',
  up_to_date: 'Votre carte est valide : tous les services sont ouverts.',
  late: 'Votre cotisation a expiré. Vous lisez tout, mais n’écrivez plus que dans #général et en privé. Renouvelez avant 6 mois de retard.',
  inactive: 'Votre cotisation a expiré depuis plus de 6 mois. Renouvelez pour retrouver l’accès à la communauté et aux services.',
  suspended: 'Votre compte est suspendu suite à une décision de modération.',
  struck_off: 'Votre compte a été radié.',
};

// --- Montants ---------------------------------------------------------------

/** Ce que le membre doit payer maintenant (R2, R3, §12.1). */
export function amountsDue(input: {
  adhesion: Adhesion | null;
  status: MemberStatus;
  adhesionAmount?: string;
  cotisationAmount?: string;
}): { code: 'ADHESION' | 'COTISATION'; amount: string }[] {
  const due: { code: 'ADHESION' | 'COTISATION'; amount: string }[] = [];
  const adhesionPaid = !!input.adhesion && (input.adhesion.paidAt !== null || input.adhesion.waived);
  if (input.status === 'struck_off') return due;
  if (!adhesionPaid) due.push({ code: 'ADHESION', amount: input.adhesionAmount ?? RULES.ADHESION_AMOUNT });
  if (input.status !== 'up_to_date') {
    due.push({ code: 'COTISATION', amount: input.cotisationAmount ?? RULES.COTISATION_AMOUNT });
  }
  return due;
}

/** Addition décimale exacte sur 2 décimales (évite les flottants). */
export function sumMoney(amounts: string[]): string {
  const cents = amounts.reduce((acc, a) => {
    const [i, d = ''] = a.split('.');
    return acc + Number(i) * 100 + Number((d + '00').slice(0, 2)) * (a.startsWith('-') ? -1 : 1);
  }, 0);
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

export function formatMAD(amount: string): string {
  const [i, d] = amount.split('.');
  const grouped = i.replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
  return d === '00' || d === undefined ? `${grouped} DH` : `${grouped},${d} DH`;
}

// --- Rappels (§12.7) --------------------------------------------------------

/** Dates de rappel pour une fin de validité donnée. */
export function reminderDates(end: Date): Date[] {
  const before = RULES.REMINDER_OFFSETS_DAYS.map((d) => new Date(end.getTime() + d * DAY));
  const late = RULES.REMINDER_LATE_MONTHS.map((m) => addMonths(end, m));
  return [...before, ...late];
}

/** Cotisation payée « à temps » (points §11.2) : avant la fin de la période précédente. */
export function isOnTimeRenewal(paidAt: Date, previousEnd: Date | null): boolean {
  return previousEnd !== null && paidAt <= previousEnd;
}
