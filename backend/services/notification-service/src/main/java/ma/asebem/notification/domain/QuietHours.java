package ma.asebem.notification.domain;

import java.time.Instant;
import java.time.ZoneId;

/** Heures calmes de 23 h à 7 h, heure du Maroc, sauf alertes (§13). */
public final class QuietHours {
    public static final ZoneId MOROCCO = ZoneId.of("Africa/Casablanca");

    private QuietHours() {}

    public static boolean isQuiet(Instant at) {
        int h = at.atZone(MOROCCO).getHour();
        return h >= 23 || h < 7;
    }

    public static boolean canPushNow(boolean alert, Instant at) {
        return alert || !isQuiet(at);
    }
}
