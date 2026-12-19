package ma.asebem.member.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ma.asebem.member.application.MembershipFacade;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** Notification serveur à serveur du prestataire : signée, sans JWT (§15.2). */
@RestController
@RequestMapping("/api/v1/payments/webhooks")
public class WebhookController {
    private final MembershipFacade facade;
    private final ObjectMapper mapper;

    public WebhookController(MembershipFacade facade, ObjectMapper mapper) {
        this.facade = facade;
        this.mapper = mapper;
    }

    @PostMapping("/{provider}")
    public ResponseEntity<Void> notify(@PathVariable String provider, @RequestHeader("X-Signature") String signature, @RequestBody String raw) throws Exception {
        JsonNode body = mapper.readTree(raw);
        facade.handleWebhook(provider, raw, signature, body.path("merchantReference").asText(), body.path("providerReference").asText());
        return ResponseEntity.noContent().build();
    }
}
