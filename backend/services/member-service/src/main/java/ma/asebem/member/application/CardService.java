package ma.asebem.member.application;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import ma.asebem.common.domain.BusinessException;
import ma.asebem.common.domain.MemberStatus;
import ma.asebem.member.domain.CardTokenSigner;
import ma.asebem.member.infrastructure.persistence.CardVerificationEntity;
import ma.asebem.member.infrastructure.persistence.MemberEntity;
import ma.asebem.member.infrastructure.persistence.Repositories.CardVerificationRepository;
import ma.asebem.member.infrastructure.persistence.Repositories.MemberRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Carte membre numérique et vérification par QR (§12.6). */
@Service
public class CardService {
    private final MembershipFacade facade;
    private final MemberRepository members;
    private final CardVerificationRepository verifications;
    private final CardTokenSigner signer;

    public CardService(MembershipFacade facade, MemberRepository members, CardVerificationRepository verifications, CardTokenSigner signer) {
        this.facade = facade;
        this.members = members;
        this.verifications = verifications;
        this.signer = signer;
    }

    public record QrToken(String token, long issuedAt, long expiresAt, boolean offline) {}

    @Transactional
    public QrToken qr(UUID userId, boolean offline) {
        MemberEntity m = facade.member(userId);
        if (m.getMatricule() == null) throw BusinessException.notFound("Votre carte sera créée après le paiement du droit d’adhésion.");
        if (m.getStatus() != MemberStatus.UP_TO_DATE) throw BusinessException.forbidden("card_invalid", "Carte non valide : renouvelez votre cotisation.");
        Instant now = Instant.now();
        Instant exp = now.plus(offline ? CardTokenSigner.OFFLINE_TTL : CardTokenSigner.ONLINE_TTL);
        return new QrToken(signer.sign(m.getId(), exp, offline), now.toEpochMilli(), exp.toEpochMilli(), offline);
    }

    /** Le vérificateur voit nom, photo, statut, validité, rien d'autre. Journalisé. */
    @Transactional
    public Map<String, Object> verify(String token, UUID verifierId, String verifierLabel) {
        var cardId = signer.verify(token, Instant.now());
        if (cardId.isEmpty()) return Map.of("valid", false, "reason", "expired_token");
        MemberEntity m = members.findById(cardId.get()).orElse(null);
        if (m == null) return Map.of("valid", false, "reason", "unknown");
        MemberStatus status = facade.refreshStatus(m);
        boolean valid = status == MemberStatus.UP_TO_DATE;
        verifications.save(new CardVerificationEntity(m.getId(), verifierId, verifierLabel, valid ? "valid" : status.name()));
        Instant until = facade.validUntil(m);
        return Map.of(
            "valid", valid,
            "fullName", m.getFullName(),
            "status", status.name(),
            "validUntil", until == null ? "" : until.toString());
    }

    public List<CardVerificationEntity> history(UUID userId) {
        return verifications.findTop20ByMemberIdOrderByVerifiedAtDesc(facade.member(userId).getId());
    }
}
