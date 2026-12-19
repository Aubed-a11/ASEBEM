package ma.asebem.member.domain;

import java.time.Instant;

/**
 * Patron Strategy : calcul de la période couverte par une cotisation (§12.2).
 * Le mode est un paramètre (MEMBERSHIP_PERIOD_MODE = fixed | rolling).
 */
public interface MembershipPeriodStrategy {
    Period periodFor(Instant paidAt);

    static MembershipPeriodStrategy of(String mode, int fixedStartMonth, int fixedStartDay) {
        return switch (mode) {
            case "rolling" -> new RollingPeriodStrategy();
            case "fixed" -> new FixedPeriodStrategy(fixedStartMonth, fixedStartDay);
            default -> throw new IllegalArgumentException("Mode de période inconnu : " + mode);
        };
    }
}
