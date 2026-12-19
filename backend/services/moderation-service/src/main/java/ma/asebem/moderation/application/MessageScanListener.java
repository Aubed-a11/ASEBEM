package ma.asebem.moderation.application;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ma.asebem.common.event.Topics;
import ma.asebem.moderation.domain.filter.FilterResult;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * Analyse asynchrone a posteriori de chaque message publié (événement MessageCreated) :
 * complète le filtre synchrone, par exemple quand la liste de termes a changé entre-temps.
 */
@Component
public class MessageScanListener {
    private final FilterService filter;
    private final ModerationService moderation;
    private final ObjectMapper mapper;

    public MessageScanListener(FilterService filter, ModerationService moderation, ObjectMapper mapper) {
        this.filter = filter;
        this.moderation = moderation;
        this.mapper = mapper;
    }

    @KafkaListener(topics = Topics.SOCIAL, groupId = "moderation-service")
    public void onSocial(String raw) throws Exception {
        JsonNode e = mapper.readTree(raw);
        if (!Topics.MESSAGE_CREATED.equals(e.path("type").asText())) return;
        JsonNode p = e.path("payload");
        FilterResult r = filter.check(p.path("authorId").asText(), p.path("excerpt").asText(), "scan", 365);
        if (r.action() != FilterResult.Action.ALLOW) {
            // Mise en file : un « signalement système » avec un rapporteur technique fixe
            moderation.report(java.util.UUID.fromString("00000000-0000-0000-0000-000000000001"), "message",
                java.util.UUID.fromString(p.path("messageId").asText()), r.reasons().contains("menace") ? "threat" : "other",
                "Filtre automatique : " + String.join(", ", r.reasons()), java.util.UUID.fromString(p.path("authorId").asText()), null, p.path("excerpt").asText());
        }
    }
}
