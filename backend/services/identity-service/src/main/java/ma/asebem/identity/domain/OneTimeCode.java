package ma.asebem.identity.domain;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;

/** Code à 6 chiffres : 10 minutes, 5 essais, usage unique, stocké haché (§7). */
public final class OneTimeCode {
    public static final Duration TTL = Duration.ofMinutes(10);
    public static final int MAX_ATTEMPTS = 5;
    private static final SecureRandom RANDOM = new SecureRandom();

    private OneTimeCode() {}

    public static String generate() {
        return String.format("%06d", RANDOM.nextInt(1_000_000));
    }

    public static String hash(String code) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(code.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public enum Check { OK, EXPIRED, USED, TOO_MANY_ATTEMPTS, WRONG }

    public static Check check(String expectedHash, Instant expiresAt, Instant usedAt, int attempts, String candidate, Instant now) {
        if (usedAt != null) return Check.USED;
        if (now.isAfter(expiresAt)) return Check.EXPIRED;
        if (attempts >= MAX_ATTEMPTS) return Check.TOO_MANY_ATTEMPTS;
        if (candidate == null || !candidate.matches("\\d{6}")) return Check.WRONG;
        return MessageDigest.isEqual(expectedHash.getBytes(StandardCharsets.UTF_8), hash(candidate).getBytes(StandardCharsets.UTF_8)) ? Check.OK : Check.WRONG;
    }

    public static String mask(String email) {
        int at = email.indexOf('@');
        if (at < 0) return "***";
        return email.substring(0, Math.min(2, at)) + "***" + email.substring(at);
    }
}
