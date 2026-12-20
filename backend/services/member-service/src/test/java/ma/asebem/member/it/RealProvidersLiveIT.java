package ma.asebem.member.it;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.UUID;
import ma.asebem.member.infrastructure.provider.HttpPaymentGateway;
import ma.asebem.member.infrastructure.storage.S3FileStorage;
import org.junit.jupiter.api.Test;

/**
 * Contrôle des vrais comptes (stockage et paiement). Chaque test est ignoré tant que les
 * identifiants ne sont pas fournis en variables d'environnement (secrets GitHub).
 * Aucun effet durable : le fichier de test est effacé, la session de paiement n'est jamais réglée.
 */
class RealProvidersLiveIT {
    private static String env(String name) {
        String v = System.getenv(name);
        return v == null || v.isBlank() ? null : v;
    }

    @Test
    void realS3BucketAcceptsSignedUploadAndStaysPrivate() throws Exception {
        assumeTrue(env("S3_BUCKET") != null && env("S3_ACCESS_KEY") != null, "Stockage S3 non configuré : test ignoré");
        S3FileStorage storage = new S3FileStorage(env("S3_ENDPOINT"), env("S3_REGION") == null ? "eu-west-3" : env("S3_REGION"),
            env("S3_ACCESS_KEY"), env("S3_SECRET_KEY"), env("S3_BUCKET"), !"false".equals(env("S3_PATH_STYLE")));
        HttpClient http = HttpClient.newHttpClient();
        byte[] content = "controle ASEBEM".getBytes(StandardCharsets.UTF_8);
        String key = "controles/" + UUID.randomUUID() + ".txt";

        String put = storage.presignUpload(key, "text/plain", content.length, Duration.ofMinutes(5));
        assertThat(http.send(HttpRequest.newBuilder(URI.create(put)).header("Content-Type", "text/plain")
            .PUT(HttpRequest.BodyPublishers.ofByteArray(content)).build(), HttpResponse.BodyHandlers.discarding()).statusCode()).isEqualTo(200);

        String get = storage.presignDownload(key, Duration.ofMinutes(5));
        assertThat(http.send(HttpRequest.newBuilder(URI.create(get)).GET().build(), HttpResponse.BodyHandlers.ofByteArray()).body()).isEqualTo(content);

        String unsigned = get.substring(0, get.indexOf('?'));
        assertThat(http.send(HttpRequest.newBuilder(URI.create(unsigned)).GET().build(), HttpResponse.BodyHandlers.discarding()).statusCode())
            .as("le compartiment doit rester privé").isIn(401, 403);

        try (var s3 = software.amazon.awssdk.services.s3.S3Client.builder()
                .region(software.amazon.awssdk.regions.Region.of(env("S3_REGION") == null ? "eu-west-3" : env("S3_REGION")))
                .credentialsProvider(software.amazon.awssdk.auth.credentials.StaticCredentialsProvider.create(
                    software.amazon.awssdk.auth.credentials.AwsBasicCredentials.create(env("S3_ACCESS_KEY"), env("S3_SECRET_KEY"))))
                .applyMutation(b -> { if (env("S3_ENDPOINT") != null) b.endpointOverride(URI.create(env("S3_ENDPOINT"))); })
                .serviceConfiguration(software.amazon.awssdk.services.s3.S3Configuration.builder().pathStyleAccessEnabled(!"false".equals(env("S3_PATH_STYLE"))).build())
                .build()) {
            s3.deleteObject(b -> b.bucket(env("S3_BUCKET")).key(key));
        }
    }

    @Test
    void realPaymentSandboxCreatesAHostedSession() {
        assumeTrue(env("MOBILE_MONEY_BASE_URL") != null && env("MOBILE_MONEY_API_KEY") != null, "Prestataire de paiement non configuré : test ignoré");
        HttpPaymentGateway gw = new HttpPaymentGateway(new HttpPaymentGateway.Settings("mobile-money", env("MOBILE_MONEY_BASE_URL"), env("MOBILE_MONEY_API_KEY"),
            env("MOBILE_MONEY_WEBHOOK_SECRET") == null ? "non-utilise" : env("MOBILE_MONEY_WEBHOOK_SECRET"),
            env("MOBILE_MONEY_CREATE_PATH") == null ? "/v1/checkout/sessions" : env("MOBILE_MONEY_CREATE_PATH"), "/v1/transactions/{reference}",
            "asebem://paiement/retour", env("MOBILE_MONEY_CHECKOUT_URL_FIELD") == null ? "checkoutUrl" : env("MOBILE_MONEY_CHECKOUT_URL_FIELD"),
            "status", "amount", "PAID"));
        String url = gw.initiate("CONTROLE-" + UUID.randomUUID().toString().substring(0, 8), new BigDecimal("1.00"), "Contrôle ASEBEM, ne pas régler");
        assertThat(url).startsWith("https://");
    }
}
