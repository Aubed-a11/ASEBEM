package ma.asebem.member.application;

import java.time.Instant;
import java.util.Map;
import ma.asebem.common.event.DomainEvent;
import ma.asebem.common.event.Topics;
import ma.asebem.common.outbox.EventPublisher;
import ma.asebem.member.domain.ReminderSchedule;
import ma.asebem.member.infrastructure.persistence.Repositories.MemberRepository;
import ma.asebem.member.infrastructure.persistence.Repositories.MembershipRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Tâche quotidienne : expiration des cartes, recalcul des états, rappels de cotisation. */
@Component
public class MembershipScheduler {
    private final MemberRepository members;
    private final MembershipRepository memberships;
    private final MembershipFacade facade;
    private final EventPublisher events;

    public MembershipScheduler(MemberRepository members, MembershipRepository memberships, MembershipFacade facade, EventPublisher events) {
        this.members = members;
        this.memberships = memberships;
        this.facade = facade;
        this.events = events;
    }

    @Scheduled(cron = "${asebem.jobs.membership-cron:0 0 8 * * *}", zone = "Africa/Casablanca")
    @Transactional
    public void daily() {
        Instant now = Instant.now();
        members.findAll().forEach(m -> {
            facade.refreshStatus(m);
            memberships.latestEnd(m.getId()).filter(end -> ReminderSchedule.isReminderDay(end, now)).ifPresent(end ->
                events.publish(Topics.MEMBERSHIP, DomainEvent.of(Topics.MEMBERSHIP_REMINDER, m.getUserId().toString(),
                    Map.of("userId", m.getUserId().toString(), "email", m.getEmail(), "validUntil", end.toString()))));
        });
    }
}
