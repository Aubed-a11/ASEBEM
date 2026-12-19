package ma.asebem.member.api;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import ma.asebem.member.domain.PaymentMethod;
import ma.asebem.member.domain.ProductCode;
import ma.asebem.member.infrastructure.persistence.MemberEntity;
import ma.asebem.member.infrastructure.persistence.PaymentEntity;
import ma.asebem.member.infrastructure.persistence.ReceiptEntity;

/** Objets de transfert de l'API (records immuables). */
public final class Dtos {
    private Dtos() {}

    public record MemberDto(UUID id, UUID userId, String matricule, String firstName, String lastName, String city, String sectionId,
                            String school, String field, String status) {
        public static MemberDto of(MemberEntity m) {
            return new MemberDto(m.getId(), m.getUserId(), m.getMatricule(), m.getFirstName(), m.getLastName(), m.getCity(), m.getSectionId(),
                m.getSchool(), m.getField(), m.getStatus().name().toLowerCase());
        }
    }

    public record DueDto(ProductCode code, BigDecimal amount) {}

    public record MembershipOverview(String status, boolean adhesionSettled, Instant validUntil, List<DueDto> due) {}

    public record ProductDto(ProductCode code, String label, BigDecimal amount, String currency) {}

    public record InitiatePaymentRequest(@NotEmpty List<ProductCode> products, @NotNull PaymentMethod method) {}

    public record PaymentDto(UUID id, ProductCode product, BigDecimal amount, PaymentMethod method, String status, Instant initiatedAt,
                             Instant validatedAt, String rejectionReason) {
        public static PaymentDto of(PaymentEntity p) {
            return new PaymentDto(p.getId(), p.getProduct(), p.getAmount(), p.getMethod(), p.getStatus().name().toLowerCase(), p.getInitiatedAt(),
                p.getValidatedAt(), p.getRejectionReason());
        }
    }

    public record InitiationResponse(List<PaymentDto> payments, String redirectUrl) {}

    public record ReceiptDto(UUID id, UUID paymentId, String number, ProductCode product, BigDecimal amount, Instant issuedAt) {
        public static ReceiptDto of(ReceiptEntity r) {
            return new ReceiptDto(r.getId(), r.getPaymentId(), r.getNumber(), r.getProduct(), r.getAmount(), r.getIssuedAt());
        }
    }

    public record ProofRequest(@NotBlank String fileKey) {}

    public record RejectRequest(@NotBlank String reason) {}

    public record VerifyRequest(@NotBlank String token) {}

    public record CardDto(UUID memberId, String matricule, String fullName, String city, String field, String status, Instant validUntil) {}

    /** Inscription appelée par le service identité (OpenFeign, synchrone). */
    public record RegisterMemberRequest(@NotNull UUID userId, @Email @NotBlank String email, @NotBlank String firstName, @NotBlank String lastName,
                                        String phone, @NotBlank String sectionId, String city, String school, String field, LocalDate arrivalDate) {}

    /** Réponse interne consommée par les autres services pour appliquer les droits. */
    public record MemberStatusDto(UUID userId, String matricule, String status, String sectionId, String fullName, String city) {}
}
