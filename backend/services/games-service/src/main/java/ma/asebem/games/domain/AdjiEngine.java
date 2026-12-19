package ma.asebem.games.domain;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Moteur de l'Adji (awalé béninois). L'état et la validité des coups sont calculés
 * uniquement côté serveur (§11.1). Objet immuable : chaque coup produit un nouvel état.
 */
public final class AdjiEngine {
    public static final int WIN = 25;
    public static final int MAX_MOVES = 200;

    public record State(int[] board, int[] scores, int toMove, boolean finished, Integer winner, int moveCount) {
        public State {
            board = board.clone();
            scores = scores.clone();
        }
        public int seedsOf(int player) {
            int s = 0;
            for (int i = player * 6; i < player * 6 + 6; i++) s += board[i];
            return s;
        }
    }

    private AdjiEngine() {}

    public static State initial(int first) {
        int[] b = new int[12];
        Arrays.fill(b, 4);
        return new State(b, new int[]{0, 0}, first, false, null, 0);
    }

    private static boolean own(int player, int pit) {
        return player == 0 ? pit < 6 : pit >= 6;
    }

    private record Sow(int[] board, int captured) {}

    private static Sow sow(int[] board, int pit, int player) {
        int[] b = board.clone();
        int seeds = b[pit];
        b[pit] = 0;
        int i = pit;
        while (seeds > 0) {
            i = (i + 1) % 12;
            if (i == pit) continue; // 12 graines ou plus : on saute la case de départ
            b[i]++;
            seeds--;
        }
        int opp = 1 - player;
        int[] after = b.clone();
        int captured = 0;
        int j = i;
        while (own(opp, j) && (after[j] == 2 || after[j] == 3)) {
            captured += after[j];
            after[j] = 0;
            j = (j + 11) % 12;
        }
        int oppLeft = 0;
        for (int k = opp * 6; k < opp * 6 + 6; k++) oppLeft += after[k];
        if (captured > 0 && oppLeft == 0) return new Sow(b, 0); // grand chelem interdit
        return new Sow(after, captured);
    }

    public static List<Integer> legalMoves(State s) {
        List<Integer> moves = new ArrayList<>();
        if (s.finished()) return moves;
        int p = s.toMove();
        int opp = 1 - p;
        boolean starving = s.seedsOf(opp) == 0;
        for (int i = p * 6; i < p * 6 + 6; i++) {
            if (s.board()[i] == 0) continue;
            if (starving) {
                int[] nb = sow(s.board(), i, p).board();
                int fed = 0;
                for (int k = opp * 6; k < opp * 6 + 6; k++) fed += nb[k];
                if (fed == 0) continue; // il faut nourrir l'adversaire
            }
            moves.add(i);
        }
        return moves;
    }

    public static State play(State s, int pit) {
        if (!legalMoves(s).contains(pit)) throw new IllegalArgumentException("Coup illégal");
        Sow r = sow(s.board(), pit, s.toMove());
        int[] scores = s.scores().clone();
        scores[s.toMove()] += r.captured();
        return resolve(new State(r.board(), scores, 1 - s.toMove(), false, null, s.moveCount() + 1));
    }

    private static State resolve(State s) {
        int[] sc = s.scores();
        if (sc[0] >= WIN || sc[1] >= WIN) return new State(s.board(), sc, s.toMove(), true, sc[0] > sc[1] ? 0 : 1, s.moveCount());
        if (legalMoves(s).isEmpty() || s.moveCount() >= MAX_MOVES) {
            int[] fin = {sc[0] + s.seedsOf(0), sc[1] + s.seedsOf(1)};
            Integer winner = fin[0] == fin[1] ? -1 : fin[0] > fin[1] ? 0 : 1;
            return new State(new int[12], fin, s.toMove(), true, winner, s.moveCount());
        }
        return s;
    }

    /** Adversaire automatique : coup qui capture le plus. */
    public static int greedy(State s) {
        int best = -1, gain = -1;
        for (int m : legalMoves(s)) {
            int g = sow(s.board(), m, s.toMove()).captured();
            if (g > gain) { gain = g; best = m; }
        }
        return best;
    }

    public static int checksum(State s) {
        int t = s.scores()[0] + s.scores()[1];
        for (int v : s.board()) t += v;
        return t;
    }
}
