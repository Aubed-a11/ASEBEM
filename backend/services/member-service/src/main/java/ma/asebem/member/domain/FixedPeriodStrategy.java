package ma.asebem.member.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

/** Période fixe alignée sur l'année universitaire, par exemple du 1er octobre au 30 septembre. */
public final class FixedPeriodStrategy implements MembershipPeriodStrategy {
    private final int month;
    private final int day;

    public FixedPeriodStrategy(int month, int day) {
        this.month = month;
        this.day = day;
    }

    @Override
    public Period periodFor(Instant paidAt) {
        LocalDate paid = paidAt.atZone(ZoneOffset.UTC).toLocalDate();
        LocalDate start = LocalDate.of(paid.getYear(), month, day);
        if (paid.isBefore(start)) start = start.minusYears(1);
        Instant s = start.atStartOfDay(ZoneOffset.UTC).toInstant();
        Instant e = start.plusYears(1).atStartOfDay(ZoneOffset.UTC).toInstant().minusSeconds(1);
        return new Period(s, e);
    }
}
