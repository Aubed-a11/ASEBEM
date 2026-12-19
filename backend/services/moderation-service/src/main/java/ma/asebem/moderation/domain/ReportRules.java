package ma.asebem.moderation.domain;

/** Signalements (§9.3) et niveaux de sanction (§9.5). */
public final class ReportRules {
    public static final int HIDE_THRESHOLD = 3;

    public enum Reason { INSULT, THREAT, HARASSMENT, DEFAMATION, SEXUAL, SPAM, MISINFORMATION, OTHER }

    private ReportRules() {}

    public static int severity(Reason r) {
        return switch (r) {
            case THREAT -> 3;
            case HARASSMENT, SEXUAL, DEFAMATION -> 2;
            default -> 1;
        };
    }

    public static boolean immediateAlert(Reason r) {
        return r == Reason.THREAT;
    }

    public static boolean shouldHide(long distinctReporters) {
        return distinctReporters >= HIDE_THRESHOLD;
    }

    /** Niveau maximal de sanction selon le rôle : ville 2, national 3, président (Bureau) 4. */
    public static int maxLevel(java.util.Set<String> roles) {
        if (roles.contains("president")) return 4;
        if (roles.contains("moderator_national")) return 3;
        if (roles.contains("moderator_city")) return 2;
        return 0;
    }
}
