package ma.asebem.member.domain;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Jeton opaque du QR de la carte (§12.6) : identifiant de carte + expiration, signés en
 * HMAC SHA 256. Aucune donnée personnelle. 60 s en ligne, 24 h hors ligne.
 */
public final class CardTokenSigner {
    public static final Duration ONLINE_TTL = Duration.ofSeconds(60);
    public static final Duration OFFLINE_TTL = Duration.ofHours(24);
    private static final Base64.Encoder ENC = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder DEC = Base64.getUrlDecoder();

    private final byte[] secret;

    public CardTokenSigner(String secret) {
        if (secret == null || secret.length() < 32) throw new IllegalArgumentException("Secret de carte trop court");
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
    }

    public String sign(UUID cardId, Instant expiresAt, boolean offline) {
        String body = (offline ? "o" : "n") + "." + cardId + "." + expiresAt.getEpochSecond();
        String encoded = ENC.encodeToString(body.getBytes(StandardCharsets.UTF_8));
        return "c1." + encoded + "." + ENC.encodeToString(hmac(encoded));
    }

    /** Retourne l'identifiant de carte si la signature est valide et le jeton non expiré. */
    public Optional<UUID> verify(String token, Instant now) {
        String[] parts = token == null ? new String[0] : token.split("\\.");
        if (parts.length != 3 || !parts[0].equals("c1")) return Optional.empty();
        byte[] expected = hmac(parts[1]);
        byte[] given;
        try {
            given = DEC.decode(parts[2]);
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
        if (!MessageDigest.isEqual(expected, given)) return Optional.empty();
        String[] body = new String(DEC.decode(parts[1]), StandardCharsets.UTF_8).split("\\.");
        if (body.length != 3) return Optional.empty();
        if (now.getEpochSecond() > Long.parseLong(body[2])) return Optional.empty();
        return Optional.of(UUID.fromString(body[1]));
    }

    private byte[] hmac(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
