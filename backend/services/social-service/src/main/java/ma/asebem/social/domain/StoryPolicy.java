package ma.asebem.social.domain;

import java.time.Duration;
import java.time.Instant;

/** Stories : 24 h, visibilité tous, ville ou contacts ; les officielles sont vues de tous (§8.4). */
public final class StoryPolicy {
    public static final Duration TTL = Duration.ofHours(24);
    public static final int VIDEO_MAX_SECONDS = 15;

    public enum Visibility { ALL, CITY, CONTACTS }

    private StoryPolicy() {}

    public static Instant expiry(Instant createdAt) {
        return createdAt.plus(TTL);
    }

    public static boolean canSee(boolean own, boolean official, Visibility v, boolean sameCity, boolean isContact, boolean blocked, Instant expiresAt, Instant now) {
        if (!now.isBefore(expiresAt)) return false;
        if (own) return true;
        if (blocked) return false;
        if (official) return true;
        return switch (v) {
            case ALL -> true;
            case CITY -> sameCity;
            case CONTACTS -> isContact;
        };
    }
}
