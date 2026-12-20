package ma.asebem.notification.infrastructure;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

/** Jetons d'appareil pour les notifications push (un membre peut avoir plusieurs téléphones). */
public final class DeviceTokens {
    private DeviceTokens() {}

    @Entity(name = "DeviceTokenEntity")
    @Table(name = "device_token")
    public static class DeviceTokenEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "user_id", nullable = false) public UUID userId;
        @Column(nullable = false, unique = true, length = 512) public String token;
        @Column(nullable = false) public String platform;
        @Column(name = "updated_at", nullable = false) public Instant updatedAt = Instant.now();
    }

    public interface DeviceTokenRepository extends JpaRepository<DeviceTokenEntity, UUID> {
        List<DeviceTokenEntity> findByUserId(UUID userId);
        Optional<DeviceTokenEntity> findByToken(String token);
        void deleteByToken(String token);
    }
}
