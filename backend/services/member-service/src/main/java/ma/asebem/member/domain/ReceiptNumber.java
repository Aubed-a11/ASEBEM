package ma.asebem.member.domain;

import java.util.Locale;

/** Numérotation continue et sans trou par année : REC-2027-000123 (§12.5). */
public final class ReceiptNumber {
    private ReceiptNumber() {}

    public static String format(int year, long sequence) {
        if (sequence < 1) throw new IllegalArgumentException("Séquence invalide");
        return String.format(Locale.ROOT, "REC-%d-%06d", year, sequence);
    }
}
