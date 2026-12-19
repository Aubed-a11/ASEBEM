/**
 * IA (§10), notifications (§13), demandes de service (R9), urgences (R4), temps (§5).
 */
import { RULES } from './rules';
import type { RoleAssignment, ServiceRequest } from './types';
import { isBureauRole } from './social';

// --- Assistant IA -----------------------------------------------------------

export function aiDailyQuota(roles: RoleAssignment[]): number {
  return isBureauRole(roles) ? RULES.AI_DAILY_QUOTA_BUREAU : RULES.AI_DAILY_QUOTA_MEMBER;
}

export function aiRemaining(roles: RoleAssignment[], usedToday: number): number {
  return Math.max(0, aiDailyQuota(roles) - usedToday);
}

/**
 * Détection de détresse (§10.3) : l'assistant oriente vers la cellule d'écoute et les
 * numéros d'urgence ; il ne fait jamais office d'écoute. Détection côté client pour
 * afficher immédiatement le bandeau ; le serveur applique sa propre détection.
 */
const DISTRESS_PATTERNS = [
  /\bsuicid/i, /\bme tuer\b/i, /\ben finir\b/i, /\bplus envie de vivre\b/i, /\bje (?:veux|vais) mourir\b/i,
  /\bdétresse\b/i, /\bje n['’]en peux plus\b/i, /\bje craque\b/i, /\bharcel/i, /\bagress/i, /\bviol/i,
  /\bdanger\b/i, /\bmenac/i,
];
export function looksLikeDistress(text: string): boolean {
  return DISTRESS_PATTERNS.some((re) => re.test(text));
}

/** Retire matricule, e-mail et téléphone avant envoi au fournisseur (§10.3). */
export function scrubPersonalData(text: string): string {
  return text
    .replace(/ASEBEM-\d{4}-\d{4}/gi, '[matricule]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[e-mail]')
    .replace(/(?:\+|00)?\d[\d\s.-]{7,}\d/g, '[téléphone]');
}

export const AI_SUGGESTIONS = [
  'Comment renouveler mon titre de séjour ?',
  'Quelles pièces pour l’inscription à l’AMCI ?',
  'Comment payer ma cotisation ?',
  'Où trouver un logement étudiant à Rabat ?',
  'À quoi sert ma carte membre ?',
];

// --- Notifications ----------------------------------------------------------

/** Heures calmes 23 h – 7 h (heure du Maroc), sauf alertes. */
export function isQuietHour(date: Date, timeZone: string = RULES.TIMEZONE): boolean {
  const hour = Number(
    new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', hour12: false, timeZone }).format(date).replace(/\D/g, ''),
  );
  const { start, end } = RULES.QUIET_HOURS;
  return hour >= start || hour < end;
}

export function shouldPushNow(type: string, date: Date): boolean {
  return type === 'alert' || !isQuietHour(date);
}

/** Regroupement : un push par conversation toutes les 5 minutes au maximum. */
export function shouldGroupPush(lastPushAt: number | null, now: number): boolean {
  return lastPushAt !== null && now - lastPushAt < RULES.PUSH_GROUPING_MINUTES * 60_000;
}

// --- Demandes de service (R9) ---------------------------------------------

export const SERVICES: { code: ServiceRequest['service']; label: string; requiresValidCard: boolean }[] = [
  { code: 'amci', label: 'AMCI', requiresValidCard: true },
  { code: 'embassy', label: 'Ambassade du Bénin', requiresValidCard: true },
  { code: 'schooling', label: 'Scolarité', requiresValidCard: true },
  { code: 'certificate', label: 'Attestation ASEBEM', requiresValidCard: true },
  { code: 'newcomer', label: 'Accueil d’un nouvel arrivant', requiresValidCard: true },
  { code: 'other', label: 'Autre demande', requiresValidCard: true },
];

export function serviceDueAt(createdAt: Date): Date {
  return new Date(createdAt.getTime() + RULES.SERVICE_RESPONSE_HOURS * 3600_000);
}

export function isOverdue(req: ServiceRequest, now: Date): boolean {
  return (req.status === 'open' || req.status === 'in_progress') && new Date(req.dueAt) < now;
}

export const SERVICE_STATUS_LABEL: Record<ServiceRequest['status'], string> = {
  open: 'Envoyée',
  in_progress: 'En cours de traitement',
  answered: 'Réponse reçue',
  closed: 'Clôturée',
};

// --- Urgences (R4 / D-02) --------------------------------------------------

/** Numéros d'urgence au Maroc, toujours visibles, quel que soit l'état du membre. */
export const EMERGENCY_NUMBERS = [
  { label: 'Police', number: '19' },
  { label: 'Gendarmerie royale', number: '177' },
  { label: 'Pompiers / ambulance', number: '15' },
  { label: 'SAMU (depuis un mobile)', number: '141' },
];

// --- Temps ------------------------------------------------------------------

/** Affichage en heure du Maroc (stockage en UTC côté serveur). */
export function formatLocal(iso: string, opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' }): string {
  return new Intl.DateTimeFormat('fr-FR', { ...opts, timeZone: RULES.TIMEZONE }).format(new Date(iso));
}

export function relativeTime(iso: string, now: number = Date.now()): string {
  const diff = Math.round((now - new Date(iso).getTime()) / 1000);
  if (diff < 60) return 'à l’instant';
  if (diff < 3600) return `il y a ${Math.floor(diff / 60)} min`;
  if (diff < 86_400) return `il y a ${Math.floor(diff / 3600)} h`;
  if (diff < 7 * 86_400) return `il y a ${Math.floor(diff / 86_400)} j`;
  return formatLocal(iso, { day: 'numeric', month: 'short' });
}
