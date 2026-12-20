package ma.asebem.notification.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import ma.asebem.common.security.CurrentUser;
import ma.asebem.notification.infrastructure.DeviceTokens.DeviceTokenEntity;
import ma.asebem.notification.infrastructure.DeviceTokens.DeviceTokenRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** L'application enregistre le jeton FCM du téléphone à la connexion et le retire à la déconnexion. */
@RestController
@RequestMapping("/api/v1/devices/push-token")
public class DeviceController {
    private final DeviceTokenRepository tokens;

    public DeviceController(DeviceTokenRepository tokens) {
        this.tokens = tokens;
    }

    public record TokenRequest(@NotBlank String token, @Pattern(regexp = "android|ios") String platform) {}

    @PostMapping
    @Transactional
    public ResponseEntity<Void> register(CurrentUser user, @Valid @RequestBody TokenRequest r) {
        DeviceTokenEntity e = tokens.findByToken(r.token()).orElseGet(DeviceTokenEntity::new);
        e.userId = user.id(); // un téléphone passé à un autre membre change de propriétaire
        e.token = r.token();
        e.platform = r.platform();
        e.updatedAt = Instant.now();
        tokens.save(e);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping
    @Transactional
    public ResponseEntity<Void> unregister(CurrentUser user, @RequestParam String token) {
        tokens.findByToken(token).filter(t -> t.userId.equals(user.id())).ifPresent(tokens::delete);
        return ResponseEntity.noContent().build();
    }
}
