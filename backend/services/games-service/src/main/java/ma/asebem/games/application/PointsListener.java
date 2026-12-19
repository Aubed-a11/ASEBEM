package ma.asebem.games.application;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import ma.asebem.common.event.Topics;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/** Points d'activité gagnés grâce aux événements des autres services (asynchrone, Kafka). */
@Component
public class PointsListener {
    private final GamesService games;
    private final ObjectMapper mapper;

    public PointsListener(GamesService games, ObjectMapper mapper) {
        this.games = games;
        this.mapper = mapper;
    }

    @KafkaListener(topics = Topics.MEMBERSHIP, groupId = "games-service")
    public void onMembership(String raw) throws Exception {
        JsonNode e = mapper.readTree(raw);
        JsonNode p = e.path("payload");
        if (Topics.PAYMENT_VALIDATED.equals(e.path("type").asText()) && p.path("onTime").asBoolean(false)) {
            String year = e.path("occurredAt").asText().substring(0, 4);
            games.award(UUID.fromString(p.path("userId").asText()), p.path("sectionId").asText(null), null, 50, "on_time_fee", year); // une fois par an
        }
    }
}
