package ma.asebem.notification;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.Map;
import ma.asebem.notification.application.EventRouter;
import ma.asebem.notification.application.Templates;
import ma.asebem.notification.domain.Notification;
import ma.asebem.notification.domain.QuietHours;
import org.junit.jupiter.api.Test;

class NotificationTest {
    @Test void quietHoursInMoroccoTime() {
        assertThat(QuietHours.isQuiet(Instant.parse("2027-01-15T23:30:00Z"))).isTrue();
        assertThat(QuietHours.isQuiet(Instant.parse("2027-01-15T12:00:00Z"))).isFalse();
        assertThat(QuietHours.canPushNow(true, Instant.parse("2027-01-15T23:30:00Z"))).isTrue();
    }

    @Test void routing() {
        EventRouter router = new EventRouter(null, null, "president@asebem.ma");
        assertThat(router.route("ThreatAlert", Map.of())).extracting(Notification::alert).containsOnly(true);
        assertThat(router.route("MembershipReminder", Map.of("email", "a@b.ma", "userId", "u"))).hasSize(2);
        assertThat(router.route("Unknown", Map.of())).isEmpty();
    }

    @Test void templatesHaveNoLongDash() {
        for (String t : new String[]{"code.activation", "matricule", "reminder", "lock", "threat"}) {
            assertThat(Templates.subject(t) + Templates.body(t, Map.of("code", "123456", "firstName", "A", "matricule", "M", "validUntil", "x"))).doesNotContain("—");
        }
    }
}
