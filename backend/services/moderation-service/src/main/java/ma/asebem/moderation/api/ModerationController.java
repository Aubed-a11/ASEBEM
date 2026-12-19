package ma.asebem.moderation.api;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import ma.asebem.common.security.CurrentUser;
import ma.asebem.moderation.application.FilterService;
import ma.asebem.moderation.application.ModerationService;
import ma.asebem.moderation.domain.command.ModerationCommand;
import ma.asebem.moderation.infrastructure.Entities.ActionEntity;
import ma.asebem.moderation.infrastructure.Entities.ReportEntity;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** Routes du cahier §15.4 (modération) et route interne de pré-filtrage (OpenFeign). */
@RestController
public class ModerationController {
    private final ModerationService moderation;
    private final FilterService filter;

    public ModerationController(ModerationService moderation, FilterService filter) {
        this.moderation = moderation;
        this.filter = filter;
    }

    public record ReportRequest(String targetType, UUID targetId, String reason, String comment, UUID authorId, String excerpt) {}
    public record Decision(String action, String reason, UUID targetUserId, String duration, Boolean removeFromChannels) {}
    public record AppealRequest(String text) {}
    public record CheckRequest(UUID authorId, String text, String context) {}

    @PostMapping("/api/v1/reports")
    public ResponseEntity<Void> report(CurrentUser user, @RequestBody ReportRequest r) {
        moderation.report(user.id(), r.targetType(), r.targetId(), r.reason(), r.comment(), r.authorId(), null, r.excerpt());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/v1/moderation/queue")
    public List<ReportEntity> queue(CurrentUser user) {
        return moderation.queue(user);
    }

    @PostMapping("/api/v1/moderation/reports/{id}/actions")
    public ActionEntity decide(CurrentUser user, @PathVariable UUID id, @RequestBody Decision d) {
        ModerationCommand cmd = switch (d.action()) {
            case "dismiss" -> new ModerationCommand.Dismiss(user.id(), d.reason());
            case "hide" -> new ModerationCommand.Hide(user.id(), d.reason());
            case "delete" -> new ModerationCommand.Delete(user.id(), d.reason());
            case "warn" -> new ModerationCommand.Warn(user.id(), d.targetUserId(), d.reason());
            case "suspend" -> new ModerationCommand.Suspend(user.id(), d.targetUserId(), d.reason(), ModerationService.durationFor(d.duration()), Boolean.TRUE.equals(d.removeFromChannels()));
            case "propose_strike_off" -> new ModerationCommand.ProposeStrikeOff(user.id(), d.targetUserId(), d.reason());
            default -> throw new IllegalArgumentException("Action inconnue : " + d.action());
        };
        return moderation.execute(user, id, cmd);
    }

    @PostMapping("/api/v1/moderation/actions/{id}/appeal")
    public ActionEntity appeal(CurrentUser user, @PathVariable UUID id, @RequestBody AppealRequest r) {
        return moderation.appeal(user.id(), id, r.text());
    }

    @PostMapping("/api/v1/moderation/actions/{id}/appeal/decision")
    public ActionEntity decideAppeal(CurrentUser user, @PathVariable UUID id, @RequestParam boolean upheld) {
        return moderation.decideAppeal(user, id, upheld);
    }

    /** Appelé en synchrone par le service social avant chaque publication. */
    @PostMapping("/internal/moderation/check")
    public Map<String, Object> check(@RequestBody CheckRequest r) {
        var res = filter.check(String.valueOf(r.authorId()), r.text(), r.context(), 365);
        return res.message() == null ? Map.of("action", res.action().name().toLowerCase()) : Map.of("action", res.action().name().toLowerCase(), "message", res.message());
    }
}
