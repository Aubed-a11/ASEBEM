package ma.asebem.member.domain;

import java.time.Instant;

public record Period(Instant start, Instant end) {
    public Period {
        if (!end.isAfter(start)) throw new IllegalArgumentException("Période invalide");
    }
}
