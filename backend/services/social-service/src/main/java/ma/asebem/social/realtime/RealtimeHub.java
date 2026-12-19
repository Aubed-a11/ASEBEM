package ma.asebem.social.realtime;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.micrometer.core.instrument.MeterRegistry;
import java.io.IOException;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.connection.Message;
import org.springframework.data.redis.connection.MessageListener;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

/**
 * Patron Mediator et Observer : les sessions WebSocket s'abonnent à des groupes
 * (user.{id}, channel.{id}, conversation.{id}). Une publication passe par Redis pub/sub
 * pour atteindre les sessions ouvertes sur toutes les instances du service.
 */
@Component
public class RealtimeHub implements MessageListener {
    public static final String REDIS_CHANNEL = "asebem.realtime";
    private static final Logger log = LoggerFactory.getLogger(RealtimeHub.class);

    private final Map<String, Set<WebSocketSession>> groups = new ConcurrentHashMap<>();
    private final StringRedisTemplate redis;
    private final ObjectMapper mapper;

    public RealtimeHub(StringRedisTemplate redis, ObjectMapper mapper, MeterRegistry metrics) {
        this.redis = redis;
        this.mapper = mapper;
        metrics.gaugeMapSize("asebem_ws_groups", java.util.List.of(), groups);
    }

    public void join(String group, WebSocketSession s) {
        groups.computeIfAbsent(group, g -> ConcurrentHashMap.newKeySet()).add(s);
    }

    public void leave(String group, WebSocketSession s) {
        Set<WebSocketSession> set = groups.get(group);
        if (set != null) set.remove(s);
    }

    public void leaveAll(WebSocketSession s) {
        groups.values().forEach(set -> set.remove(s));
    }

    public int online(String group) {
        Set<WebSocketSession> set = groups.get(group);
        return set == null ? 0 : set.size();
    }

    /** Publie un événement {type,data} vers un groupe, sur toutes les instances. */
    public void publish(String group, String type, Object data) {
        try {
            redis.convertAndSend(REDIS_CHANNEL, mapper.writeValueAsString(Map.of("group", group, "type", type, "data", data)));
        } catch (Exception e) {
            log.warn("Diffusion temps réel impossible", e);
        }
    }

    public void toUser(UUID userId, String type, Object data) {
        publish("user." + userId, type, data);
    }

    @Override
    public void onMessage(Message message, byte[] pattern) {
        try {
            JsonNode n = mapper.readTree(message.getBody());
            String frame = mapper.writeValueAsString(Map.of("type", n.path("type").asText(), "data", n.path("data")));
            Set<WebSocketSession> set = groups.getOrDefault(n.path("group").asText(), Set.of());
            for (WebSocketSession s : set) {
                if (!s.isOpen()) continue;
                synchronized (s) {
                    s.sendMessage(new TextMessage(frame));
                }
            }
        } catch (IOException e) {
            log.debug("Session fermée pendant l'envoi", e);
        }
    }
}
