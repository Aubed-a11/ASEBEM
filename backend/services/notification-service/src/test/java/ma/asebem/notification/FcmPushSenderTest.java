package ma.asebem.notification;

import static com.github.tomakehurst.wiremock.client.WireMock.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.core.WireMockConfiguration;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import ma.asebem.notification.domain.Notification;
import ma.asebem.notification.infrastructure.DeviceTokens.DeviceTokenEntity;
import ma.asebem.notification.infrastructure.DeviceTokens.DeviceTokenRepository;
import ma.asebem.notification.infrastructure.FcmPushSender;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Test du connecteur Firebase contre un faux serveur FCM qui reproduit les réponses
 * documentées de l'API HTTP v1 (succès, jeton désinscrit).
 */
class FcmPushSenderTest {
    private WireMockServer fcm;
    private DeviceTokenRepository tokens;
    private FcmPushSender sender;

    @BeforeEach
    void setUp() {
        fcm = new WireMockServer(WireMockConfiguration.options().dynamicPort());
        fcm.start();
        tokens = mock(DeviceTokenRepository.class);
        sender = new FcmPushSender(fcm.baseUrl(), "asebem-test", () -> "jeton-oauth", tokens, false, new SimpleMeterRegistry());
    }

    @AfterEach
    void tearDown() {
        fcm.stop();
    }

    private static DeviceTokenEntity device(UUID user, String token) {
        DeviceTokenEntity d = new DeviceTokenEntity();
        d.userId = user;
        d.token = token;
        d.platform = "android";
        d.updatedAt = Instant.now();
        return d;
    }

    @Test
    void sendsToEveryDeviceOfTheMember() {
        UUID user = UUID.randomUUID();
        when(tokens.findByUserId(user)).thenReturn(List.of(device(user, "tel-1"), device(user, "tel-2")));
        fcm.stubFor(post("/v1/projects/asebem-test/messages:send")
            .willReturn(okJson("{\"name\":\"projects/asebem-test/messages/1\"}")));

        // 12 h UTC : hors des heures calmes du Maroc
        boolean sent = sender.send(new Notification(Notification.Channel.PUSH, user.toString(), "reminder", Map.of("validUntil", "30/09/2027"), true));

        assertThat(sent).isTrue();
        fcm.verify(2, postRequestedFor(urlEqualTo("/v1/projects/asebem-test/messages:send"))
            .withHeader("Authorization", equalTo("Bearer jeton-oauth"))
            .withRequestBody(matchingJsonPath("$.message.notification.title", equalTo("Votre cotisation ASEBEM"))));
        fcm.verify(postRequestedFor(anyUrl()).withRequestBody(matchingJsonPath("$.message.token", equalTo("tel-1"))));
        fcm.verify(postRequestedFor(anyUrl()).withRequestBody(matchingJsonPath("$.message.token", equalTo("tel-2"))));
    }

    @Test
    void threatAlertGoesToModeratorsTopic() {
        fcm.stubFor(post(anyUrl()).willReturn(okJson("{\"name\":\"projects/asebem-test/messages/2\"}")));
        sender.send(new Notification(Notification.Channel.PUSH, "topic:moderateurs", "threat", Map.of(), true));
        fcm.verify(postRequestedFor(anyUrl()).withRequestBody(matchingJsonPath("$.message.topic", equalTo("moderateurs"))));
    }

    @Test
    void unregisteredTokenIsRemoved() {
        UUID user = UUID.randomUUID();
        when(tokens.findByUserId(user)).thenReturn(List.of(device(user, "tel-desinstalle")));
        fcm.stubFor(post(anyUrl()).willReturn(aResponse().withStatus(404).withHeader("Content-Type", "application/json")
            .withBody("{\"error\":{\"code\":404,\"message\":\"Requested entity was not found.\",\"status\":\"NOT_FOUND\",\"details\":[{\"errorCode\":\"UNREGISTERED\"}]}}")));

        sender.send(new Notification(Notification.Channel.PUSH, user.toString(), "reminder", Map.of("validUntil", "x"), true));

        verify(tokens).deleteByToken("tel-desinstalle");
    }

    @Test
    void validateOnlyModeAsksFcmToCheckWithoutDelivering() {
        FcmPushSender dry = new FcmPushSender(fcm.baseUrl(), "asebem-test", () -> "jeton-oauth", tokens, true, new SimpleMeterRegistry());
        fcm.stubFor(post(anyUrl()).willReturn(okJson("{\"name\":\"projects/asebem-test/messages/fake\"}")));
        dry.send(Map.of("topic", "moderateurs"), "Test", "Validation");
        fcm.verify(postRequestedFor(anyUrl()).withRequestBody(matchingJsonPath("$.validate_only", equalTo("true"))));
    }
}
