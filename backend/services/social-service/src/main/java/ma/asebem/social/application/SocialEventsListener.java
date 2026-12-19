package ma.asebem.social.application;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import ma.asebem.common.event.Topics;
import ma.asebem.social.infrastructure.Entities.ActiveSanctionEntity;
import ma.asebem.social.infrastructure.Repos.ActiveSanctionRepository;
import ma.asebem.social.infrastructure.Repos.MessageRepository;
import ma.asebem.social.realtime.RealtimeHub;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Consommateurs asynchrones (Kafka) : statut du membre, sanctions, contenus masqués. */
@Component
public class SocialEventsListener {
    private final AccessService access;
    private final ActiveSanctionRepository sanctions;
    private final MessageRepository messages;
    private final RealtimeHub hub;
    private final ObjectMapper mapper;

    public SocialEventsListener(AccessService access, ActiveSanctionRepository sanctions, MessageRepository messages, RealtimeHub hub, ObjectMapper mapper) {
        this.access = access;
        this.sanctions = sanctions;
        this.messages = messages;
        this.hub = hub;
        this.mapper = mapper;
    }

    @KafkaListener(topics = Topics.MEMBERSHIP, groupId = "social-service")
    public void onMembership(String raw) throws Exception {
        JsonNode e = mapper.readTree(raw);
        if (Topics.MEMBER_STATUS_CHANGED.equals(e.path("type").asText()) || Topics.MATRICULE_ASSIGNED.equals(e.path("type").asText())) {
            access.invalidate(UUID.fromString(e.path("payload").path("userId").asText()));
        }
    }

    @KafkaListener(topics = Topics.MODERATION, groupId = "social-service")
    @Transactional
    public void onModeration(String raw) throws Exception {
        JsonNode e = mapper.readTree(raw);
        JsonNode p = e.path("payload");
        switch (e.path("type").asText()) {
            case Topics.SANCTION_APPLIED -> {
                UUID userId = UUID.fromString(p.path("userId").asText());
                ActiveSanctionEntity s = sanctions.findById(userId).orElseGet(ActiveSanctionEntity::new);
                s.userId = userId;
                s.level = p.path("level").asInt();
                s.endsAt = p.hasNonNull("endsAt") && !p.path("endsAt").asText().isEmpty() ? Instant.parse(p.path("endsAt").asText()) : null;
                s.reason = p.path("reason").asText();
                sanctions.save(s);
                access.invalidate(userId);
                hub.toUser(userId, "sanction.applied", Map.of("level", s.level, "reason", s.reason, "endsAt", s.endsAt == null ? "" : s.endsAt.toString()));
            }
            case Topics.CONTENT_HIDDEN -> {
                if ("message".equals(p.path("targetType").asText())) {
                    messages.findById(UUID.fromString(p.path("targetId").asText())).ifPresent(m -> {
                        m.hidden = p.path("hidden").asBoolean(true);
                        if (p.path("deleted").asBoolean(false)) m.deletedAt = Instant.now();
                    });
                }
            }
            default -> { }
        }
    }
}
