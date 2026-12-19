/**
 * Jeux, points, badges, classements (§11).
 * Aucun point pour le nombre de messages publiés.
 */
import { RULES } from './rules';

export function quizPoints(correct: number): number {
  const base = correct * RULES.QUIZ_POINTS_PER_CORRECT;
  return correct === RULES.QUIZ_QUESTIONS ? base + RULES.QUIZ_PERFECT_BONUS : base;
}

/** Une réponse hors délai (20 s) compte comme fausse. */
export function isAnswerInTime(elapsedMs: number): boolean {
  return elapsedMs <= RULES.QUIZ_SECONDS_PER_QUESTION * 1000;
}

export function adjiPoints(result: 'win' | 'loss' | 'draw' | 'abandoned', gamesTodayWithSameOpponent: number): number {
  // Anti-triche : points plafonnés à 3 parties par jour entre deux mêmes joueurs (§11.4).
  if (gamesTodayWithSameOpponent >= RULES.ADJI_SAME_PAIR_DAILY_CAP) return 0;
  if (result === 'abandoned') return 0;
  return result === 'win' ? RULES.ADJI_WIN_POINTS : RULES.ADJI_FINISHED_POINTS;
}

export interface Score {
  home: number;
  away: number;
}

/** Pronostic : 30 pour le score exact, 10 pour le bon vainqueur (ou le bon nul). */
export function predictionPoints(pred: Score, actual: Score): number {
  if (pred.home === actual.home && pred.away === actual.away) return RULES.PRONO_EXACT_POINTS;
  const sign = (s: Score) => Math.sign(s.home - s.away);
  return sign(pred) === sign(actual) ? RULES.PRONO_WINNER_POINTS : 0;
}

/** Fermé au coup d'envoi. */
export function predictionOpen(kickoff: Date, now: Date): boolean {
  return now < kickoff;
}

export interface CityTally {
  sectionId: string;
  city: string;
  rawPoints: number;
  upToDateMembers: number;
}

export interface CityRank extends CityTally {
  normalized: number; // points par membre à jour
  rank: number;
}

/** Coupe des villes : total de la saison / membres à jour ; le total brut reste affiché. */
export function cityCup(tallies: CityTally[]): CityRank[] {
  return tallies
    .map((t) => ({ ...t, normalized: t.upToDateMembers > 0 ? Math.round((t.rawPoints / t.upToDateMembers) * 10) / 10 : 0 }))
    .sort((a, b) => b.normalized - a.normalized || b.rawPoints - a.rawPoints)
    .map((t, i) => ({ ...t, rank: i + 1 }));
}

/** Nom affiché dans un classement (le membre peut le masquer sans perdre ses points). */
export function leaderboardName(fullName: string, city: string, hidden: boolean): string {
  return hidden ? `Membre de ${city}` : fullName;
}

/** Saison mensuelle : identifiant AAAA-MM et bornes. */
export function seasonOf(date: Date): { id: string; start: Date; end: Date } {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth();
  return {
    id: `${y}-${String(m + 1).padStart(2, '0')}`,
    start: new Date(Date.UTC(y, m, 1)),
    end: new Date(Date.UTC(y, m + 1, 1) - 1),
  };
}

export type ActivityReason = 'event_attendance' | 'on_time_fee' | 'sponsorship' | 'profile_complete';

export interface LedgerEntry {
  reason: ActivityReason | 'quiz' | 'adji' | 'prediction' | 'challenge' | 'adjustment';
  points: number;
  sourceId?: string;
  at: string;
}

/** Points d'activité avec leurs limites (§11.2). Retourne 0 si la limite est atteinte. */
export function activityPoints(reason: ActivityReason, ledger: LedgerEntry[], sourceId: string | undefined, now: Date): number {
  const year = now.getUTCFullYear();
  const sameYear = ledger.filter((e) => e.reason === reason && new Date(e.at).getUTCFullYear() === year);
  switch (reason) {
    case 'event_attendance':
      return ledger.some((e) => e.reason === reason && e.sourceId === sourceId) ? 0 : RULES.POINTS_EVENT_ATTENDANCE;
    case 'on_time_fee':
      return sameYear.length ? 0 : RULES.POINTS_ON_TIME_FEE;
    case 'sponsorship':
      return sameYear.length >= RULES.SPONSORSHIP_YEARLY_CAP ? 0 : RULES.POINTS_SPONSORSHIP;
    case 'profile_complete':
      return ledger.some((e) => e.reason === reason) ? 0 : RULES.POINTS_PROFILE_COMPLETE;
  }
}

export function totalPoints(ledger: LedgerEntry[], season?: { start: Date; end: Date }): number {
  return ledger
    .filter((e) => !season || (new Date(e.at) >= season.start && new Date(e.at) <= season.end))
    .reduce((s, e) => s + e.points, 0);
}

export const BADGES: Record<string, { name: string; description: string }> = {
  quiz_champion: { name: 'Champion du quiz', description: '10/10 au quiz du jour' },
  triduum_volunteer: { name: 'Bénévole Triduum', description: 'Bénévole lors du Triduum' },
  helping_hand: { name: 'Main Solidaire', description: 'A aidé un nouvel arrivant' },
  pioneer: { name: 'Pionnier', description: 'Parmi les 100 premiers inscrits' },
  sponsor: { name: 'Parrain', description: 'A parrainé un nouveau membre' },
  supporter: { name: 'Supporter', description: 'Pronostics de la Football Cup' },
  city_ambassador: { name: 'Ambassadeur de ville', description: 'Attribué par le Bureau' },
};

/** Profil complété : critères pour les 20 points. */
export function isProfileComplete(m: { photoUrl?: string | null; school: string; field: string; phone: string; city: string }): boolean {
  return !!(m.photoUrl && m.school && m.field && m.phone && m.city);
}
