package ma.asebem.identity.application;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import ma.asebem.common.event.Topics;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/** Consommateur asynchrone : le matricule attribué par le service membres devient l'identifiant de connexion. */
@Component
public class IdentityEventsListener {
    private final AuthService auth;
    private final ObjectMapper mapper;

    public IdentityEventsListener(AuthService auth, ObjectMapper mapper) {
        this.auth = auth;
        this.mapper = mapper;
    }

    @KafkaListener(topics = Topics.MEMBERSHIP, groupId = "identity-service")
    public void onMembership(String raw) throws Exception {
        JsonNode e = mapper.readTree(raw);
        if (Topics.MATRICULE_ASSIGNED.equals(e.path("type").asText())) {
            JsonNode p = e.path("payload");
            auth.onMatriculeAssigned(UUID.fromString(p.path("userId").asText()), p.path("matricule").asText());
        }
    }
}
