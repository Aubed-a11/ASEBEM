package ma.asebem.identity.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import ma.asebem.common.domain.BusinessException;
import ma.asebem.common.security.CurrentUser;
import ma.asebem.identity.application.AuthService;
import ma.asebem.identity.application.AuthService.Tokens;
import ma.asebem.identity.infrastructure.Repos.CharterRepository;
import ma.asebem.identity.infrastructure.Repos.UserRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** Routes du cahier §15.1. */
@RestController
@RequestMapping("/api/v1")
public class AuthController {
    private final AuthService auth;
    private final CharterRepository charters;
    private final UserRepository users;

    public AuthController(AuthService auth, CharterRepository charters, UserRepository users) {
        this.auth = auth;
        this.charters = charters;
        this.users = users;
    }

    public record LoginRequest(@NotBlank String matricule, @NotBlank String password) {}
    public record TwoFactorRequest(@NotBlank String challengeId, @Pattern(regexp = "\\d{6}") String code) {}
    public record MatriculeRequest(@NotBlank String matricule) {}
    public record ConfirmRequest(@NotBlank String matricule, @Pattern(regexp = "\\d{6}") String code, @NotBlank String password) {}
    public record RegisterRequest(@NotBlank String firstName, @NotBlank String lastName, @Email @NotBlank String email, @NotBlank String phone,
                                  @NotBlank String sectionId, String city, @NotBlank String school, @NotBlank String field, LocalDate arrivalDate) {}
    public record RegisterConfirmRequest(@NotBlank String registrationId, @Pattern(regexp = "\\d{6}") String code, @NotBlank String password) {}
    public record RefreshRequest(@NotBlank String refresh) {}
    public record CharterAccept(int version) {}

    @PostMapping("/auth/login")
    public AuthService.LoginResult login(@Valid @RequestBody LoginRequest r) {
        return auth.login(r.matricule(), r.password());
    }

    @PostMapping("/auth/2fa/verify")
    public Tokens twoFactor(@Valid @RequestBody TwoFactorRequest r) {
        return auth.verifyTwoFactor(r.challengeId(), r.code());
    }

    @PostMapping("/auth/activate/request")
    public Map<String, String> activateRequest(@Valid @RequestBody MatriculeRequest r) {
        return Map.of("maskedEmail", auth.activateRequest(r.matricule()));
    }

    @PostMapping("/auth/activate/confirm")
    public Tokens activateConfirm(@Valid @RequestBody ConfirmRequest r) {
        return auth.activateConfirm(r.matricule(), r.code(), r.password());
    }

    @PostMapping("/auth/register")
    public Map<String, String> register(@Valid @RequestBody RegisterRequest r) {
        return auth.register(new AuthService.RegisterInput(r.firstName(), r.lastName(), r.email(), r.phone(), r.sectionId(), r.city(), r.school(), r.field(), r.arrivalDate()));
    }

    @PostMapping("/auth/register/confirm")
    public Tokens registerConfirm(@Valid @RequestBody RegisterConfirmRequest r) {
        return auth.registerConfirm(UUID.fromString(r.registrationId()), r.code(), r.password());
    }

    @PostMapping("/auth/password/reset/request")
    public Map<String, String> resetRequest(@Valid @RequestBody MatriculeRequest r) {
        return Map.of("maskedEmail", auth.resetRequest(r.matricule()));
    }

    @PostMapping("/auth/password/reset/confirm")
    public ResponseEntity<Void> resetConfirm(@Valid @RequestBody ConfirmRequest r) {
        auth.resetConfirm(r.matricule(), r.code(), r.password());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/auth/token/refresh")
    public Tokens refresh(@Valid @RequestBody RefreshRequest r) {
        return auth.refresh(r.refresh());
    }

    @PostMapping("/auth/logout")
    public ResponseEntity<Void> logout(@Valid @RequestBody RefreshRequest r) {
        auth.logout(r.refresh());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/auth/devices")
    public List<Map<String, Object>> devices(CurrentUser user) {
        return auth.devices(user.id()).stream().map(t -> Map.<String, Object>of("id", t.id, "name", t.deviceName == null ? "Appareil" : t.deviceName, "since", t.createdAt)).toList();
    }

    @DeleteMapping("/auth/devices/{id}")
    public ResponseEntity<Void> revoke(CurrentUser user, @PathVariable UUID id) {
        auth.revokeDevice(user.id(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/realtime/ticket")
    public Map<String, String> ticket(CurrentUser user) {
        return Map.of("ticket", auth.wsTicket(user));
    }

    @GetMapping("/charter/current")
    public Map<String, Object> charter() {
        var c = charters.findTopByOrderByVersionDesc().orElseThrow(() -> BusinessException.notFound("Charte non publiée."));
        return Map.of("version", c.version, "text", c.text, "publishedAt", c.publishedAt);
    }

    @PostMapping("/charter/accept")
    public ResponseEntity<Void> accept(CurrentUser user, @RequestBody CharterAccept r) {
        int current = charters.findTopByOrderByVersionDesc().map(c -> c.version).orElse(0);
        if (r.version() != current) throw BusinessException.badRequest("charter_outdated", "Une nouvelle version de la charte est disponible.");
        auth.acceptCharter(user.id(), r.version());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/auth/me")
    public Map<String, Object> me(CurrentUser user) {
        var u = users.findById(user.id()).orElseThrow();
        return Map.of("id", u.id, "matricule", u.matricule == null ? "" : u.matricule, "email", u.email, "roles", u.roleSet(),
            "twoFactorEnabled", u.twoFactorEnabled, "charterVersionAccepted", u.charterVersionAccepted == null ? 0 : u.charterVersionAccepted);
    }
}
