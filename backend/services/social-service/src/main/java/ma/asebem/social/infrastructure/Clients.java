package ma.asebem.social.infrastructure;

import java.util.UUID;
import ma.asebem.common.domain.BusinessException;
import org.springframework.cloud.openfeign.FallbackFactory;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

/**
 * Appels synchrones (OpenFeign) : statut du membre et pré-filtre de modération.
 * Les deux sont protégés par un disjoncteur avec repli.
 */
public final class Clients {
    private Clients() {}

    public record MemberStatus(UUID userId, String matricule, String status, String sectionId, String fullName, String city) {}

    @FeignClient(name = "member-service", contextId = "socialMemberClient", path = "/internal/members", fallbackFactory = MemberFallback.class)
    public interface MemberClient {
        @GetMapping("/{userId}/status")
        MemberStatus status(@PathVariable("userId") UUID userId);

        @GetMapping("/by-matricule/{matricule}")
        MemberStatus byMatricule(@PathVariable("matricule") String matricule);
    }

    @Component
    public static class MemberFallback implements FallbackFactory<MemberClient> {
        @Override
        public MemberClient create(Throwable cause) {
            return new MemberClient() {
                @Override public MemberStatus status(UUID userId) { throw unavailable(cause); }
                @Override public MemberStatus byMatricule(String matricule) { throw unavailable(cause); }
            };
        }
    }

    public record CheckRequest(UUID authorId, String text, String context) {}

    public record CheckResult(String action, String message) {
        public boolean blocked() { return "block".equals(action); }
        public boolean review() { return "review".equals(action); }
    }

    @FeignClient(name = "moderation-service", path = "/internal/moderation", fallbackFactory = ModerationFallback.class)
    public interface ModerationClient {
        @PostMapping("/check")
        CheckResult check(@RequestBody CheckRequest request);
    }

    /** Si la modération est indisponible, le message part mais est mis en file de vérification. */
    @Component
    public static class ModerationFallback implements FallbackFactory<ModerationClient> {
        @Override
        public ModerationClient create(Throwable cause) {
            return request -> new CheckResult("review", null);
        }
    }

    private static BusinessException unavailable(Throwable cause) {
        if (cause instanceof BusinessException be) return be;
        if (cause instanceof feign.FeignException fe && fe.status() == 404) return BusinessException.notFound("Aucun membre avec ce matricule.");
        return new BusinessException("member_service_unavailable", "Service momentanément indisponible.", 503);
    }
}
