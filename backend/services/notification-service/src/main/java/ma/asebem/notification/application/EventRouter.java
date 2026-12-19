package ma.asebem.notification.application;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import ma.asebem.common.event.Topics;
import ma.asebem.notification.domain.Notification;
import ma.asebem.notification.domain.Notification.Channel;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * Abonné Kafka (patron Observer distribué) : transforme les événements métier de tous les
 * services en notifications. Les échecs partent dans un sujet de lettres mortes (.DLT).
 */
@Component
public class EventRouter {
    private final SenderFactory senders;
    private final ObjectMapper mapper;
    private final String alertEmail;

    public EventRouter(SenderFactory senders, ObjectMapper mapper, @Value("${asebem.alerts.email:president@asebem.ma}") String alertEmail) {
        this.senders = senders;
        this.mapper = mapper;
        this.alertEmail = alertEmail;
    }

    @KafkaListener(topics = {Topics.IDENTITY, Topics.MEMBERSHIP, Topics.MODERATION, Topics.SOCIAL}, groupId = "notification-service")
    public void onEvent(String raw) throws Exception {
        JsonNode e = mapper.readTree(raw);
        Map<String, Object> payload = mapper.convertValue(e.path("payload"), new TypeReference<Map<String, Object>>() {});
        for (Notification n : route(e.path("type").asText(), payload)) {
            senders.forChannel(n.channel()).send(n);
        }
    }

    public List<Notification> route(String type, Map<String, Object> p) {
        List<Notification> out = new ArrayList<>();
        switch (type) {
            case "CodeRequested" -> out.add(new Notification(Channel.EMAIL, (String) p.get("email"), "code." + p.get("purpose"), p, true));
            case Topics.LOGIN_LOCKED -> out.add(new Notification(Channel.EMAIL, (String) p.get("email"), "lock", p, true));
            case Topics.MATRICULE_ASSIGNED -> out.add(new Notification(Channel.EMAIL, (String) p.get("email"), "matricule", p, false));
            case Topics.MEMBERSHIP_REMINDER -> {
                out.add(new Notification(Channel.EMAIL, (String) p.get("email"), "reminder", p, false));
                out.add(new Notification(Channel.PUSH, (String) p.get("userId"), "reminder", p, false));
            }
            case Topics.PAYMENT_REJECTED -> out.add(new Notification(Channel.PUSH, (String) p.get("userId"), "payment.rejected", p, false));
            case Topics.THREAT_ALERT -> {
                out.add(new Notification(Channel.EMAIL, alertEmail, "threat", p, true));
                out.add(new Notification(Channel.PUSH, "moderator-on-call", "threat", p, true));
            }
            case Topics.CONTACT_REQUESTED -> out.add(new Notification(Channel.PUSH, (String) p.get("toUserId"), "contact", Map.of("body", p.get("fromName") + " souhaite vous ajouter en contact."), false));
            default -> { }
        }
        return out;
    }
}
