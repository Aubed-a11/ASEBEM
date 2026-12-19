/**
 * Carte membre numérique (§12.6).
 * Le QR contient un jeton opaque signé par le serveur, jamais de données personnelles.
 * - En ligne : renouvelé toutes les 60 s tant que l'écran est ouvert.
 * - Hors ligne : un jeton valable 24 h est conservé dans le coffre sécurisé.
 * Le QR de contact est distinct et ne donne aucune information de statut.
 */
import { RULES } from './rules';
import type { MemberCard, MemberStatus } from './types';

export interface QrToken {
  token: string; // opaque, ex. "c1.eyJ...sig"
  issuedAt: number; // ms
  expiresAt: number; // ms
  offline: boolean;
}

export function isQrUsable(qr: QrToken | null, now: number): boolean {
  return !!qr && now < qr.expiresAt;
}

/** Secondes restantes avant rotation (pour l'anneau de progression à l'écran). */
export function secondsBeforeRotation(qr: QrToken, now: number): number {
  return Math.max(0, Math.ceil((qr.expiresAt - now) / 1000));
}

/** Choisit le jeton à afficher : le jeton en ligne s'il est valide, sinon le jeton hors ligne. */
export function pickQr(online: QrToken | null, offline: QrToken | null, now: number): QrToken | null {
  if (isQrUsable(online, now)) return online;
  if (isQrUsable(offline, now)) return offline;
  return null;
}

/** Faut-il demander un nouveau jeton hors ligne ? (renouvelé quand il reste moins de 6 h) */
export function shouldRefreshOffline(offline: QrToken | null, now: number): boolean {
  if (!offline) return true;
  return offline.expiresAt - now < 6 * 3600_000;
}

export const ONLINE_QR_TTL_MS = RULES.QR_ROTATION_SECONDS * 1000;
export const OFFLINE_QR_TTL_MS = RULES.QR_OFFLINE_HOURS * 3600_000;

/** Ce que voit un vérificateur après scan : nom, photo, statut, validité — rien d'autre. */
export interface VerificationResult {
  valid: boolean;
  fullName?: string;
  photoUrl?: string | null;
  status?: MemberStatus;
  validUntil?: string | null;
  reason?: 'expired_token' | 'revoked' | 'unknown' | 'not_member';
}

export function cardIsValid(card: MemberCard, now: Date): boolean {
  if (card.revokedAt) return false;
  if (card.status !== 'up_to_date') return false;
  return !!card.validUntil && new Date(card.validUntil) >= now;
}

/** Contenu du QR de contact : un lien profond, sans statut. */
export function contactQrPayload(matricule: string): string {
  return `asebem://contact/${encodeURIComponent(matricule)}`;
}

export function parseContactQr(data: string): string | null {
  const m = /^asebem:\/\/contact\/([^/?#]+)$/.exec(data.trim());
  return m ? decodeURIComponent(m[1]) : null;
}
