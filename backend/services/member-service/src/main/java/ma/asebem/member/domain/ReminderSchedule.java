package ma.asebem.member.domain;

import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

/** Rappels : 30, 7 et 1 jour avant, le jour même, puis à 1, 3 et 5 mois de retard (§12.7). */
public final class ReminderSchedule {
    private static final int[] DAYS_BEFORE = {30, 7, 1, 0};
    private static final int[] MONTHS_LATE = {1, 3, 5};

    private ReminderSchedule() {}

    public static List<Instant> datesFor(Instant end) {
        List<Instant> out = new ArrayList<>();
        for (int d : DAYS_BEFORE) out.add(end.atZone(ZoneOffset.UTC).minusDays(d).toInstant());
        for (int m : MONTHS_LATE) out.add(end.atZone(ZoneOffset.UTC).plusMonths(m).toInstant());
        return out;
    }

    /** Vrai si un rappel tombe dans la journée UTC de {@code day}. */
    public static boolean isReminderDay(Instant end, Instant day) {
        var d = day.atZone(ZoneOffset.UTC).toLocalDate();
        return datesFor(end).stream().anyMatch(i -> i.atZone(ZoneOffset.UTC).toLocalDate().equals(d));
    }
}
