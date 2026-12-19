/**
 * Modération et charte (§9, R6, R7).
 * Le client applique un pré-filtre pour prévenir l'auteur ; le serveur refait toujours
 * la vérification et reste seul juge.
 */
import { RULES } from './rules';
import type { ReportReason, RoleAssignment } from './types';

export interface BannedTerm {
  term: string;
  language: 'fr' | 'fon' | 'darija';
  action: 'block' | 'review';
}

/** Normalisation : minuscules, sans accents, leetspeak courant, lettres répétées réduites. */
export function normalizeForFilter(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[@4]/g, 'a')
    .replace(/3/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/0/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/(.)\1{2,}/g, '$1$1')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export type FilterResult =
  | { action: 'allow' }
  | { action: 'review'; terms: string[] }
  | { action: 'block'; terms: string[]; message: string };

export function filterContent(text: string, banned: BannedTerm[]): FilterResult {
  const norm = ` ${normalizeForFilter(text)} `;
  const hits = banned.filter((b) => {
    const t = normalizeForFilter(b.term);
    return t && norm.includes(` ${t} `);
  });
  const blocking = hits.filter((h) => h.action === 'block');
  if (blocking.length) {
    return {
      action: 'block',
      terms: blocking.map((h) => h.term),
      message: 'Ce message contient des termes contraires à la charte de respect. Reformulez-le pour l’envoyer.',
    };
  }
  if (hits.length) return { action: 'review', terms: hits.map((h) => h.term) };
  return { action: 'allow' };
}

/** Fenêtre glissante : 30 messages par minute et par membre (§9.2). */
export class SlidingWindowLimiter {
  private hits: number[] = [];
  constructor(private max: number, private windowMs: number) {}
  tryHit(now: number): { ok: boolean; retryAfterSec: number } {
    this.hits = this.hits.filter((t) => now - t < this.windowMs);
    if (this.hits.length >= this.max) {
      return { ok: false, retryAfterSec: Math.ceil((this.hits[0] + this.windowMs - now) / 1000) };
    }
    this.hits.push(now);
    return { ok: true, retryAfterSec: 0 };
  }
}

export const messageLimiter = () => new SlidingWindowLimiter(RULES.MESSAGES_PER_MINUTE, 60_000);

const URL_RE = /\bhttps?:\/\/\S+|\bwww\.\S+/gi;
export function countLinks(text: string): number {
  return (text.match(URL_RE) ?? []).length;
}

/** Comptes de moins de 7 jours : un lien par message maximum (§9.2). */
export function linkLimitDenial(text: string, accountCreatedAt: Date, now: Date): string | null {
  const ageDays = (now.getTime() - accountCreatedAt.getTime()) / 86_400_000;
  if (ageDays < RULES.NEW_ACCOUNT_LINK_LIMIT_DAYS && countLinks(text) > 1) {
    return 'Les comptes récents peuvent partager un lien par message.';
  }
  return null;
}

/** Détection de messages identiques envoyés à plusieurs canaux (fenêtre 10 min). */
export class DuplicateDetector {
  private recent: { hash: string; channelId: string; at: number }[] = [];
  isSpam(body: string, channelId: string, now: number): boolean {
    const hash = normalizeForFilter(body);
    if (hash.length < 20) return false;
    this.recent = this.recent.filter((r) => now - r.at < 10 * 60_000);
    const otherChannels = new Set(this.recent.filter((r) => r.hash === hash && r.channelId !== channelId).map((r) => r.channelId));
    this.recent.push({ hash, channelId, at: now });
    return otherChannels.size >= 2;
  }
}

// --- Signalements (§9.3) -----------------------------------------------------

export const REPORT_REASONS: { code: ReportReason; label: string }[] = [
  { code: 'insult', label: 'Insulte' },
  { code: 'threat', label: 'Menace' },
  { code: 'harassment', label: 'Harcèlement' },
  { code: 'defamation', label: 'Diffamation' },
  { code: 'sexual', label: 'Contenu sexuel' },
  { code: 'spam', label: 'Spam' },
  { code: 'misinformation', label: 'Fausse information' },
  { code: 'other', label: 'Autre' },
];

/** Gravité initiale (le tri par l'IA, s'il est activé, peut l'ajuster ; jamais de sanction auto). */
export function initialSeverity(reason: ReportReason): 1 | 2 | 3 {
  if (reason === 'threat') return 3;
  if (reason === 'harassment' || reason === 'sexual' || reason === 'defamation') return 2;
  return 1;
}

/** Menace = alerte immédiate (push + e-mail) au modérateur de garde et au président. */
export function triggersImmediateAlert(reason: ReportReason): boolean {
  return reason === 'threat';
}

/** Au-delà de 3 signalements distincts, le contenu est masqué en attendant la décision. */
export function shouldHide(distinctReporters: number): boolean {
  return distinctReporters >= RULES.REPORTS_BEFORE_HIDE;
}

// --- Sanctions (§9.5) --------------------------------------------------------

export interface SanctionLevelInfo {
  level: 1 | 2 | 3 | 4;
  label: string;
  durations: (number | null)[]; // heures ; null = définitif
  decidedBy: 'moderator' | 'moderator_national' | 'bureau';
}

export const SANCTION_LEVELS: SanctionLevelInfo[] = [
  { level: 1, label: 'Avertissement écrit', durations: [0], decidedBy: 'moderator' },
  { level: 2, label: 'Suspension d’écriture', durations: [24, 168], decidedBy: 'moderator' },
  { level: 3, label: 'Suspension 30 jours et retrait des canaux', durations: [720], decidedBy: 'moderator_national' },
  { level: 4, label: 'Radiation', durations: [null], decidedBy: 'bureau' },
];

export function maxSanctionLevel(roles: RoleAssignment[]): 0 | 2 | 3 | 4 {
  if (roles.some((r) => r.role === 'president')) return 4;
  if (roles.some((r) => r.role === 'moderator_national')) return 3;
  if (roles.some((r) => r.role === 'moderator_city')) return 2;
  return 0;
}

/** Un recours par décision, traité par une autre personne que l'auteur de la sanction. */
export function canAppeal(alreadyAppealed: boolean): boolean {
  return !alreadyAppealed;
}
export function canHandleAppeal(handlerId: string, sanctionAuthorId: string): boolean {
  return handlerId !== sanctionAuthorId;
}

/** Fin d'une suspension en cours. */
export function sanctionEndsAt(startsAt: Date, hours: number | null): Date | null {
  return hours === null ? null : new Date(startsAt.getTime() + hours * 3600_000);
}

export function isSanctionActive(endsAt: string | null, level: number, now: Date): boolean {
  if (level === 1) return false; // avertissement : aucun blocage
  if (endsAt === null) return true;
  return new Date(endsAt) > now;
}
