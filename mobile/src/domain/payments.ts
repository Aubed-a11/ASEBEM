/**
 * Paiements, reçus (§12.3 – §12.5).
 * L'initiation n'est jamais confondue avec la confirmation : seul le serveur passe un
 * paiement à « paid » (notification prestataire vérifiée, ou validation du trésorier).
 */
import type { PaymentMethod, PaymentStatus, ProductCode } from './types';

const TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  initiated: ['pending', 'paid', 'rejected'],
  pending: ['paid', 'rejected'],
  paid: ['refunded'],
  rejected: [],
  refunded: [],
};

export function canTransition(from: PaymentStatus, to: PaymentStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: PaymentStatus, to: PaymentStatus): void {
  if (!canTransition(from, to)) throw new Error(`Transition de paiement interdite : ${from} → ${to}`);
}

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  initiated: 'Initié',
  pending: 'En attente de validation',
  paid: 'Payé',
  rejected: 'Rejeté',
  refunded: 'Remboursé',
};

export interface MethodInfo {
  method: PaymentMethod;
  label: string;
  description: string;
  needsProof: boolean;
  redirect: boolean;
  /** Validation : automatique, trésorier national, ou double (ville + national). */
  validation: 'auto' | 'treasurer' | 'double';
}

export const PAYMENT_METHODS: MethodInfo[] = [
  {
    method: 'mobile_money',
    label: 'Mobile Money / portefeuille',
    description: 'Mobile Money (Bénin) ou portefeuille marocain, via le prestataire.',
    needsProof: false,
    redirect: true,
    validation: 'auto',
  },
  {
    method: 'card',
    label: 'Carte bancaire',
    description: 'Page sécurisée du prestataire. Aucune donnée de carte ne passe par l’ASEBEM.',
    needsProof: false,
    redirect: true,
    validation: 'auto',
  },
  {
    method: 'transfer',
    label: 'Virement bancaire',
    description: 'Faites le virement puis déposez le justificatif (photo ou PDF).',
    needsProof: true,
    redirect: false,
    validation: 'treasurer',
  },
  {
    method: 'cash',
    label: 'Espèces au bureau de ville',
    description: 'Le trésorier de votre ville enregistre le paiement ; validation au national.',
    needsProof: false,
    redirect: false,
    validation: 'double',
  },
];

/** Statut initial après l'initiation, selon le moyen. */
export function statusAfterInitiation(method: PaymentMethod): PaymentStatus {
  return method === 'transfer' || method === 'cash' ? 'pending' : 'initiated';
}

/** Numérotation continue et sans trou par année : REC-2027-000123 (§12.5). */
export function formatReceiptNumber(year: number, seq: number): string {
  return `REC-${year}-${String(seq).padStart(6, '0')}`;
}

/** Allocateur de numéros de reçus (côté serveur simulé). */
export class ReceiptSequence {
  private counters = new Map<number, number>();
  next(year: number): string {
    const n = (this.counters.get(year) ?? 0) + 1;
    this.counters.set(year, n);
    return formatReceiptNumber(year, n);
  }
}

/**
 * Idempotence des notifications prestataire (§12.4) : une même référence n'est traitée
 * qu'une fois.
 */
export class WebhookDeduplicator {
  private seen = new Set<string>();
  shouldProcess(provider: string, reference: string): boolean {
    const key = `${provider}:${reference}`;
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    return true;
  }
}

/** Un paiement initié pour plusieurs produits donne une ligne (et un reçu) par produit (§12). */
export function splitByProduct(products: ProductCode[]): ProductCode[] {
  const unique = Array.from(new Set(products));
  // L'adhésion passe toujours en premier : c'est elle qui attribue le matricule.
  return unique.sort((a, b) => (a === 'ADHESION' ? -1 : b === 'ADHESION' ? 1 : 0));
}

const ALLOWED_PROOF_MIME = ['image/jpeg', 'image/png', 'image/heic', 'application/pdf'];
export function isAllowedProof(mime: string, sizeBytes: number): { ok: boolean; reason?: string } {
  if (!ALLOWED_PROOF_MIME.includes(mime)) return { ok: false, reason: 'Format accepté : photo (JPEG, PNG, HEIC) ou PDF.' };
  if (sizeBytes > 10 * 1024 * 1024) return { ok: false, reason: 'Fichier trop lourd (10 Mo maximum).' };
  return { ok: true };
}
