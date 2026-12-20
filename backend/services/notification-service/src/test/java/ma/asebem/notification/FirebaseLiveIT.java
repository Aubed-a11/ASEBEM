package ma.asebem.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.mockito.Mockito.mock;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.util.Map;
import ma.asebem.notification.infrastructure.DeviceTokens.DeviceTokenRepository;
import ma.asebem.notification.infrastructure.FcmPushSender;
import org.junit.jupiter.api.Test;

/**
 * Contrôle du vrai projet Firebase, en mode « validate_only » : FCM vérifie le compte de
 * service, le projet et le message, sans rien envoyer à aucun téléphone.
 */
class FirebaseLiveIT {
    @Test
    void realFirebaseProjectAcceptsTheMessage() {
        String project = System.getenv("FCM_PROJECT_ID");
        String account = System.getenv("FCM_SERVICE_ACCOUNT_JSON");
        assumeTrue(project != null && !project.isBlank() && account != null && !account.isBlank(), "Firebase non configuré : test ignoré");
        FcmPushSender fcm = FcmPushSender.fromServiceAccount(project, account, mock(DeviceTokenRepository.class), true, new SimpleMeterRegistry());
        String id = fcm.send(Map.of("topic", "moderateurs"), "Contrôle ASEBEM", "Validation sans envoi");
        assertThat(id).startsWith("projects/" + project + "/messages/");
    }
}
