package ma.asebem.member.domain;

import java.time.Instant;
import java.time.ZoneOffset;

/** Période glissante : douze mois à partir du paiement. */
public final class RollingPeriodStrategy implements MembershipPeriodStrategy {
    @Override
    public Period periodFor(Instant paidAt) {
        Instant end = paidAt.atZone(ZoneOffset.UTC).plusMonths(12).toInstant().minusSeconds(1);
        return new Period(paidAt, end);
    }
}
