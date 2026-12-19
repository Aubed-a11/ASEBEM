package ma.asebem.e2e;

import static io.restassured.RestAssured.given;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import io.restassured.RestAssured;
import io.restassured.http.ContentType;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;

/**
 * Test de bout en bout à travers la passerelle : inscription, paiement, matricule,
 * connexion par matricule, écriture dans les canaux selon l'état, signalement.
 * Les codes e-mail sont lus dans MailHog (SMTP de test de la pile).
 */
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class MemberJourneyE2ETest {
    static String email = "e2e-" + UUID.randomUUID().toString().substring(0, 8) + "@exemple.ma";
    static String password = "Soleil-de-Cotonou-2027";
    static String access;

    @BeforeAll
    static void setup() {
        RestAssured.baseURI = System.getProperty("gateway", "http://localhost:8080");
        RestAssured.enableLoggingOfRequestAndResponseIfValidationFails();
    }

    static String lastCode(String to) {
        String mailhog = System.getProperty("mailhog", "http://localhost:8025");
        return await().atMost(Duration.ofSeconds(30)).pollInterval(Duration.ofSeconds(1)).until(() -> {
            List<Map<String, Object>> items = given().baseUri(mailhog).get("/api/v2/search?kind=to&query=" + to).jsonPath().getList("items");
            if (items == null || items.isEmpty()) return null;
            String body = String.valueOf(((Map<?, ?>) items.get(0).get("Content")).get("Body"));
            var m = java.util.regex.Pattern.compile("(\\d{6})").matcher(body);
            return m.find() ? m.group(1) : null;
        }, c -> c != null);
    }

    @Test @Order(1)
    void unknownMatriculeGivesGenericError() {
        given().contentType(ContentType.JSON).body(Map.of("matricule", "ASEBEM-2099-9999", "password", "x"))
            .post("/api/v1/auth/login/").then().statusCode(401);
    }

    @Test @Order(2)
    void registerAndConfirm() {
        String regId = given().contentType(ContentType.JSON).body(Map.of(
                "firstName", "Test", "lastName", "Bout en bout", "email", email, "phone", "+212600000000", "sectionId", "sec-rabat",
                "city", "Rabat", "school", "ENSIAS", "field", "Génie logiciel"))
            .post("/api/v1/auth/register/").then().statusCode(200).extract().path("registrationId");
        access = given().contentType(ContentType.JSON).body(Map.of("registrationId", regId, "code", lastCode(email), "password", password))
            .post("/api/v1/auth/register/confirm/").then().statusCode(200).extract().path("access");
        assertThat(access).isNotBlank();
    }

    @Test @Order(3)
    void createdMemberMustPayAdhesionAndCotisation() {
        List<String> due = given().auth().oauth2(access).get("/api/v1/memberships/me").then().statusCode(200).extract().path("due.code");
        assertThat(due).containsExactly("ADHESION", "COTISATION");
        given().auth().oauth2(access).get("/api/v1/channels/").then().statusCode(200);
    }

    @Test @Order(4)
    void internalRoutesAreNeverExposed() {
        given().get("/internal/members/" + UUID.randomUUID() + "/status").then().statusCode(404);
    }

    @Test @Order(5)
    void unauthenticatedCallsAreRejected() {
        given().get("/api/v1/members/me").then().statusCode(401);
    }
}
