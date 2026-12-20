package ma.asebem.member.infrastructure.storage;

import java.net.URI;
import java.time.Duration;
import ma.asebem.member.domain.port.FileStorage;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PutObjectPresignRequest;

/**
 * Adaptateur S3 (AWS ou tout stockage compatible : MinIO, OVH, Scaleway, Wasabi).
 * L'hébergeur sera choisi par le Bureau (§22) ; seule la configuration change.
 */
public class S3FileStorage implements FileStorage {
    private final S3Presigner presigner;
    private final String bucket;

    public S3FileStorage(String endpoint, String region, String accessKey, String secretKey, String bucket, boolean pathStyle) {
        S3Presigner.Builder b = S3Presigner.builder()
            .region(Region.of(region))
            .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create(accessKey, secretKey)))
            .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(pathStyle).build());
        if (endpoint != null && !endpoint.isBlank()) b.endpointOverride(URI.create(endpoint));
        this.presigner = b.build();
        this.bucket = bucket;
    }

    @Override
    public String presignUpload(String key, String contentType, long sizeBytes, Duration ttl) {
        PutObjectRequest put = PutObjectRequest.builder().bucket(bucket).key(key).contentType(contentType).contentLength(sizeBytes).build();
        return presigner.presignPutObject(PutObjectPresignRequest.builder().signatureDuration(ttl).putObjectRequest(put).build()).url().toString();
    }

    @Override
    public String presignDownload(String key, Duration ttl) {
        GetObjectRequest get = GetObjectRequest.builder().bucket(bucket).key(key).build();
        return presigner.presignGetObject(GetObjectPresignRequest.builder().signatureDuration(ttl).getObjectRequest(get).build()).url().toString();
    }
}
