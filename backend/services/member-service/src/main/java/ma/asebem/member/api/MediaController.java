package ma.asebem.member.api;

import java.time.Duration;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import ma.asebem.common.domain.BusinessException;
import ma.asebem.common.security.CurrentUser;
import ma.asebem.member.domain.port.FileStorage;
import org.springframework.web.bind.annotation.*;

/**
 * Envoi signé de fichier (§4, flux 3) : le client reçoit une URL d'envoi valable 10 minutes
 * et envoie le fichier directement au stockage objet privé, sans passer par nos serveurs.
 */
@RestController
@RequestMapping("/api/v1/media")
public class MediaController {
    private static final Set<String> ALLOWED = Set.of("image/jpeg", "image/png", "image/heic", "application/pdf");
    private static final long MAX_BYTES = 10L * 1024 * 1024;
    private final FileStorage storage;

    public MediaController(FileStorage storage) {
        this.storage = storage;
    }

    public record UploadRequest(String name, String mimeType, long size) {}

    @PostMapping("/upload-url")
    public Map<String, Object> uploadUrl(CurrentUser user, @RequestBody UploadRequest r) {
        if (!ALLOWED.contains(r.mimeType())) throw BusinessException.badRequest("type", "Format accepté : photo (JPEG, PNG, HEIC) ou PDF.");
        if (r.size() <= 0 || r.size() > MAX_BYTES) throw BusinessException.badRequest("size", "Fichier trop lourd (10 Mo maximum).");
        String key = "proofs/" + user.id() + "/" + UUID.randomUUID();
        return Map.of("fileKey", key, "uploadUrl", storage.presignUpload(key, r.mimeType(), r.size(), Duration.ofMinutes(10)));
    }
}
