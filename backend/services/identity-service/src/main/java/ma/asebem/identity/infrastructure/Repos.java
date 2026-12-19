package ma.asebem.identity.infrastructure;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import ma.asebem.identity.infrastructure.Entities.*;
import org.springframework.data.jpa.repository.JpaRepository;

public final class Repos {
    private Repos() {}

    public interface UserRepository extends JpaRepository<UserEntity, UUID> {
        Optional<UserEntity> findByMatricule(String matricule);
        Optional<UserEntity> findByEmailIgnoreCase(String email);
    }

    public interface CodeRepository extends JpaRepository<CodeEntity, UUID> {
        Optional<CodeEntity> findFirstByUserIdAndPurposeAndUsedAtIsNullOrderByExpiresAtDesc(UUID userId, String purpose);
        Optional<CodeEntity> findFirstByRegistrationIdAndUsedAtIsNullOrderByExpiresAtDesc(UUID registrationId);
    }

    public interface RefreshTokenRepository extends JpaRepository<RefreshTokenEntity, UUID> {
        Optional<RefreshTokenEntity> findByTokenHash(String hash);
        List<RefreshTokenEntity> findByUserIdAndRevokedAtIsNull(UUID userId);
        long deleteByExpiresAtBefore(Instant t);
    }

    public interface PendingRegistrationRepository extends JpaRepository<PendingRegistrationEntity, UUID> {}

    public interface CharterRepository extends JpaRepository<CharterEntity, Integer> {
        Optional<CharterEntity> findTopByOrderByVersionDesc();
    }
}
