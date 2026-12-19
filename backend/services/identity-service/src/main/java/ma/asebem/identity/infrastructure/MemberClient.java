package ma.asebem.identity.infrastructure;

import java.time.LocalDate;
import java.util.UUID;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

/**
 * Appel synchrone vers le service membres (OpenFeign, résolu par Eureka).
 * Protégé par un disjoncteur Resilience4j (voir application.yml).
 */
@FeignClient(name = "member-service", path = "/internal/members", fallbackFactory = MemberClientFallback.class)
public interface MemberClient {
    record RegisterMember(UUID userId, String email, String firstName, String lastName, String phone, String sectionId, String city,
                          String school, String field, LocalDate arrivalDate) {}

    record MemberStatus(UUID userId, String matricule, String status, String sectionId, String fullName, String city) {}

    @PostMapping
    MemberStatus register(@RequestBody RegisterMember request);

    @GetMapping("/{userId}/status")
    MemberStatus status(@PathVariable("userId") UUID userId);
}
