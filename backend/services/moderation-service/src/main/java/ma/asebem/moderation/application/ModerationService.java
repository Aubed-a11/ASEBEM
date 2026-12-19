package ma.asebem.moderation.application;

import io.micrometer.core.instrument.MeterRegistry;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import ma.asebem.common.domain.BusinessException;
import ma.asebem.common.event.DomainEvent;
import ma.asebem.common.event.Topics;
import ma.asebem.common.outbox.EventPublisher;
import ma.asebem.common.security.CurrentUser;
import ma.asebem.moderation.domain.ReportRules;
import ma.asebem.moderation.domain.command.ModerationCommand;
import ma.asebem.moderation.infrastructure.Entities.*;
import ma.asebem.moderation.infrastructure.Repos.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Signalements, file de modération, décisions (invocateur du patron Command) et recours. */
@Service
public class ModerationService {
    private final ReportRepository reports;
    private final ActionRepository actions;
    private final EventPublisher events;
    private final MeterRegistry metrics;

    public ModerationService(ReportRepository reports, ActionRepository actions, EventPublisher events, MeterRegistry metrics) {
        this.reports = reports;
        this.actions = actions;
        this.events = events;
        this.metrics = metrics;
    }

    @Transactional
    public void report(UUID reporterId, String targetType, UUID targetId, String reasonCode, String comment, UUID authorId, String sectionId, String excerpt) {
        ReportRules.Reason reason = ReportRules.Reason.valueOf(reasonCode.toUpperCase());
        if (reports.existsByTargetIdAndReporterId(targetId, reporterId)) return; // un signalement par personne et par contenu
        ReportEntity r = new ReportEntity();
        r.targetType = targetType;
        r.targetId = targetId;
        r.reporterId = reporterId; // jamais révélé à la personne signalée
        r.authorId = authorId;
        r.sectionId = sectionId;
        r.reason = reason.name();
        r.comment = comment;
        r.excerpt = excerpt;
        r.severity = ReportRules.severity(reason);
        reports.save(r);
        metrics.counter("asebem_reports_total", "reason", reason.name()).increment();
        events.publish(Topics.MODERATION, DomainEvent.of(Topics.REPORT_FILED, targetId.toString(), Map.of("targetType", targetType, "targetId", targetId.toString(), "severity", r.severity)));
        if (ReportRules.immediateAlert(reason)) {
            events.publish(Topics.MODERATION, DomainEvent.of(Topics.THREAT_ALERT, targetId.toString(),
                Map.of("targetType", targetType, "targetId", targetId.toString(), "excerpt", excerpt == null ? "" : excerpt)));
        }
        if (ReportRules.shouldHide(reports.countByTargetId(targetId))) {
            events.publish(Topics.MODERATION, DomainEvent.of(Topics.CONTENT_HIDDEN, targetId.toString(),
                Map.of("targetType", targetType, "targetId", targetId.toString(), "hidden", true)));
        }
    }

    /** File triée par gravité puis par date ; un modérateur de ville ne voit que sa ville (§9.4). */
    public List<ReportEntity> queue(CurrentUser moderator) {
        int max = ReportRules.maxLevel(moderator.roles());
        if (max == 0) throw BusinessException.forbidden("forbidden", "Réservé aux modérateurs.");
        return reports.findByStatusInOrderBySeverityDescCreatedAtAsc(List.of("open", "in_progress")).stream()
            .filter(r -> max >= 3 || Objects.equals(r.sectionId, moderator.sectionId()))
            .toList();
    }

    /** Exécute une décision : contrôle du niveau, journal, événement. */
    @Transactional
    public ActionEntity execute(CurrentUser moderator, UUID reportId, ModerationCommand cmd) {
        cmd.validate();
        if (ReportRules.maxLevel(moderator.roles()) < cmd.requiredLevel()) {
            throw BusinessException.forbidden("level", "Cette sanction dépasse votre niveau de décision.");
        }
        ReportEntity report = reports.findById(reportId).orElseThrow(() -> BusinessException.notFound("Signalement introuvable."));
        ActionEntity a = new ActionEntity();
        a.reportId = reportId;
        a.targetId = report.targetId;
        a.targetUserId = report.authorId;
        a.moderatorId = moderator.id();
        a.reason = cmd.reason();
        a.action = cmd.getClass().getSimpleName().toLowerCase();
        switch (cmd) {
            case ModerationCommand.Dismiss d -> markAll(report.targetId, "dismissed");
            case ModerationCommand.Hide h -> {
                hide(report, false);
                markAll(report.targetId, "handled");
            }
            case ModerationCommand.Delete d -> {
                hide(report, true); // suppression douce : conservé 12 mois
                markAll(report.targetId, "handled");
            }
            case ModerationCommand.Warn w -> {
                a.level = 1;
                sanction(w.target(), 1, null, w.reason());
                markAll(report.targetId, "handled");
            }
            case ModerationCommand.Suspend s -> {
                a.level = s.level();
                a.endsAt = s.endsAt(Instant.now());
                sanction(s.target(), s.level(), a.endsAt, s.reason());
                markAll(report.targetId, "handled");
            }
            case ModerationCommand.ProposeStrikeOff p -> {
                a.level = 4;
                markAll(report.targetId, "escalated"); // le Bureau national décide
            }
        }
        metrics.counter("asebem_moderation_decisions_total", "action", a.action).increment();
        return actions.save(a);
    }

    /** Un recours par décision, traité par une autre personne que l'auteur (§9.5). */
    @Transactional
    public ActionEntity appeal(UUID userId, UUID actionId, String text) {
        ActionEntity a = actions.findById(actionId).filter(x -> userId.equals(x.targetUserId)).orElseThrow(() -> BusinessException.notFound("Décision introuvable."));
        if (a.appealStatus != null) throw BusinessException.badRequest("already_appealed", "Un seul recours par décision.");
        if (text == null || text.trim().length() < 20) throw BusinessException.badRequest("too_short", "Expliquez votre recours en quelques phrases.");
        a.appealStatus = "pending";
        a.appealText = text.trim();
        return a;
    }

    @Transactional
    public ActionEntity decideAppeal(CurrentUser handler, UUID actionId, boolean upheld) {
        ActionEntity a = actions.findById(actionId).orElseThrow(() -> BusinessException.notFound("Décision introuvable."));
        if (a.moderatorId.equals(handler.id())) throw BusinessException.forbidden("same_person", "Le recours est traité par une autre personne que l’auteur de la sanction.");
        if (ReportRules.maxLevel(handler.roles()) < 2) throw BusinessException.forbidden("forbidden", "Réservé aux modérateurs.");
        a.appealStatus = upheld ? "rejected" : "accepted";
        if (!upheld && a.targetUserId != null) sanction(a.targetUserId, 0, Instant.now(), "Sanction levée après recours");
        return a;
    }

    private void hide(ReportEntity r, boolean deleted) {
        events.publish(Topics.MODERATION, DomainEvent.of(Topics.CONTENT_HIDDEN, r.targetId.toString(),
            Map.of("targetType", r.targetType, "targetId", r.targetId.toString(), "hidden", true, "deleted", deleted)));
    }

    private void sanction(UUID userId, int level, Instant endsAt, String reason) {
        if (userId == null) return;
        Map<String, Object> payload = new HashMap<>();
        payload.put("userId", userId.toString());
        payload.put("level", level);
        payload.put("endsAt", endsAt == null ? "" : endsAt.toString());
        payload.put("reason", reason);
        events.publish(Topics.MODERATION, DomainEvent.of(Topics.SANCTION_APPLIED, userId.toString(), payload));
    }

    private void markAll(UUID targetId, String status) {
        reports.findByTargetId(targetId).forEach(r -> r.status = status);
    }

    public static Duration durationFor(String code) {
        return switch (code) {
            case "24h" -> Duration.ofHours(24);
            case "7d" -> Duration.ofDays(7);
            case "30d" -> Duration.ofDays(30);
            default -> throw BusinessException.badRequest("invalid_duration", "Durée : 24h, 7d ou 30d.");
        };
    }
}
