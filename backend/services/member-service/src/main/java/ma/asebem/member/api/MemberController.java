package ma.asebem.member.api;

import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import ma.asebem.common.domain.BusinessException;
import ma.asebem.common.security.CurrentUser;
import ma.asebem.member.api.Dtos.*;
import ma.asebem.member.application.CardService;
import ma.asebem.member.application.MembershipFacade;
import ma.asebem.member.infrastructure.persistence.MemberEntity;
import ma.asebem.member.infrastructure.persistence.Repositories.PaymentRepository;
import ma.asebem.member.infrastructure.persistence.Repositories.ReceiptRepository;
import org.springframework.web.bind.annotation.*;

/** Routes du cahier §15.2 (membre, adhésion, paiements, carte). */
@RestController
@RequestMapping("/api/v1")
public class MemberController {
    private final MembershipFacade facade;
    private final CardService cards;
    private final PaymentRepository payments;
    private final ReceiptRepository receipts;

    public MemberController(MembershipFacade facade, CardService cards, PaymentRepository payments, ReceiptRepository receipts) {
        this.facade = facade;
        this.cards = cards;
        this.payments = payments;
        this.receipts = receipts;
    }

    @GetMapping("/members/me")
    public MemberDto me(CurrentUser user) {
        return MemberDto.of(facade.member(user.id()));
    }

    @GetMapping("/memberships/me")
    public MembershipOverview membership(CurrentUser user) {
        MemberEntity m = facade.member(user.id());
        List<DueDto> due = facade.due(m).stream().map(c -> new DueDto(c, facade.prices().get(c))).toList();
        return new MembershipOverview(m.getStatus().name().toLowerCase(), m.adhesionSettled(), facade.validUntil(m), due);
    }

    @GetMapping("/products")
    public List<ProductDto> products() {
        return facade.prices().entrySet().stream()
            .map(e -> new ProductDto(e.getKey(), e.getKey().name().equals("ADHESION") ? "Droit d’adhésion" : "Cotisation annuelle", e.getValue(), "MAD"))
            .toList();
    }

    @PostMapping("/payments/initiate")
    public InitiationResponse initiate(CurrentUser user, @Valid @RequestBody InitiatePaymentRequest req) {
        var r = facade.initiate(user.id(), req.products(), req.method());
        return new InitiationResponse(r.payments().stream().map(PaymentDto::of).toList(), r.redirectUrl());
    }

    @PostMapping("/payments/{id}/proofs")
    public PaymentDto proof(CurrentUser user, @PathVariable java.util.UUID id, @Valid @RequestBody ProofRequest req) {
        return PaymentDto.of(facade.attachProof(user.id(), id, req.fileKey()));
    }

    @GetMapping("/payments/me")
    public List<PaymentDto> myPayments(CurrentUser user) {
        return payments.findByMemberIdOrderByInitiatedAtDesc(facade.member(user.id()).getId()).stream().map(PaymentDto::of).toList();
    }

    @GetMapping("/receipts/me")
    public List<ReceiptDto> myReceipts(CurrentUser user) {
        return receipts.findByMemberIdOrderByIssuedAtDesc(facade.member(user.id()).getId()).stream().map(ReceiptDto::of).toList();
    }

    @GetMapping("/member-cards/me")
    public CardDto card(CurrentUser user) {
        MemberEntity m = facade.member(user.id());
        if (m.getMatricule() == null) throw BusinessException.notFound("Votre carte sera créée après le paiement du droit d’adhésion.");
        return new CardDto(m.getId(), m.getMatricule(), m.getFullName(), m.getCity(), m.getField(), m.getStatus().name().toLowerCase(), facade.validUntil(m));
    }

    @GetMapping("/member-cards/me/qr")
    public CardService.QrToken qr(CurrentUser user, @RequestParam(defaultValue = "0") int offline) {
        return cards.qr(user.id(), offline == 1);
    }

    @PostMapping("/member-cards/verify")
    public Map<String, Object> verify(CurrentUser user, @Valid @RequestBody VerifyRequest req) {
        if (!user.hasRole("card_verifier") && !user.isBureau()) throw BusinessException.forbidden("forbidden", "Réservé aux vérificateurs.");
        return cards.verify(req.token(), user.id(), user.matricule());
    }
}
