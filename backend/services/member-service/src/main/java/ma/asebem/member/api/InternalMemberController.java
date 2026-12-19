package ma.asebem.member.api;

import jakarta.validation.Valid;
import java.util.UUID;
import ma.asebem.member.api.Dtos.MemberStatusDto;
import ma.asebem.member.api.Dtos.RegisterMemberRequest;
import ma.asebem.member.application.MembershipFacade;
import ma.asebem.member.infrastructure.persistence.MemberEntity;
import ma.asebem.member.infrastructure.persistence.Repositories.MemberRepository;
import ma.asebem.common.domain.BusinessException;
import ma.asebem.common.domain.Matricule;
import org.springframework.web.bind.annotation.*;

/**
 * Routes internes appelées en synchrone par les autres services via OpenFeign.
 * Jamais exposées par la passerelle, protégées par le jeton interne.
 */
@RestController
@RequestMapping("/internal/members")
public class InternalMemberController {
    private final MembershipFacade facade;
    private final MemberRepository members;

    public InternalMemberController(MembershipFacade facade, MemberRepository members) {
        this.facade = facade;
        this.members = members;
    }

    @PostMapping
    public MemberStatusDto register(@Valid @RequestBody RegisterMemberRequest r) {
        return toDto(facade.register(r.userId(), r.email(), r.firstName(), r.lastName(), r.phone(), r.sectionId(), r.city(), r.school(), r.field(), r.arrivalDate()));
    }

    @GetMapping("/{userId}/status")
    public MemberStatusDto status(@PathVariable UUID userId) {
        return toDto(facade.member(userId));
    }

    @GetMapping("/by-matricule/{matricule}")
    public MemberStatusDto byMatricule(@PathVariable String matricule) {
        MemberEntity m = members.findByMatricule(Matricule.parse(matricule).value()).orElseThrow(() -> BusinessException.notFound("Aucun membre avec ce matricule."));
        facade.refreshStatus(m);
        return toDto(m);
    }

    private MemberStatusDto toDto(MemberEntity m) {
        return new MemberStatusDto(m.getUserId(), m.getMatricule(), m.getStatus().name(), m.getSectionId(), m.getFullName(), m.getCity());
    }
}
