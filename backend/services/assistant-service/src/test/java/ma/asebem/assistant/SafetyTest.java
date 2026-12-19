package ma.asebem.assistant;

import static org.assertj.core.api.Assertions.assertThat;

import ma.asebem.assistant.domain.Safety;
import org.junit.jupiter.api.Test;

class SafetyTest {
    @Test void distressDetection() {
        assertThat(Safety.distress("je n’en peux plus")).isTrue();
        assertThat(Safety.distress("comment payer ma cotisation")).isFalse();
    }

    @Test void personalDataNeverSent() {
        assertThat(Safety.scrub("Je suis ASEBEM-2026-0142, a@b.ma, +212 6 12 34 56 78")).isEqualTo("Je suis [matricule], [e-mail], [téléphone]");
    }

    @Test void quotas() {
        assertThat(Safety.dailyQuota(false)).isEqualTo(30);
        assertThat(Safety.dailyQuota(true)).isEqualTo(100);
    }
}
