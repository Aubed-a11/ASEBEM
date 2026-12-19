package ma.asebem.member.infrastructure.persistence;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

/** Chaque vérification de carte est journalisée et visible du titulaire (§12.6). */
@Entity
@Table(name = "card_verification")
public class CardVerificationEntity {
    @Id private UUID id;
    @Column(name = "member_id", nullable = false) private UUID memberId;
    @Column(name = "verifier_id", nullable = false) private UUID verifierId;
    @Column(name = "verifier_label") private String verifierLabel;
    @Column(nullable = false) private String result;
    @Column(name = "verified_at", nullable = false) private Instant verifiedAt = Instant.now();

    protected CardVerificationEntity() {}

    public CardVerificationEntity(UUID memberId, UUID verifierId, String verifierLabel, String result) {
        this.id = UUID.randomUUID();
        this.memberId = memberId;
        this.verifierId = verifierId;
        this.verifierLabel = verifierLabel;
        this.result = result;
    }

    public UUID getMemberId() { return memberId; }
    public String getVerifierLabel() { return verifierLabel; }
    public String getResult() { return result; }
    public Instant getVerifiedAt() { return verifiedAt; }
}
