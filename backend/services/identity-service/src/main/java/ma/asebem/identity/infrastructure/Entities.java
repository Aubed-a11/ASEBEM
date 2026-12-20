package ma.asebem.identity.infrastructure;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

/** Entités du service identité. */
public final class Entities {
    private Entities() {}

    @Entity(name = "UserEntity")
    @Table(name = "app_user")
    public static class UserEntity {
        @Id public UUID id;
        @Column(unique = true) public String matricule;
        @Column(nullable = false, unique = true) public String email;
        @Column(name = "password_hash") public String passwordHash;
        @Column(nullable = false) public String roles = "member";
        @Column(name = "section_id") public String sectionId;
        @Column(name = "two_factor_enabled") public boolean twoFactorEnabled;
        @Column(name = "failed_attempts") public int failedAttempts;
        @Column(name = "locked_until") public Instant lockedUntil;
        @Column(name = "charter_version_accepted") public Integer charterVersionAccepted;
        @Column(name = "charter_accepted_at") public Instant charterAcceptedAt;
        @Column(name = "created_at", nullable = false) public Instant createdAt = Instant.now();
        @Column(name = "active") public boolean active = true;

        public java.util.Set<String> roleSet() {
            return java.util.Set.of(roles.split(","));
        }
    }

    @Entity(name = "CodeEntity")
    @Table(name = "verification_code")
    public static class CodeEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "user_id") public UUID userId;
        @Column(name = "registration_id") public UUID registrationId;
        @Column(nullable = false) public String purpose;
        @Column(name = "code_hash", nullable = false) public String codeHash;
        @Column(name = "expires_at", nullable = false) public Instant expiresAt;
        public int attempts;
        @Column(name = "used_at") public Instant usedAt;
    }

    @Entity(name = "RefreshTokenEntity")
    @Table(name = "refresh_token")
    public static class RefreshTokenEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "user_id", nullable = false) public UUID userId;
        @Column(name = "token_hash", nullable = false, unique = true) public String tokenHash;
        @Column(name = "expires_at", nullable = false) public Instant expiresAt;
        @Column(name = "revoked_at") public Instant revokedAt;
        @Column(name = "device_name") public String deviceName;
        @Column(name = "created_at", nullable = false) public Instant createdAt = Instant.now();
    }

    @Entity(name = "PendingRegistrationEntity")
    @Table(name = "pending_registration")
    public static class PendingRegistrationEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(nullable = false, columnDefinition = "text") public String payload;
        @Column(nullable = false) public String email;
        @Column(name = "created_at", nullable = false) public Instant createdAt = Instant.now();
    }

    @Entity(name = "CharterEntity")
    @Table(name = "charter_version")
    public static class CharterEntity {
        @Id public int version;
        @Column(nullable = false, columnDefinition = "text") public String text;
        @Column(name = "published_at", nullable = false) public Instant publishedAt;
    }
}
