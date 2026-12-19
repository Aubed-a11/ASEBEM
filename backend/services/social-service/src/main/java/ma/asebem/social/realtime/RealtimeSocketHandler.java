package ma.asebem.social.realtime;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.util.Map;
import java.util.UUID;
import ma.asebem.social.application.AccessService;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import org.springframework.web.util.UriComponentsBuilder;

/**
 * Point d'entrée WebSocket : wss://api.asebem.ma/ws/?ticket=...
 * Décision D-03 : ticket à usage unique (30 s) lu et supprimé atomiquement dans Redis.
 * Le WebSocket ne sert qu'à pousser : toute écriture passe par REST (§4).
 */
@Component
public class RealtimeSocketHandler extends TextWebSocketHandler {
    private final StringRedisTemplate redis;
    private final RealtimeHub hub;
    private final AccessService access;
    private final ObjectMapper mapper;

    public RealtimeSocketHandler(StringRedisTemplate redis, RealtimeHub hub, AccessService access, ObjectMapper mapper) {
        this.redis = redis;
        this.hub = hub;
        this.access = access;
        this.mapper = mapper;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) throws Exception {
        URI uri = session.getUri();
        String ticket = uri == null ? null : UriComponentsBuilder.fromUri(uri).build().getQueryParams().getFirst("ticket");
        String value = ticket == null ? null : redis.opsForValue().getAndDelete("ws-ticket:" + ticket);
        if (value == null) {
            session.close(CloseStatus.POLICY_VIOLATION.withReason("ticket invalide"));
            return;
        }
        UUID userId = UUID.fromString(value.split("\\|")[0]);
        session.getAttributes().put("userId", userId);
        hub.join("user." + userId, session);
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) throws Exception {
        UUID userId = (UUID) session.getAttributes().get("userId");
        JsonNode frame = mapper.readTree(message.getPayload());
        JsonNode data = frame.path("data");
        String type = frame.path("type").asText();
        String channelId = data.path("channel_id").asText(null);
        String conversationId = data.path("conversation_id").asText(null);
        switch (type) {
            case "subscribe" -> {
                // Le serveur vérifie le droit d'accès avant chaque abonnement (§4)
                if (channelId != null && access.canReadChannel(userId, UUID.fromString(channelId))) hub.join("channel." + channelId, session);
                if (conversationId != null && access.isParticipant(userId, UUID.fromString(conversationId))) hub.join("conversation." + conversationId, session);
            }
            case "unsubscribe" -> {
                if (channelId != null) hub.leave("channel." + channelId, session);
                if (conversationId != null) hub.leave("conversation." + conversationId, session);
            }
            case "typing" -> {
                String target = data.path("target").asText();
                Map<String, Object> who = access.author(userId);
                hub.publish("channel." + target, "typing", Map.of("targetId", target, "user", who));
                hub.publish("conversation." + target, "typing", Map.of("targetId", target, "user", who));
            }
            default -> { }
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        hub.leaveAll(session);
    }
}
