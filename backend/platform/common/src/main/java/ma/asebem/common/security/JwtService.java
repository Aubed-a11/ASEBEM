package ma.asebem.common.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import javax.crypto.SecretKey;

/** Émission (service identité) et vérification (tous les services) des jetons JWT. */
public class JwtService {
    private final SecretKey key;
    private final String issuer;

    public JwtService(String secret, String issuer) {
        if (secret == null || secret.length() < 32) throw new IllegalArgumentException("Secret JWT trop court (32 caractères minimum)");
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.issuer = issuer;
    }

    public String issueAccess(CurrentUser user, Duration ttl) {
        Instant now = Instant.now();
        return Jwts.builder()
            .issuer(issuer)
            .subject(user.id().toString())
            .claim("mat", user.matricule())
            .claim("roles", List.copyOf(user.roles()))
            .claim("sec", user.sectionId())
            .claim("typ", "access")
            .issuedAt(Date.from(now))
            .expiration(Date.from(now.plus(ttl)))
            .signWith(key)
            .compact();
    }

    public CurrentUser verifyAccess(String token) {
        Claims c = Jwts.parser().verifyWith(key).requireIssuer(issuer).build().parseSignedClaims(token).getPayload();
        if (!"access".equals(c.get("typ"))) throw new IllegalArgumentException("Jeton d'accès attendu");
        @SuppressWarnings("unchecked")
        List<String> roles = (List<String>) c.getOrDefault("roles", List.of());
        return new CurrentUser(UUID.fromString(c.getSubject()), (String) c.get("mat"), new HashSet<>(roles), (String) c.get("sec"));
    }
}
