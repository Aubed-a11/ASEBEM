package ma.asebem.member.infrastructure.persistence;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import ma.asebem.member.domain.PaymentMethod;
import ma.asebem.member.domain.PaymentStatus;
import ma.asebem.member.domain.ProductCode;

@Entity
@Table(name = "payment")
public class PaymentEntity {
    @Id private UUID id;
    @Column(name = "member_id", nullable = false) private UUID memberId;
    @Enumerated(EnumType.STRING) @Column(nullable = false) private ProductCode product;
    @Column(nullable = false, precision = 10, scale = 2) private BigDecimal amount;
    @Enumerated(EnumType.STRING) @Column(nullable = false) private PaymentMethod method;
    private String provider;
    @Column(name = "provider_reference", unique = true) private String providerReference;
    @Column(name = "merchant_reference", nullable = false) private String merchantReference;
    @Enumerated(EnumType.STRING) @Column(nullable = false) private PaymentStatus status;
    @Column(name = "initiated_at", nullable = false) private Instant initiatedAt = Instant.now();
    @Column(name = "validated_at") private Instant validatedAt;
    @Column(name = "validated_by") private UUID validatedBy;
    @Column(name = "city_validated_by") private UUID cityValidatedBy;
    @Column(name = "rejection_reason") private String rejectionReason;
    @Column(name = "proof_file") private String proofFile;
    @Version private long version;

    protected PaymentEntity() {}

    public PaymentEntity(UUID memberId, ProductCode product, BigDecimal amount, PaymentMethod method, String merchantReference) {
        this.id = UUID.randomUUID();
        this.memberId = memberId;
        this.product = product;
        this.amount = amount;
        this.method = method;
        this.merchantReference = merchantReference;
        this.status = method.initialStatus();
    }

    /** Transition contrôlée par le patron State de {@link PaymentStatus}. */
    public void transition(PaymentStatus target) { this.status = status.moveTo(target); }

    public void markPaid(UUID validator, String providerRef) {
        transition(PaymentStatus.PAID);
        this.validatedAt = Instant.now();
        this.validatedBy = validator;
        if (providerRef != null) this.providerReference = providerRef;
    }

    public void reject(UUID validator, String reason) {
        transition(PaymentStatus.REJECTED);
        this.validatedBy = validator;
        this.rejectionReason = reason;
    }

    public UUID getId() { return id; }
    public UUID getMemberId() { return memberId; }
    public ProductCode getProduct() { return product; }
    public BigDecimal getAmount() { return amount; }
    public PaymentMethod getMethod() { return method; }
    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }
    public String getProviderReference() { return providerReference; }
    public String getMerchantReference() { return merchantReference; }
    public PaymentStatus getStatus() { return status; }
    public Instant getInitiatedAt() { return initiatedAt; }
    public Instant getValidatedAt() { return validatedAt; }
    public String getRejectionReason() { return rejectionReason; }
    public String getProofFile() { return proofFile; }
    public void setProofFile(String f) { this.proofFile = f; }
    public UUID getCityValidatedBy() { return cityValidatedBy; }
    public void setCityValidatedBy(UUID u) { this.cityValidatedBy = u; }
}
