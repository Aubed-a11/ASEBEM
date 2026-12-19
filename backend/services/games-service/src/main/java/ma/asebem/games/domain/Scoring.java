package ma.asebem.games.domain;

import java.util.Comparator;
import java.util.List;
import java.util.stream.IntStream;

/** Points des jeux et Coupe des villes (§11). Aucun point pour le nombre de messages. */
public final class Scoring {
    public static final int QUIZ_QUESTIONS = 10;
    public static final int QUIZ_SECONDS = 20;

    private Scoring() {}

    public static int quiz(int correct) {
        return correct * 5 + (correct == QUIZ_QUESTIONS ? 50 : 0);
    }

    public static boolean inTime(long elapsedMs) {
        return elapsedMs <= QUIZ_SECONDS * 1000L;
    }

    /** Plafond anti-triche : 3 parties par jour entre deux mêmes joueurs. */
    public static int adji(String result, int gamesTodayWithSameOpponent) {
        if (gamesTodayWithSameOpponent >= 3) return 0;
        return switch (result) {
            case "win" -> 20;
            case "loss", "draw" -> 5;
            default -> 0;
        };
    }

    public static int prediction(int ph, int pa, int ah, int aa) {
        if (ph == ah && pa == aa) return 30;
        return Integer.signum(ph - pa) == Integer.signum(ah - aa) ? 10 : 0;
    }

    public record CityTally(String sectionId, String city, long rawPoints, long upToDateMembers) {}
    public record CityRank(String sectionId, String city, long rawPoints, double normalized, int rank) {}

    /** Total de la saison divisé par les membres à jour, pour ne pas favoriser les grandes villes. */
    public static List<CityRank> cityCup(List<CityTally> tallies) {
        List<CityTally> sorted = tallies.stream()
            .sorted(Comparator.comparingDouble((CityTally t) -> -norm(t)).thenComparingLong(t -> -t.rawPoints()))
            .toList();
        return IntStream.range(0, sorted.size())
            .mapToObj(i -> new CityRank(sorted.get(i).sectionId(), sorted.get(i).city(), sorted.get(i).rawPoints(), norm(sorted.get(i)), i + 1))
            .toList();
    }

    private static double norm(CityTally t) {
        return t.upToDateMembers() == 0 ? 0 : Math.round(t.rawPoints() * 10.0 / t.upToDateMembers()) / 10.0;
    }
}
