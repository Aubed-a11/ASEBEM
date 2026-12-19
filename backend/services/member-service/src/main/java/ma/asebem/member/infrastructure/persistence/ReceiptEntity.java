package ma.asebem.member.infrastructure.persistence;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import ma.asebem.member.domain.ProductCode;

/** Reçu : jamais modifié ni supprimé (§12.5). Aucun setter. */
@Entity
@Table(name = "receipt")
public class ReceiptEntity {
    @Id private UUID id;
    @Column(name = "payment_id", nullable = false, unique = true) private UUID paymentId;
    @Column(name = "member_id", nullable = false) private UUID memberId;
    @Column(nullable = false, unique = true) private String number;
    @Enumerated(EnumType.STRING) @Column(nullable = false) private ProductCode product;
    @Column(nullable = false, precision = 10, scale = 2) private BigDecimal amount;
    @Column(name = "issued_at", nullable = false) private Instant issuedAt;

    protected ReceiptEntity() {}

    public ReceiptEntity(UUID paymentId, UUID memberId, String number, ProductCode product, BigDecimal amount) {
        this.id = UUID.randomUUID();
        this.paymentId = paymentId;
        this.memberId = memberId;
        this.number = number;
        this.product = product;
        this.amount = amount;
        this.issuedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getPaymentId() { return paymentId; }
    public UUID getMemberId() { return memberId; }
    public String getNumber() { return number; }
    public ProductCode getProduct() { return product; }
    public BigDecimal getAmount() { return amount; }
    public Instant getIssuedAt() { return issuedAt; }
}
