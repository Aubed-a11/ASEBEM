package ma.asebem.member.infrastructure.persistence;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

/** Patron Repository : accès aux agrégats, regroupés dans un seul fichier pour la lisibilité. */
public final class Repositories {
    private Repositories() {}

    public interface MemberRepository extends JpaRepository<MemberEntity, UUID> {
        Optional<MemberEntity> findByUserId(UUID userId);
        Optional<MemberEntity> findByMatricule(String matricule);
        boolean existsByEmailIgnoreCase(String email);
    }

    public interface MembershipRepository extends JpaRepository<MembershipEntity, UUID> {
        List<MembershipEntity> findByMemberIdOrderByPeriodEndDesc(UUID memberId);
        @Query("select max(m.periodEnd) from MembershipEntity m where m.memberId = ?1")
        Optional<Instant> latestEnd(UUID memberId);
    }

    public interface PaymentRepository extends JpaRepository<PaymentEntity, UUID> {
        List<PaymentEntity> findByMemberIdOrderByInitiatedAtDesc(UUID memberId);
        Optional<PaymentEntity> findByMerchantReference(String ref);
        List<PaymentEntity> findByMerchantReferenceStartingWith(String prefix);
        boolean existsByProviderReference(String ref);
        List<PaymentEntity> findByStatusOrderByInitiatedAtAsc(ma.asebem.member.domain.PaymentStatus status);
    }

    public interface ReceiptRepository extends JpaRepository<ReceiptEntity, UUID> {
        List<ReceiptEntity> findByMemberIdOrderByIssuedAtDesc(UUID memberId);
    }

    public interface SequenceRepository extends JpaRepository<SequenceEntity, String> {
        @Lock(LockModeType.PESSIMISTIC_WRITE)
        @Query("select s from SequenceEntity s where s.name = ?1")
        Optional<SequenceEntity> lock(String name);
    }

    public interface CardVerificationRepository extends JpaRepository<CardVerificationEntity, UUID> {
        List<CardVerificationEntity> findTop20ByMemberIdOrderByVerifiedAtDesc(UUID memberId);
    }
}
