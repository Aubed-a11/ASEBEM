package ma.asebem.identity.domain;

import java.time.Duration;

/** 5 échecs : blocage de 15 minutes, puis doublement à chaque nouvelle série (§7). */
public final class LockoutPolicy {
    public static final int MAX_FAILURES = 5;
    public static final Duration BASE_LOCK = Duration.ofMinutes(15);

    private LockoutPolicy() {}

    public static Duration lockFor(int consecutiveFailures) {
        if (consecutiveFailures < MAX_FAILURES || consecutiveFailures % MAX_FAILURES != 0) return Duration.ZERO;
        int series = consecutiveFailures / MAX_FAILURES;
        return BASE_LOCK.multipliedBy(1L << (series - 1));
    }

    /** Message identique que le matricule existe ou non. */
    public static final String GENERIC_ERROR = "Matricule ou mot de passe incorrect.";
}
