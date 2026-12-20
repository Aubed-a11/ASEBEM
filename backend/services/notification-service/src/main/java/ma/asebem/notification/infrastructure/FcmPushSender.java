package ma.asebem.notification.infrastructure;

import com.google.auth.oauth2.GoogleCredentials;
import io.micrometer.core.instrument.MeterRegistry;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import ma.asebem.notification.application.NotificationSender;
import ma.asebem.notification.application.Templates;
import ma.asebem.notification.domain.Notification;
import ma.asebem.notification.infrastructure.DeviceTokens.DeviceTokenRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatusCode;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/**
 * Adaptateur Firebase Cloud Messaging, API HTTP v1, pour Android et iOS (§3).
 * Le destinataire est un identifiant de membre (tous ses appareils) ou un sujet
 * (« topic:moderateurs » pour les alertes de menace). Les jetons refusés par FCM
 * (application désinstallée) sont supprimés.
 */
public class FcmPushSender extends NotificationSender {
    private static final Logger log = LoggerFactory.getLogger(FcmPushSender.class);
    private static final String SCOPE = "https://www.googleapis.com/auth/firebase.messaging";

    private final GoogleCredentials credentials;
    private final RestClient client;
    private final DeviceTokenRepository tokens;

    public FcmPushSender(String projectId, String serviceAccountJson, DeviceTokenRepository tokens, MeterRegistry metrics) {
        super(metrics);
        try {
            this.credentials = GoogleCredentials.fromStream(new ByteArrayInputStream(serviceAccountJson.getBytes(StandardCharsets.UTF_8))).createScoped(List.of(SCOPE));
        } catch (Exception e) {
            throw new IllegalStateException("Compte de service Firebase invalide", e);
        }
        this.client = RestClient.builder().baseUrl("https://fcm.googleapis.com/v1/projects/" + projectId).build();
        this.tokens = tokens;
    }

    @Override protected String subject(Notification n) { return Templates.subject(n.template()); }
    @Override protected String render(Notification n) { return Templates.body(n.template(), n.data()); }

    @Override
    @Transactional
    protected void deliver(String recipient, String subject, String body) {
        if (recipient.startsWith("topic:")) {
            send(Map.of("topic", recipient.substring(6)), subject, body);
            return;
        }
        UUID userId;
        try {
            userId = UUID.fromString(recipient);
        } catch (IllegalArgumentException e) {
            log.warn("Destinataire push invalide : {}", recipient);
            return;
        }
        for (var device : tokens.findByUserId(userId)) {
            try {
                send(Map.of("token", device.token), subject, body);
            } catch (RestClientResponseException e) {
                if (isUnregistered(e.getStatusCode())) tokens.deleteByToken(device.token);
                else throw e;
            }
        }
    }

    private void send(Map<String, String> target, String title, String body) {
        Map<String, Object> message = new java.util.HashMap<>(target);
        message.put("notification", Map.of("title", title, "body", body));
        message.put("android", Map.of("priority", "high"));
        message.put("apns", Map.of("payload", Map.of("aps", Map.of("sound", "default"))));
        client.post().uri("/messages:send")
            .header("Authorization", "Bearer " + accessToken())
            .body(Map.of("message", message))
            .retrieve().toBodilessEntity();
    }

    private String accessToken() {
        try {
            credentials.refreshIfExpired();
            return credentials.getAccessToken().getTokenValue();
        } catch (Exception e) {
            throw new IllegalStateException("Jeton Firebase indisponible", e);
        }
    }

    private static boolean isUnregistered(HttpStatusCode code) {
        return code.value() == 404 || code.value() == 400;
    }
}
