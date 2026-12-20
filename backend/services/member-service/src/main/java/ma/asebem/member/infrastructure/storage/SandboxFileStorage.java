package ma.asebem.member.infrastructure.storage;

import java.time.Duration;
import java.time.Instant;
import ma.asebem.member.domain.port.FileStorage;

/** Stockage de démonstration (aucun fichier réellement conservé) : actif tant que S3 n'est pas configuré. */
public class SandboxFileStorage implements FileStorage {
    private final String base;

    public SandboxFileStorage(String base) {
        this.base = base;
    }

    @Override
    public String presignUpload(String key, String contentType, long sizeBytes, Duration ttl) {
        return base + "/" + key + "?expires=" + Instant.now().plus(ttl).getEpochSecond();
    }

    @Override
    public String presignDownload(String key, Duration ttl) {
        return presignUpload(key, null, 0, ttl);
    }
}
