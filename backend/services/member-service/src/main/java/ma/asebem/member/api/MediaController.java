package ma.asebem.member.api;

import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import ma.asebem.common.domain.BusinessException;
import ma.asebem.common.security.CurrentUser;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.*;

/**
 * Envoi signé de fichier (§4, flux 3) : le client reçoit une URL d'envoi de courte durée et
 * envoie le fichier directement au stockage objet privé. En production, l'URL est signée
 * par le SDK du stockage compatible S3 ; un worker vérifie le type, retire l'EXIF et analyse le fichier.
 */
@RestController
@RequestMapping("/api/v1/media")
public class MediaController {
    private static final Set<String> ALLOWED = Set.of("image/jpeg", "image/png", "image/heic", "application/pdf");
    private final String uploadBase;

    public MediaController(@Value("${asebem.storage.upload-base:https://stockage.asebem.ma/upload}") String uploadBase) {
        this.uploadBase = uploadBase;
    }

    public record UploadRequest(String name, String mimeType, long size) {}

    @PostMapping("/upload-url")
    public Map<String, Object> uploadUrl(CurrentUser user, @RequestBody UploadRequest r) {
        if (!ALLOWED.contains(r.mimeType())) throw BusinessException.badRequest("type", "Format accepté : photo (JPEG, PNG, HEIC) ou PDF.");
        if (r.size() > 10L * 1024 * 1024) throw BusinessException.badRequest("size", "Fichier trop lourd (10 Mo maximum).");
        String key = "proofs/" + user.id() + "/" + UUID.randomUUID();
        return Map.of("fileKey", key, "uploadUrl", uploadBase + "/" + key + "?expires=" + Instant.now().plusSeconds(600).getEpochSecond());
    }
}
