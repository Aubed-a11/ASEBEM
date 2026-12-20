package ma.asebem.member.it;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import ma.asebem.member.infrastructure.storage.S3FileStorage;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;

/**
 * Test d'intégration du stockage contre un vrai serveur compatible S3 (MinIO) :
 * envoi direct par URL signée, relecture, refus sans signature et après expiration.
 */
@Testcontainers
class S3FileStorageIT {
    private static final String USER = "minio-test";
    private static final String KEY = "minio-test-secret-1234";
    private static final String BUCKET = "asebem-prive";

    @Container
    // MinIO ne publie plus d'images depuis l'archivage du projet : image Chainguard, maintenue et signée
    static GenericContainer<?> minio = new GenericContainer<>("cgr.dev/chainguard/minio:latest")
        .withEnv("MINIO_ROOT_USER", USER)
        .withEnv("MINIO_ROOT_PASSWORD", KEY)
        .withCommand("server", "/data")
        .withExposedPorts(9000)
        .waitingFor(Wait.forHttp("/minio/health/ready").forPort(9000));

    static String endpoint;
    static final HttpClient http = HttpClient.newHttpClient();

    @BeforeAll
    static void createBucket() {
        endpoint = "http://" + minio.getHost() + ":" + minio.getMappedPort(9000);
        try (S3Client s3 = S3Client.builder()
                .endpointOverride(URI.create(endpoint))
                .region(Region.EU_WEST_3)
                .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create(USER, KEY)))
                .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build())
                .build()) {
            s3.createBucket(b -> b.bucket(BUCKET));
        }
    }

    @Test
    void uploadThroughSignedUrlThenReadBack() throws Exception {
        S3FileStorage storage = new S3FileStorage(endpoint, "eu-west-3", USER, KEY, BUCKET, true);
        byte[] content = "%PDF justificatif de virement".getBytes(StandardCharsets.UTF_8);
        String key = "proofs/membre/justificatif.pdf";

        String put = storage.presignUpload(key, "application/pdf", content.length, Duration.ofMinutes(10));
        HttpResponse<String> up = http.send(HttpRequest.newBuilder(URI.create(put)).header("Content-Type", "application/pdf")
            .PUT(HttpRequest.BodyPublishers.ofByteArray(content)).build(), HttpResponse.BodyHandlers.ofString());
        assertThat(up.statusCode()).as(up.body()).isEqualTo(200);

        String get = storage.presignDownload(key, Duration.ofMinutes(5));
        HttpResponse<byte[]> down = http.send(HttpRequest.newBuilder(URI.create(get)).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
        assertThat(down.statusCode()).isEqualTo(200);
        assertThat(down.body()).isEqualTo(content);
    }

    @Test
    void bucketIsPrivateWithoutSignature() throws Exception {
        HttpResponse<String> r = http.send(HttpRequest.newBuilder(URI.create(endpoint + "/" + BUCKET + "/proofs/membre/justificatif.pdf")).GET().build(),
            HttpResponse.BodyHandlers.ofString());
        assertThat(r.statusCode()).isEqualTo(403);
    }

    @Test
    void expiredUrlIsRefused() throws Exception {
        S3FileStorage storage = new S3FileStorage(endpoint, "eu-west-3", USER, KEY, BUCKET, true);
        String url = storage.presignDownload("proofs/membre/justificatif.pdf", Duration.ofSeconds(1));
        Thread.sleep(2500);
        HttpResponse<String> r = http.send(HttpRequest.newBuilder(URI.create(url)).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(r.statusCode()).isEqualTo(403);
    }
}
