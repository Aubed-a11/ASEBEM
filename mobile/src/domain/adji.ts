/**
 * Moteur de l'Adji (awalé béninois) — §11.1.
 * Le serveur fait autorité (états et coups calculés côté serveur) ; ce moteur sert au
 * backend simulé, à l'aperçu des coups légaux et aux tests.
 *
 * Plateau : 12 cases, 4 graines chacune. Joueur 0 = cases 0–5 (de gauche à droite),
 * joueur 1 = cases 6–11. Semis dans le sens inverse des aiguilles (case + 1).
 * Règles retenues :
 *  - Une case de 12 graines ou plus saute sa case de départ.
 *  - Prise : si la dernière graine tombe chez l'adversaire et y forme 2 ou 3, on prend,
 *    puis on remonte tant que les cases précédentes adverses font 2 ou 3.
 *  - Grand chelem interdit : un coup qui prendrait toutes les graines adverses ne prend rien.
 *  - Il faut nourrir un adversaire affamé si c'est possible ; sinon la partie s'arrête et
 *    le joueur ramasse les graines de son camp.
 *  - Victoire à 25 graines ; égalité à 24–24.
 */

export type Player = 0 | 1;

export interface AdjiState {
  board: number[]; // 12 cases
  scores: [number, number];
  toMove: Player;
  finished: boolean;
  winner: Player | null | 'draw';
  moveCount: number;
}

export const SEEDS_PER_PIT = 4;
export const WIN_SCORE = 25;

export function initialState(first: Player = 0): AdjiState {
  return {
    board: Array(12).fill(SEEDS_PER_PIT),
    scores: [0, 0],
    toMove: first,
    finished: false,
    winner: null,
    moveCount: 0,
  };
}

export const ownPits = (p: Player) => (p === 0 ? [0, 1, 2, 3, 4, 5] : [6, 7, 8, 9, 10, 11]);
export const isOwnPit = (p: Player, i: number) => (p === 0 ? i < 6 : i >= 6);
const seedsOf = (board: number[], p: Player) => ownPits(p).reduce((s, i) => s + board[i], 0);

interface SowResult {
  board: number[];
  captured: number;
}

function sowAndCapture(board: number[], pit: number, player: Player): SowResult {
  const b = [...board];
  let seeds = b[pit];
  b[pit] = 0;
  let i = pit;
  while (seeds > 0) {
    i = (i + 1) % 12;
    if (i === pit) continue; // on saute la case de départ
    b[i]++;
    seeds--;
  }
  // Prise
  const opp: Player = player === 0 ? 1 : 0;
  let captured = 0;
  const after = [...b];
  let j = i;
  while (isOwnPit(opp, j) && (after[j] === 2 || after[j] === 3)) {
    captured += after[j];
    after[j] = 0;
    j = (j + 11) % 12;
  }
  if (captured > 0 && seedsOf(after, opp) === 0) {
    // Grand chelem : aucune prise
    return { board: b, captured: 0 };
  }
  return { board: after, captured };
}

export function legalMoves(state: AdjiState): number[] {
  if (state.finished) return [];
  const p = state.toMove;
  const opp: Player = p === 0 ? 1 : 0;
  const candidates = ownPits(p).filter((i) => state.board[i] > 0);
  if (seedsOf(state.board, opp) > 0) return candidates;
  // Adversaire affamé : seuls les coups qui le nourrissent sont permis
  return candidates.filter((i) => seedsOf(sowAndCapture(state.board, i, p).board, opp) > 0);
}

export function applyMove(state: AdjiState, pit: number): AdjiState {
  const moves = legalMoves(state);
  if (!moves.includes(pit)) throw new Error('Coup illégal');
  const p = state.toMove;
  const { board, captured } = sowAndCapture(state.board, pit, p);
  const scores: [number, number] = [...state.scores] as [number, number];
  scores[p] += captured;
  let next: AdjiState = {
    board,
    scores,
    toMove: p === 0 ? 1 : 0,
    finished: false,
    winner: null,
    moveCount: state.moveCount + 1,
  };
  next = resolveEnd(next);
  return next;
}

function resolveEnd(s: AdjiState): AdjiState {
  const [a, b] = s.scores;
  if (a >= WIN_SCORE || b >= WIN_SCORE) return { ...s, finished: true, winner: a > b ? 0 : 1 };
  if (legalMoves(s).length === 0) {
    // Le joueur au trait ne peut pas jouer (ou ne peut pas nourrir) : chacun ramasse son camp.
    const scores: [number, number] = [s.scores[0] + seedsOf(s.board, 0), s.scores[1] + seedsOf(s.board, 1)];
    const winner = scores[0] === scores[1] ? 'draw' : scores[0] > scores[1] ? 0 : 1;
    return { ...s, board: Array(12).fill(0), scores, finished: true, winner };
  }
  // Partie bloquée (peu de graines qui tournent) : limite de 200 coups.
  if (s.moveCount >= 200) {
    const scores: [number, number] = [s.scores[0] + seedsOf(s.board, 0), s.scores[1] + seedsOf(s.board, 1)];
    const winner = scores[0] === scores[1] ? 'draw' : scores[0] > scores[1] ? 0 : 1;
    return { ...s, board: Array(12).fill(0), scores, finished: true, winner };
  }
  return s;
}

/** Adversaire simulé (backend de démo) : prend le coup qui capture le plus, sinon le premier. */
export function greedyMove(state: AdjiState): number {
  const moves = legalMoves(state);
  let best = moves[0];
  let bestGain = -1;
  for (const m of moves) {
    const gain = sowAndCapture(state.board, m, state.toMove).captured;
    if (gain > bestGain) {
      bestGain = gain;
      best = m;
    }
  }
  return best;
}

export function checksum(s: AdjiState): number {
  return s.board.reduce((x, y) => x + y, 0) + s.scores[0] + s.scores[1];
}
