package ma.asebem.member.domain;

import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import ma.asebem.common.domain.MemberStatus;

/**
 * Politique de calcul de l'état d'un membre (cahier §2, décision D-01).
 * Fonction pure : testable sans base ni framework.
 */
public final class MemberStatusPolicy {
    public static final int GRACE_MONTHS = 6;

    private MemberStatusPolicy() {}

    public static MemberStatus compute(boolean adhesionSettled, Optional<Instant> latestPaidEnd, boolean suspended, boolean struckOff, Instant now) {
        if (struckOff) return MemberStatus.STRUCK_OFF;
        if (suspended) return MemberStatus.SUSPENDED;
        if (!adhesionSettled) return MemberStatus.CREATED;
        if (latestPaidEnd.isEmpty()) return MemberStatus.INACTIVE;
        Instant end = latestPaidEnd.get();
        if (!now.isAfter(end)) return MemberStatus.UP_TO_DATE;
        Instant graceEnd = end.atZone(ZoneOffset.UTC).plusMonths(GRACE_MONTHS).toInstant();
        return now.isAfter(graceEnd) ? MemberStatus.INACTIVE : MemberStatus.LATE;
    }
}
