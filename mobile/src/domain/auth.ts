/**
 * Authentification par matricule (R1, §7).
 */
import { RULES } from './rules';

export const MATRICULE_PREFIX = 'ASEBEM-';
const MATRICULE_RE = /^ASEBEM-(\d{4})-(\d{4})$/;

/**
 * Saisie tolérante : casse et espaces ignorés, préfixe facultatif.
 * "asebem 2026 0142", "2026-0142", "20260142" → "ASEBEM-2026-0142".
 * Retourne null si la saisie ne peut pas devenir un matricule valide.
 */
export function normalizeMatricule(input: string): string | null {
  const compact = input.toUpperCase().replace(/[\s_.]/g, '').replace(/^ASEBEM-?/, '');
  const digits = compact.replace(/-/g, '');
  if (!/^\d{8}$/.test(digits)) return null;
  const m = `${MATRICULE_PREFIX}${digits.slice(0, 4)}-${digits.slice(4)}`;
  return isValidMatricule(m) ? m : null;
}

export function isValidMatricule(m: string): boolean {
  const match = MATRICULE_RE.exec(m);
  if (!match) return false;
  const year = Number(match[1]);
  const seq = Number(match[2]);
  return year >= 2000 && year <= 2100 && seq >= 1;
}

/** Formate un matricule : année de première adhésion + numéro séquentiel sur 4 chiffres. */
export function formatMatricule(year: number, sequence: number): string {
  if (sequence < 1 || sequence > 9999) throw new Error('Séquence de matricule hors plage');
  return `${MATRICULE_PREFIX}${year}-${String(sequence).padStart(4, '0')}`;
}

/** Masque d'e-mail affiché à l'activation : aicha@gmail.com → ai***@gmail.com */
export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  return `${local.slice(0, 2)}***@${domain}`;
}

// --- Mot de passe ---------------------------------------------------------

/** Extrait de liste de mots de passe courants (le serveur utilise une liste complète). */
const COMMON_PASSWORDS = new Set([
  '1234567890', '0123456789', 'azertyuiop', 'qwertyuiop', 'motdepasse', 'password12',
  'password123', 'asebem2026', 'asebem2027', 'benin12345', 'maroc12345', 'iloveyou12',
  'azerty1234', 'abcdefghij', '1111111111', 'aaaaaaaaaa',
]);

export interface PasswordCheck {
  ok: boolean;
  errors: string[];
}

export function checkPassword(pwd: string, ctx?: { matricule?: string | null; email?: string }): PasswordCheck {
  const errors: string[] = [];
  if (pwd.length < RULES.PASSWORD_MIN_LENGTH) {
    errors.push(`Au moins ${RULES.PASSWORD_MIN_LENGTH} caractères.`);
  }
  if (COMMON_PASSWORDS.has(pwd.toLowerCase())) {
    errors.push('Ce mot de passe est trop courant.');
  }
  if (/^(.)\1+$/.test(pwd)) errors.push('Évitez un seul caractère répété.');
  const lower = pwd.toLowerCase();
  if (ctx?.matricule) {
    const digits = ctx.matricule.replace(/\D/g, ''); // "20260142"
    const seq = digits.slice(4); // "0142"
    const pwdDigits = pwd.replace(/\D/g, '');
    if (pwdDigits.includes(digits) || lower.includes(ctx.matricule.toLowerCase()) || (seq.length === 4 && pwdDigits.includes(digits.slice(0, 4) + seq))) {
      errors.push('Le mot de passe ne doit pas contenir votre matricule.');
    }
  }
  if (ctx?.email) {
    const local = ctx.email.split('@')[0].toLowerCase();
    if (local.length >= 4 && lower.includes(local)) errors.push('Le mot de passe ne doit pas contenir votre e-mail.');
  }
  return { ok: errors.length === 0, errors };
}

export function isValidCode(code: string): boolean {
  return new RegExp(`^\\d{${RULES.CODE_LENGTH}}$`).test(code);
}

// --- Blocage progressif ---------------------------------------------------

/**
 * 5 échecs → 15 min de blocage, puis doublement à chaque nouvelle série (§7).
 * `failures` = nombre total d'échecs consécutifs depuis la dernière connexion réussie.
 * Retourne la durée de blocage en minutes (0 si pas de blocage).
 */
export function lockoutMinutes(failures: number): number {
  if (failures < RULES.LOGIN_MAX_FAILURES) return 0;
  const series = Math.floor(failures / RULES.LOGIN_MAX_FAILURES); // 1, 2, 3…
  if (failures % RULES.LOGIN_MAX_FAILURES !== 0) return 0; // le blocage ne tombe qu'à la fin d'une série
  return RULES.LOGIN_LOCK_MINUTES * 2 ** (series - 1);
}

/** Message identique que le matricule existe ou non (§7). */
export const LOGIN_ERROR_MESSAGE = 'Matricule ou mot de passe incorrect.';

// --- Charte (R7) ----------------------------------------------------------

export function mustAcceptCharter(acceptedVersion: number | null, currentVersion: number): boolean {
  return acceptedVersion === null || acceptedVersion < currentVersion;
}

// --- Jetons ---------------------------------------------------------------

/** Décode la charge utile d'un JWT (sans vérifier la signature : c'est le rôle du serveur). */
export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    // atob est disponible dans Hermes (React Native ≥ 0.74) et dans Node ≥ 16.
    const json = decodeURIComponent(
      Array.from(atob(padded))
        .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
        .join(''),
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** Vrai si le jeton expire dans moins de `marginSec` secondes (rafraîchissement anticipé). */
export function isTokenExpiring(token: string, now: number, marginSec = 60): boolean {
  const payload = decodeJwtPayload(token);
  const exp = typeof payload?.exp === 'number' ? payload.exp : 0;
  return exp * 1000 - now < marginSec * 1000;
}
