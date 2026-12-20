package ma.asebem.e2e;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;

/**
 * Test de bout en bout à travers la passerelle : inscription, code reçu par e-mail
 * (lu dans MailHog), confirmation, montants dus, sécurité des routes.
 * Client HTTP standard de Java : aucune dépendance de test supplémentaire.
 */
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class MemberJourneyE2ETest {
    static final String GATEWAY = System.getProperty("gateway", "http://localhost:8080");
    static final String MAILHOG = System.getProperty("mailhog", "http://localhost:8025");
    static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    static final ObjectMapper JSON = new ObjectMapper();
    static final String EMAIL = "e2e-" + UUID.randomUUID().toString().substring(0, 8) + "@exemple.ma";
    // Mot de passe généré à chaque exécution : aucun secret écrit dans le dépôt
    static final String PASSWORD = "E2e-" + UUID.randomUUID();
    static String access;

    record Reply(int status, JsonNode body) {}

    static Reply call(String method, String url, Object body, String token) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(30)).header("Accept", "application/json");
        if (token != null) b.header("Authorization", "Bearer " + token);
        if (body == null) b.method(method, HttpRequest.BodyPublishers.noBody());
        else b.header("Content-Type", "application/json").method(method, HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(body)));
        HttpResponse<String> r = HTTP.send(b.build(), HttpResponse.BodyHandlers.ofString());
        JsonNode node = r.body() == null || r.body().isBlank() ? JSON.nullNode() : JSON.readTree(r.body());
        return new Reply(r.statusCode(), node);
    }

    static String lastCode(String to) {
        return await().atMost(Duration.ofSeconds(45)).pollInterval(Duration.ofSeconds(1)).until(() -> {
            Reply r = call("GET", MAILHOG + "/api/v2/search?kind=to&query=" + URLEncoder.encode(to, StandardCharsets.UTF_8), null, null);
            JsonNode items = r.body().path("items");
            if (!items.isArray() || items.isEmpty()) return null;
            Matcher m = Pattern.compile("(\\d{6})").matcher(items.get(0).path("Content").path("Body").asText());
            return m.find() ? m.group(1) : null;
        }, c -> c != null);
    }

    @Test @Order(1)
    void unknownMatriculeGivesGenericError() throws Exception {
        Reply r = call("POST", GATEWAY + "/api/v1/auth/login/", Map.of("matricule", "ASEBEM-2099-9999", "password", "x"), null);
        assertThat(r.status()).isEqualTo(401);
        assertThat(r.body().path("message").asText()).isEqualTo("Matricule ou mot de passe incorrect.");
    }

    @Test @Order(2)
    void registerAndConfirm() throws Exception {
        Reply reg = call("POST", GATEWAY + "/api/v1/auth/register/", Map.of(
            "firstName", "Test", "lastName", "Bout en bout", "email", EMAIL, "phone", "+212600000000", "sectionId", "sec-rabat",
            "city", "Rabat", "school", "ENSIAS", "field", "Génie logiciel"), null);
        assertThat(reg.status()).as(reg.body().toString()).isEqualTo(200);
        Reply confirm = call("POST", GATEWAY + "/api/v1/auth/register/confirm/", Map.of(
            "registrationId", reg.body().path("registrationId").asText(), "code", lastCode(EMAIL), "password", PASSWORD), null);
        assertThat(confirm.status()).as(confirm.body().toString()).isEqualTo(200);
        access = confirm.body().path("access").asText();
        assertThat(access).isNotBlank();
    }

    @Test @Order(3)
    void createdMemberMustPayAdhesionAndCotisation() throws Exception {
        Reply r = call("GET", GATEWAY + "/api/v1/memberships/me", null, access);
        assertThat(r.status()).as(r.body().toString()).isEqualTo(200);
        List<String> due = new ArrayList<>();
        r.body().path("due").forEach(d -> due.add(d.path("code").asText()));
        assertThat(due).containsExactly("ADHESION", "COTISATION");
        assertThat(call("GET", GATEWAY + "/api/v1/channels/", null, access).status()).isEqualTo(200);
    }

    @Test @Order(4)
    void internalRoutesAreNeverExposed() throws Exception {
        assertThat(call("GET", GATEWAY + "/internal/members/" + UUID.randomUUID() + "/status", null, null).status()).isEqualTo(404);
    }

    @Test @Order(5)
    void unauthenticatedCallsAreRejected() throws Exception {
        assertThat(call("GET", GATEWAY + "/api/v1/members/me", null, null).status()).isEqualTo(401);
    }
}
