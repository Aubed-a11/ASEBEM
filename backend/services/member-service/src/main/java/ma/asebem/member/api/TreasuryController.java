package ma.asebem.member.api;

import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import ma.asebem.common.domain.BusinessException;
import ma.asebem.common.security.CurrentUser;
import ma.asebem.member.api.Dtos.PaymentDto;
import ma.asebem.member.api.Dtos.RejectRequest;
import ma.asebem.member.application.MembershipFacade;
import ma.asebem.member.domain.PaymentStatus;
import ma.asebem.member.infrastructure.persistence.Repositories.PaymentRepository;
import org.springframework.web.bind.annotation.*;

/** Espace Bureau : validation des virements et des espèces (§12.4). */
@RestController
@RequestMapping("/api/v1/bureau/payments")
public class TreasuryController {
    private final MembershipFacade facade;
    private final PaymentRepository payments;

    public TreasuryController(MembershipFacade facade, PaymentRepository payments) {
        this.facade = facade;
        this.payments = payments;
    }

    private static boolean national(CurrentUser u) {
        return u.hasRole("treasurer") || u.hasRole("president");
    }

    private static void requireTreasurer(CurrentUser u) {
        if (!national(u) && !u.hasRole("city_bureau")) throw BusinessException.forbidden("forbidden", "Réservé aux trésoriers.");
    }

    @GetMapping("/pending")
    public List<PaymentDto> pending(CurrentUser user) {
        requireTreasurer(user);
        return payments.findByStatusOrderByInitiatedAtAsc(PaymentStatus.PENDING).stream().map(PaymentDto::of).toList();
    }

    @PostMapping("/{id}/validate")
    public PaymentDto validate(CurrentUser user, @PathVariable UUID id) {
        requireTreasurer(user);
        return PaymentDto.of(facade.treasurerValidate(id, user.id(), national(user)));
    }

    @PostMapping("/{id}/reject")
    public PaymentDto reject(CurrentUser user, @PathVariable UUID id, @Valid @RequestBody RejectRequest req) {
        requireTreasurer(user);
        return PaymentDto.of(facade.treasurerReject(id, user.id(), req.reason()));
    }
}
