package ma.asebem.games;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import ma.asebem.games.domain.AdjiEngine;
import ma.asebem.games.domain.Scoring;
import org.junit.jupiter.api.Test;

class GamesDomainTest {
    @Test void adjiConservesSeedsAndEnds() {
        var s = AdjiEngine.initial(0);
        int guard = 0;
        while (!s.finished() && guard++ < 500) {
            s = AdjiEngine.play(s, AdjiEngine.greedy(s));
            assertThat(AdjiEngine.checksum(s)).isEqualTo(48);
        }
        assertThat(s.finished()).isTrue();
    }

    @Test void adjiCaptureAndGrandSlam() {
        var capture = new AdjiEngine.State(new int[]{0, 0, 0, 0, 0, 2, 1, 2, 4, 4, 4, 4}, new int[]{0, 0}, 0, false, null, 0);
        assertThat(AdjiEngine.play(capture, 5).scores()[0]).isEqualTo(5);
        var slam = new AdjiEngine.State(new int[]{4, 4, 4, 4, 0, 1, 1, 0, 0, 0, 0, 0}, new int[]{0, 0}, 0, false, null, 0);
        assertThat(AdjiEngine.play(slam, 5).scores()[0]).isZero();
        assertThatThrownBy(() -> AdjiEngine.play(AdjiEngine.initial(0), 7)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test void scoring() {
        assertThat(Scoring.quiz(7)).isEqualTo(35);
        assertThat(Scoring.quiz(10)).isEqualTo(100);
        assertThat(Scoring.adji("win", 3)).isZero();
        assertThat(Scoring.prediction(2, 1, 2, 1)).isEqualTo(30);
        assertThat(Scoring.prediction(3, 0, 2, 1)).isEqualTo(10);
        var cup = Scoring.cityCup(List.of(new Scoring.CityTally("r", "Rabat", 10000, 400), new Scoring.CityTally("o", "Oujda", 3000, 60)));
        assertThat(cup.get(0).city()).isEqualTo("Oujda");
    }
}
