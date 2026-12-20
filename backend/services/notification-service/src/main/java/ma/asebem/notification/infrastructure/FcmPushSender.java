package ma.asebem.notification.infrastructure;

import com.google.auth.oauth2.GoogleCredentials;
import io.micrometer.core.instrument.MeterRegistry;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import ma.asebem.notification.application.NotificationSender;
import ma.asebem.notification.application.Templates;
import ma.asebem.notification.domain.Notification;
import ma.asebem.notification.infrastructure.DeviceTokens.DeviceTokenRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/**
 * Adaptateur Firebase Cloud Messaging, API HTTP v1, pour Android et iOS (§3).
 * Le destinataire est un identifiant de membre (tous ses appareils) ou un sujet
 * (« topic:moderateurs » pour les alertes de menace). Les jetons que FCM déclare
 * invalides (application désinstallée) sont supprimés.
 */
public class FcmPushSender extends NotificationSender {
    private static final Logger log = LoggerFactory.getLogger(FcmPushSender.class);
    public static final String FCM_BASE = "https://fcm.googleapis.com";
    private static final String SCOPE = "https://www.googleapis.com/auth/firebase.messaging";

    private final RestClient client;
    private final String projectId;
    private final Supplier<String> accessToken;
    private final DeviceTokenRepository tokens;
    private final boolean validateOnly;

    /** Constructeur général : l'adresse et la source du jeton sont remplaçables pour les tests. */
    public FcmPushSender(String baseUrl, String projectId, Supplier<String> accessToken, DeviceTokenRepository tokens, boolean validateOnly, MeterRegistry metrics) {
        super(metrics);
        this.client = RestClient.builder().baseUrl(baseUrl).build();
        this.projectId = projectId;
        this.accessToken = accessToken;
        this.tokens = tokens;
        this.validateOnly = validateOnly;
    }

    /** Production : jeton OAuth2 obtenu à partir du compte de service de l'association. */
    public static FcmPushSender fromServiceAccount(String projectId, String serviceAccountJson, DeviceTokenRepository tokens, boolean validateOnly, MeterRegistry metrics) {
        GoogleCredentials credentials;
        try {
            credentials = GoogleCredentials.fromStream(new ByteArrayInputStream(serviceAccountJson.getBytes(StandardCharsets.UTF_8))).createScoped(List.of(SCOPE));
        } catch (Exception e) {
            throw new IllegalStateException("Compte de service Firebase invalide", e);
        }
        GoogleCredentials c = credentials;
        return new FcmPushSender(FCM_BASE, projectId, () -> {
            try {
                c.refreshIfExpired();
                return c.getAccessToken().getTokenValue();
            } catch (Exception e) {
                throw new IllegalStateException("Jeton Firebase indisponible", e);
            }
        }, tokens, validateOnly, metrics);
    }

    @Override protected String subject(Notification n) { return Templates.subject(n.template()); }
    @Override protected String render(Notification n) { return Templates.body(n.template(), n.data()); }

    @Override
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
                if (isUnregistered(e)) tokens.deleteByToken(device.token);
                else throw e;
            }
        }
    }

    /** Envoi d'un message ; retourne l'identifiant attribué par FCM. */
    public String send(Map<String, String> target, String title, String body) {
        Map<String, Object> message = new HashMap<>(target);
        message.put("notification", Map.of("title", title, "body", body));
        message.put("android", Map.of("priority", "high"));
        message.put("apns", Map.of("payload", Map.of("aps", Map.of("sound", "default"))));
        Map<String, Object> request = new HashMap<>();
        request.put("message", message);
        if (validateOnly) request.put("validate_only", true);
        @SuppressWarnings("unchecked")
        Map<String, Object> res = client.post().uri("/v1/projects/{project}/messages:send", projectId)
            .header("Authorization", "Bearer " + accessToken.get())
            .body(request)
            .retrieve().body(Map.class);
        return res == null ? null : String.valueOf(res.get("name"));
    }

    /** FCM répond 404 UNREGISTERED ou 400 INVALID_ARGUMENT quand le jeton n'est plus valable. */
    private static boolean isUnregistered(RestClientResponseException e) {
        String b = e.getResponseBodyAsString();
        return e.getStatusCode().value() == 404 || (e.getStatusCode().value() == 400 && b.contains("registration token"));
    }
}
