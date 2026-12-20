package ma.asebem.member.domain.port;

import java.time.Duration;

/** Port vers le stockage objet privé (§3, §4) : URL signées de courte durée, jamais d'URL publique. */
public interface FileStorage {
    /** URL d'envoi direct du fichier par le client (PUT), valable {@code ttl}. */
    String presignUpload(String key, String contentType, long sizeBytes, Duration ttl);

    /** URL de lecture temporaire (5 à 15 minutes, §4). */
    String presignDownload(String key, Duration ttl);
}
