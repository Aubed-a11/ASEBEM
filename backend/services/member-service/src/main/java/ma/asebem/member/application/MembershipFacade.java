package ma.asebem.member.application;

import io.micrometer.core.instrument.MeterRegistry;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import ma.asebem.common.domain.BusinessException;
import ma.asebem.common.domain.Matricule;
import ma.asebem.common.domain.MemberStatus;
import ma.asebem.common.event.DomainEvent;
import ma.asebem.common.event.Topics;
import ma.asebem.common.outbox.EventPublisher;
import ma.asebem.member.domain.*;
import ma.asebem.member.infrastructure.persistence.*;
import ma.asebem.member.infrastructure.persistence.Repositories.*;
import ma.asebem.member.infrastructure.provider.PaymentGatewayRegistry;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Patron Facade : point d'entrée unique des cas d'usage d'adhésion, de paiement et de
 * carte. Les contrôleurs restent minces ; les règles vivent dans le paquet domain.
 */
@Service
public class MembershipFacade {
    private final MemberRepository members;
    private final MembershipRepository memberships;
    private final PaymentRepository payments;
    private final ReceiptRepository receipts;
    private final SequenceService sequences;
    private final EventPublisher events;
    private final PaymentGatewayRegistry gateways;
    private final MembershipPeriodStrategy periodStrategy;
    private final MeterRegistry metrics;
    private final Map<ProductCode, BigDecimal> prices;

    public MembershipFacade(MemberRepository members, MembershipRepository memberships, PaymentRepository payments,
                            ReceiptRepository receipts, SequenceService sequences, EventPublisher events,
                            PaymentGatewayRegistry gateways, MembershipPeriodStrategy periodStrategy, MeterRegistry metrics,
                            @Value("${asebem.prices.adhesion:200.00}") BigDecimal adhesion,
                            @Value("${asebem.prices.cotisation:100.00}") BigDecimal cotisation) {
        this.members = members;
        this.memberships = memberships;
        this.payments = payments;
        this.receipts = receipts;
        this.sequences = sequences;
        this.events = events;
        this.gateways = gateways;
        this.periodStrategy = periodStrategy;
        this.metrics = metrics;
        this.prices = Map.of(ProductCode.ADHESION, adhesion, ProductCode.COTISATION, cotisation);
    }

    // --- Lecture -----------------------------------------------------------------

    @Transactional
    public MemberEntity member(UUID userId) {
        MemberEntity m = members.findByUserId(userId).orElseThrow(() -> BusinessException.notFound("Membre introuvable."));
        refreshStatus(m);
        return m;
    }

    public Map<ProductCode, BigDecimal> prices() {
        return prices;
    }

    public List<ProductCode> due(MemberEntity m) {
        List<ProductCode> due = new ArrayList<>(DuePolicy.due(m.adhesionSettled(), m.getStatus()));
        payments.findByMemberIdOrderByInitiatedAtDesc(m.getId()).stream()
            .filter(p -> p.getStatus() == PaymentStatus.PENDING)
            .forEach(p -> due.remove(p.getProduct()));
        return due;
    }

    public Instant validUntil(MemberEntity m) {
        return memberships.latestEnd(m.getId()).orElse(null);
    }

    /** Recalcule l'état (D-01) et publie un événement s'il change. */
    @Transactional
    public MemberStatus refreshStatus(MemberEntity m) {
        MemberStatus next = MemberStatusPolicy.compute(m.adhesionSettled(), memberships.latestEnd(m.getId()), m.isSuspended(), m.isStruckOff(), Instant.now());
        if (next != m.getStatus()) {
            MemberStatus previous = m.getStatus();
            m.setStatus(next);
            events.publish(Topics.MEMBERSHIP, DomainEvent.of(Topics.MEMBER_STATUS_CHANGED, m.getUserId().toString(),
                Map.of("userId", m.getUserId().toString(), "from", previous.name(), "to", next.name(), "sectionId", m.getSectionId())));
        }
        return next;
    }

    // --- Inscription (appelée par le service identité via OpenFeign) ------------

    @Transactional
    public MemberEntity register(UUID userId, String email, String firstName, String lastName, String phone, String sectionId, String city,
                                 String school, String field, java.time.LocalDate arrivalDate) {
        if (members.findByUserId(userId).isPresent()) throw BusinessException.badRequest("exists", "Dossier déjà créé.");
        if (members.existsByEmailIgnoreCase(email)) throw BusinessException.badRequest("email_taken", "Un compte existe déjà avec cet e-mail.");
        return members.save(new MemberEntity(userId, email.toLowerCase(), firstName, lastName, phone, sectionId, city, school, field, arrivalDate));
    }

    // --- Paiement ------------------------------------------------------------------

    public record Initiation(List<PaymentEntity> payments, String redirectUrl) {}

    @Transactional
    public Initiation initiate(UUID userId, List<ProductCode> requested, PaymentMethod method) {
        MemberEntity m = member(userId);
        List<ProductCode> due = due(m);
        LinkedHashSet<ProductCode> ordered = new LinkedHashSet<>();
        if (requested.contains(ProductCode.ADHESION)) ordered.add(ProductCode.ADHESION); // l'adhésion attribue le matricule
        if (requested.contains(ProductCode.COTISATION)) ordered.add(ProductCode.COTISATION);
        if (ordered.isEmpty() || !due.containsAll(ordered)) throw BusinessException.badRequest("not_due", "Ce paiement n’est pas dû.");

        String merchantRef = "ASB-" + UUID.randomUUID().toString().substring(0, 13).toUpperCase();
        List<PaymentEntity> created = new ArrayList<>();
        BigDecimal total = BigDecimal.ZERO;
        for (ProductCode code : ordered) {
            // Deux lignes distinctes, deux reçus distincts, même en une seule opération (§12)
            PaymentEntity p = new PaymentEntity(m.getId(), code, prices.get(code), method, merchantRef + "-" + code.name().charAt(0));
            created.add(payments.save(p));
            total = total.add(p.getAmount());
        }
        String redirect = null;
        if (method.redirect()) {
            var gateway = gateways.forMethod(method);
            created.forEach(p -> p.setProvider(gateway.name()));
            redirect = gateway.initiate(merchantRef, total, "ASEBEM " + ordered);
        }
        metrics.counter("asebem_payments_initiated_total", "method", method.name()).increment();
        return new Initiation(created, redirect);
    }

    /** Notification serveur à serveur du prestataire : signature, second appel, idempotence. */
    @Transactional
    public void handleWebhook(String providerName, String rawPayload, String signature, String merchantRef, String providerRef) {
        var gateway = gateways.byName(providerName);
        if (!gateway.verifySignature(rawPayload, signature)) throw BusinessException.forbidden("bad_signature", "Signature invalide.");
        List<PaymentEntity> list = payments.findByMerchantReferenceStartingWith(merchantRef).stream()
            .filter(p -> p.getStatus() == PaymentStatus.INITIATED)
            .toList();
        if (list.isEmpty()) return; // notification déjà traitée (idempotence)
        // Le prestataire a encaissé le total de l'opération (adhésion et cotisation ensemble)
        BigDecimal total = list.stream().map(PaymentEntity::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (!gateway.confirmPaid(providerRef, total)) throw BusinessException.badRequest("not_confirmed", "Paiement non confirmé par le prestataire.");
        for (PaymentEntity p : list) validate(p, null, providerRef + "-" + p.getProduct().name().charAt(0));
    }

    @Transactional
    public PaymentEntity attachProof(UUID userId, UUID paymentId, String fileKey) {
        MemberEntity m = member(userId);
        PaymentEntity p = payments.findById(paymentId).filter(x -> x.getMemberId().equals(m.getId()))
            .orElseThrow(() -> BusinessException.notFound("Paiement introuvable."));
        if (p.getStatus() != PaymentStatus.PENDING || p.getMethod() != PaymentMethod.TRANSFER) {
            throw BusinessException.badRequest("bad_state", "Ce paiement n’attend pas de justificatif.");
        }
        p.setProofFile(fileKey);
        return p;
    }

    /** Validation par le trésorier (virement) ou double validation (espèces). */
    @Transactional
    public PaymentEntity treasurerValidate(UUID paymentId, UUID treasurerId, boolean national) {
        PaymentEntity p = payments.findById(paymentId).orElseThrow(() -> BusinessException.notFound("Paiement introuvable."));
        if (p.getMethod() == PaymentMethod.CASH) {
            if (!national) {
                p.setCityValidatedBy(treasurerId);
                return p;
            }
            if (p.getCityValidatedBy() == null) throw BusinessException.badRequest("city_first", "Le trésorier de ville doit valider en premier.");
            if (p.getCityValidatedBy().equals(treasurerId)) throw BusinessException.forbidden("same_person", "La double validation exige deux personnes.");
        } else if (!national) {
            throw BusinessException.forbidden("national_only", "Seul le trésorier national valide les virements.");
        }
        validate(p, treasurerId, null);
        return p;
    }

    @Transactional
    public PaymentEntity treasurerReject(UUID paymentId, UUID treasurerId, String reason) {
        if (reason == null || reason.isBlank()) throw BusinessException.badRequest("reason_required", "Un motif est obligatoire.");
        PaymentEntity p = payments.findById(paymentId).orElseThrow(() -> BusinessException.notFound("Paiement introuvable."));
        p.reject(treasurerId, reason);
        MemberEntity m = members.findById(p.getMemberId()).orElseThrow();
        events.publish(Topics.MEMBERSHIP, DomainEvent.of(Topics.PAYMENT_REJECTED, m.getUserId().toString(),
            Map.of("userId", m.getUserId().toString(), "reason", reason, "product", p.getProduct().name())));
        return p;
    }

    /** Effets d'un paiement validé : reçu, matricule, période, état, événements. */
    private void validate(PaymentEntity p, UUID validator, String providerRef) {
        if (p.getStatus() == PaymentStatus.PAID) return; // idempotence
        p.markPaid(validator, providerRef);
        MemberEntity m = members.findById(p.getMemberId()).orElseThrow();
        Instant now = Instant.now();
        int year = now.atZone(ZoneOffset.UTC).getYear();

        if (p.getProduct() == ProductCode.ADHESION) {
            m.settleAdhesion(now);
            if (m.getMatricule() == null) {
                Matricule mat = Matricule.of(year, (int) sequences.next("matricule-" + year));
                m.assignMatricule(mat.value());
                events.publish(Topics.MEMBERSHIP, DomainEvent.of(Topics.MATRICULE_ASSIGNED, m.getUserId().toString(),
                    Map.of("userId", m.getUserId().toString(), "matricule", mat.value(), "email", m.getEmail(), "firstName", m.getFirstName())));
            }
        } else {
            Instant previousEnd = memberships.latestEnd(m.getId()).orElse(null);
            Instant base = previousEnd != null && previousEnd.isAfter(now) ? previousEnd.plusSeconds(1) : now;
            Period period = periodStrategy.periodFor(base);
            memberships.save(new MembershipEntity(m.getId(), period.start(), period.end(), p.getId()));
            boolean onTime = previousEnd != null && !now.isAfter(previousEnd);
            events.publish(Topics.MEMBERSHIP, DomainEvent.of(Topics.PAYMENT_VALIDATED, m.getUserId().toString(),
                Map.of("userId", m.getUserId().toString(), "product", p.getProduct().name(), "onTime", onTime, "sectionId", m.getSectionId())));
        }
        String number = ReceiptNumber.format(year, sequences.next("receipt-" + year));
        receipts.save(new ReceiptEntity(p.getId(), m.getId(), number, p.getProduct(), p.getAmount()));
        refreshStatus(m);
        metrics.counter("asebem_payments_validated_total", "product", p.getProduct().name(), "method", p.getMethod().name()).increment();
    }
}
