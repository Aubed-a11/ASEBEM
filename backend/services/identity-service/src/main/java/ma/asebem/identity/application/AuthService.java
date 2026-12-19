package ma.asebem.identity.application;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.micrometer.core.instrument.MeterRegistry;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import ma.asebem.common.domain.BusinessException;
import ma.asebem.common.domain.Matricule;
import ma.asebem.common.event.DomainEvent;
import ma.asebem.common.event.Topics;
import ma.asebem.common.outbox.EventPublisher;
import ma.asebem.common.security.CurrentUser;
import ma.asebem.common.security.JwtService;
import ma.asebem.identity.domain.LockoutPolicy;
import ma.asebem.identity.domain.OneTimeCode;
import ma.asebem.identity.domain.PasswordPolicy;
import ma.asebem.identity.infrastructure.Entities.*;
import ma.asebem.identity.infrastructure.MailPort;
import ma.asebem.identity.infrastructure.MemberClient;
import ma.asebem.identity.infrastructure.Repos.*;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Cas d'usage d'authentification par matricule (§7). */
@Service
public class AuthService {
    public static final Duration ACCESS_TTL = Duration.ofMinutes(15);
    public static final Duration REFRESH_TTL = Duration.ofDays(30);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository users;
    private final CodeRepository codes;
    private final RefreshTokenRepository refreshTokens;
    private final PendingRegistrationRepository pending;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final MailPort mail;
    private final MemberClient memberClient;
    private final StringRedisTemplate redis;
    private final EventPublisher events;
    private final ObjectMapper mapper;
    private final MeterRegistry metrics;

    public AuthService(UserRepository users, CodeRepository codes, RefreshTokenRepository refreshTokens, PendingRegistrationRepository pending,
                       PasswordEncoder encoder, JwtService jwt, MailPort mail, MemberClient memberClient, StringRedisTemplate redis,
                       EventPublisher events, ObjectMapper mapper, MeterRegistry metrics) {
        this.users = users;
        this.codes = codes;
        this.refreshTokens = refreshTokens;
        this.pending = pending;
        this.encoder = encoder;
        this.jwt = jwt;
        this.mail = mail;
        this.memberClient = memberClient;
        this.redis = redis;
        this.events = events;
        this.mapper = mapper;
        this.metrics = metrics;
    }

    public record Tokens(String access, String refresh) {}

    public sealed interface LoginResult permits Ok, TwoFactor {}
    public record Ok(String kind, Tokens tokens) implements LoginResult {}
    public record TwoFactor(String kind, String challengeId, String maskedEmail) implements LoginResult {}

    // --- Connexion -------------------------------------------------------------------

    @Transactional(noRollbackFor = BusinessException.class)
    public LoginResult login(String identifier, String password) {
        UserEntity u = findByIdentifier(identifier);
        Instant now = Instant.now();
        if (u != null && u.lockedUntil != null && u.lockedUntil.isAfter(now)) {
            long secs = Duration.between(now, u.lockedUntil).toSeconds();
            throw BusinessException.tooMany("locked", "Trop d’échecs. Réessayez dans " + Math.max(1, secs / 60) + " min.", (int) secs);
        }
        if (u == null || u.passwordHash == null || !encoder.matches(password, u.passwordHash) || !u.active) {
            if (u != null) {
                u.failedAttempts++;
                Duration lock = LockoutPolicy.lockFor(u.failedAttempts);
                if (!lock.isZero()) {
                    u.lockedUntil = now.plus(lock);
                    mail.lockAlert(u.email); // alerte e-mail au titulaire
                }
            }
            metrics.counter("asebem_login_total", "result", "failure").increment();
            throw new BusinessException("invalid_credentials", LockoutPolicy.GENERIC_ERROR, 401);
        }
        u.failedAttempts = 0;
        u.lockedUntil = null;
        metrics.counter("asebem_login_total", "result", "success").increment();
        if (u.twoFactorEnabled) {
            String code = OneTimeCode.generate();
            saveCode(u.id, null, "2fa", code);
            mail.sendCode(u.email, code, "2fa");
            return new TwoFactor("two_factor", u.id.toString(), OneTimeCode.mask(u.email));
        }
        return new Ok("ok", issue(u, "mobile"));
    }

    @Transactional
    public Tokens verifyTwoFactor(String challengeId, String code) {
        UserEntity u = users.findById(UUID.fromString(challengeId)).orElseThrow(() -> BusinessException.badRequest("challenge_expired", "Code expiré, reconnectez-vous."));
        consumeCode(u.id, "2fa", code);
        return issue(u, "mobile");
    }

    // --- Activation d'un membre existant -------------------------------------------------

    @Transactional
    public String activateRequest(String matricule) {
        UserEntity u = users.findByMatricule(Matricule.parse(matricule).value()).orElse(null);
        if (u == null) return "votre adresse enregistrée"; // pas d'énumération des matricules
        if (u.passwordHash != null) throw BusinessException.badRequest("already_active", "Ce compte est déjà activé. Utilisez « Mot de passe oublié » si besoin.");
        String code = OneTimeCode.generate();
        saveCode(u.id, null, "activation", code);
        mail.sendCode(u.email, code, "activation");
        return OneTimeCode.mask(u.email);
    }

    @Transactional
    public Tokens activateConfirm(String matricule, String code, String password) {
        UserEntity u = users.findByMatricule(Matricule.parse(matricule).value()).orElseThrow(() -> BusinessException.badRequest("invalid_code", "Code incorrect ou expiré."));
        consumeCode(u.id, "activation", code);
        setPassword(u, password);
        events.publish(Topics.IDENTITY, DomainEvent.of(Topics.USER_ACTIVATED, u.id.toString(), Map.of("userId", u.id.toString())));
        return issue(u, "mobile");
    }

    // --- Inscription d'un nouveau membre ---------------------------------------------------

    public record RegisterInput(String firstName, String lastName, String email, String phone, String sectionId, String city, String school, String field, java.time.LocalDate arrivalDate) {}

    @Transactional
    public Map<String, String> register(RegisterInput in) {
        if (users.findByEmailIgnoreCase(in.email()).isPresent()) throw BusinessException.badRequest("email_taken", "Un compte existe déjà avec cet e-mail. Utilisez « Activer mon compte ».");
        PendingRegistrationEntity p = new PendingRegistrationEntity();
        p.email = in.email().toLowerCase();
        try {
            p.payload = mapper.writeValueAsString(in);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
        pending.save(p);
        String code = OneTimeCode.generate();
        saveCode(null, p.id, "registration", code);
        mail.sendCode(p.email, code, "registration");
        return Map.of("registrationId", p.id.toString(), "maskedEmail", OneTimeCode.mask(p.email));
    }

    @Transactional
    public Tokens registerConfirm(UUID registrationId, String code, String password) {
        PendingRegistrationEntity p = pending.findById(registrationId).orElseThrow(() -> BusinessException.badRequest("registration_expired", "Inscription expirée, recommencez."));
        CodeEntity c = codes.findFirstByRegistrationIdAndUsedAtIsNullOrderByExpiresAtDesc(registrationId).orElseThrow(() -> BusinessException.badRequest("invalid_code", "Code incorrect."));
        verify(c, code);
        RegisterInput in;
        try {
            in = mapper.readValue(p.payload, RegisterInput.class);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
        List<String> errors = PasswordPolicy.violations(password, null, in.email());
        if (!errors.isEmpty()) throw BusinessException.badRequest("weak_password", errors.get(0));
        UserEntity u = new UserEntity();
        u.id = UUID.randomUUID();
        u.email = p.email;
        u.passwordHash = encoder.encode(password);
        u.sectionId = in.sectionId();
        users.save(u);
        // Appel synchrone : le dossier membre doit exister avant la première connexion
        memberClient.register(new MemberClient.RegisterMember(u.id, u.email, in.firstName(), in.lastName(), in.phone(), in.sectionId(), in.city(), in.school(), in.field(), in.arrivalDate()));
        pending.delete(p);
        return issue(u, "mobile");
    }

    // --- Mot de passe oublié -------------------------------------------------------------------

    @Transactional
    public String resetRequest(String matricule) {
        UserEntity u = users.findByMatricule(Matricule.parse(matricule).value()).orElse(null);
        if (u == null) return "votre adresse enregistrée";
        String code = OneTimeCode.generate();
        saveCode(u.id, null, "reset", code);
        mail.sendCode(u.email, code, "reset");
        return OneTimeCode.mask(u.email);
    }

    @Transactional
    public void resetConfirm(String matricule, String code, String password) {
        UserEntity u = users.findByMatricule(Matricule.parse(matricule).value()).orElseThrow(() -> BusinessException.badRequest("invalid_code", "Code incorrect ou expiré."));
        consumeCode(u.id, "reset", code);
        setPassword(u, password);
        u.failedAttempts = 0;
        u.lockedUntil = null;
        revokeAll(u.id); // toutes les sessions sont déconnectées
    }

    // --- Jetons ----------------------------------------------------------------------------------

    @Transactional
    public Tokens refresh(String refreshToken) {
        RefreshTokenEntity t = refreshTokens.findByTokenHash(OneTimeCode.hash(refreshToken))
            .orElseThrow(() -> new BusinessException("session_expired", "Session expirée.", 401));
        if (t.revokedAt != null || t.expiresAt.isBefore(Instant.now())) {
            // Réutilisation d'un jeton déjà tourné : vol probable, on révoque toute la famille
            if (t.revokedAt != null) revokeAll(t.userId);
            throw new BusinessException("session_expired", "Session expirée.", 401);
        }
        t.revokedAt = Instant.now(); // rotation
        return issue(users.findById(t.userId).orElseThrow(), t.deviceName);
    }

    @Transactional
    public void logout(String refreshToken) {
        refreshTokens.findByTokenHash(OneTimeCode.hash(refreshToken)).ifPresent(t -> t.revokedAt = Instant.now());
    }

    /** Ticket WebSocket à usage unique, 30 s (décision D-03). */
    public String wsTicket(CurrentUser user) {
        byte[] b = new byte[24];
        RANDOM.nextBytes(b);
        String ticket = Base64.getUrlEncoder().withoutPadding().encodeToString(b);
        redis.opsForValue().set("ws-ticket:" + ticket, user.id() + "|" + String.join(",", user.roles()) + "|" + user.sectionId(), Duration.ofSeconds(30));
        return ticket;
    }

    @Transactional
    public void acceptCharter(UUID userId, int version) {
        UserEntity u = users.findById(userId).orElseThrow();
        u.charterVersionAccepted = version; // preuve : version et date
        u.charterAcceptedAt = Instant.now();
    }

    @Transactional
    public void onMatriculeAssigned(UUID userId, String matricule) {
        users.findById(userId).ifPresent(u -> {
            if (u.matricule == null) u.matricule = matricule;
        });
    }

    public List<RefreshTokenEntity> devices(UUID userId) {
        return refreshTokens.findByUserIdAndRevokedAtIsNull(userId);
    }

    @Transactional
    public void revokeDevice(UUID userId, UUID deviceId) {
        refreshTokens.findById(deviceId).filter(t -> t.userId.equals(userId)).ifPresent(t -> t.revokedAt = Instant.now());
    }

    // --- Aides --------------------------------------------------------------------------------------

    private UserEntity findByIdentifier(String identifier) {
        if (identifier == null) return null;
        if (identifier.contains("@")) {
            // Compte créé mais pas encore validé : connexion par e-mail jusqu'à l'attribution du matricule
            return users.findByEmailIgnoreCase(identifier.trim()).filter(u -> u.matricule == null).orElse(null);
        }
        try {
            return users.findByMatricule(Matricule.parse(identifier).value()).orElse(null);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private Tokens issue(UserEntity u, String device) {
        CurrentUser cu = new CurrentUser(u.id, u.matricule, u.roleSet(), u.sectionId);
        String access = jwt.issueAccess(cu, ACCESS_TTL);
        byte[] b = new byte[32];
        RANDOM.nextBytes(b);
        String refresh = Base64.getUrlEncoder().withoutPadding().encodeToString(b);
        RefreshTokenEntity t = new RefreshTokenEntity();
        t.userId = u.id;
        t.tokenHash = OneTimeCode.hash(refresh);
        t.expiresAt = Instant.now().plus(REFRESH_TTL);
        t.deviceName = device;
        refreshTokens.save(t);
        return new Tokens(access, refresh);
    }

    private void saveCode(UUID userId, UUID registrationId, String purpose, String code) {
        CodeEntity c = new CodeEntity();
        c.userId = userId;
        c.registrationId = registrationId;
        c.purpose = purpose;
        c.codeHash = OneTimeCode.hash(code);
        c.expiresAt = Instant.now().plus(OneTimeCode.TTL);
        codes.save(c);
    }

    private void consumeCode(UUID userId, String purpose, String candidate) {
        CodeEntity c = codes.findFirstByUserIdAndPurposeAndUsedAtIsNullOrderByExpiresAtDesc(userId, purpose)
            .orElseThrow(() -> BusinessException.badRequest("invalid_code", "Code incorrect ou expiré."));
        verify(c, candidate);
    }

    private void verify(CodeEntity c, String candidate) {
        OneTimeCode.Check r = OneTimeCode.check(c.codeHash, c.expiresAt, c.usedAt, c.attempts, candidate, Instant.now());
        if (r == OneTimeCode.Check.OK) {
            c.usedAt = Instant.now();
            return;
        }
        c.attempts++;
        throw BusinessException.badRequest("invalid_code", switch (r) {
            case EXPIRED -> "Code expiré, demandez-en un nouveau.";
            case TOO_MANY_ATTEMPTS -> "Trop d’essais, demandez un nouveau code.";
            default -> "Code incorrect.";
        });
    }

    private void setPassword(UserEntity u, String password) {
        List<String> errors = PasswordPolicy.violations(password, u.matricule, u.email);
        if (!errors.isEmpty()) throw BusinessException.badRequest("weak_password", errors.get(0));
        u.passwordHash = encoder.encode(password);
    }

    private void revokeAll(UUID userId) {
        refreshTokens.findByUserIdAndRevokedAtIsNull(userId).forEach(t -> t.revokedAt = Instant.now());
    }
}
