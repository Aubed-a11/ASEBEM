package ma.asebem.member.infrastructure.persistence;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "membership")
public class MembershipEntity {
    @Id private UUID id;
    @Column(name = "member_id", nullable = false) private UUID memberId;
    @Column(name = "period_start", nullable = false) private Instant periodStart;
    @Column(name = "period_end", nullable = false) private Instant periodEnd;
    @Column(name = "payment_id") private UUID paymentId;

    protected MembershipEntity() {}

    public MembershipEntity(UUID memberId, Instant start, Instant end, UUID paymentId) {
        this.id = UUID.randomUUID();
        this.memberId = memberId;
        this.periodStart = start;
        this.periodEnd = end;
        this.paymentId = paymentId;
    }

    public UUID getId() { return id; }
    public UUID getMemberId() { return memberId; }
    public Instant getPeriodStart() { return periodStart; }
    public Instant getPeriodEnd() { return periodEnd; }
    public UUID getPaymentId() { return paymentId; }
}
