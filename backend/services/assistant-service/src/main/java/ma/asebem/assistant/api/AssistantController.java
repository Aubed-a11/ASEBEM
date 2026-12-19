package ma.asebem.assistant.api;

import java.io.IOException;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import ma.asebem.assistant.application.AssistantService;
import ma.asebem.common.security.CurrentUser;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/** Réponse en streaming (Server Sent Events) avec ses sources (§10.2). */
@RestController
@RequestMapping("/api/v1/ai")
public class AssistantController {
    private final AssistantService assistant;
    private final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();

    public AssistantController(AssistantService assistant) {
        this.assistant = assistant;
    }

    public record Question(String content) {}

    @PostMapping("/conversations")
    public Map<String, Object> newConversation() {
        return Map.of("id", UUID.randomUUID());
    }

    @PostMapping(value = "/conversations/{id}/messages", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter ask(CurrentUser user, @PathVariable UUID id, @RequestBody Question q) {
        SseEmitter emitter = new SseEmitter(60_000L);
        executor.submit(() -> {
            try {
                var answer = assistant.ask(user, q.content(), token -> {
                    try {
                        emitter.send(SseEmitter.event().name("token").data(Map.of("text", token)));
                    } catch (IOException e) {
                        throw new IllegalStateException(e);
                    }
                });
                emitter.send(SseEmitter.event().name("done").data(Map.of(
                    "message", Map.of("id", UUID.randomUUID(), "role", "assistant", "content", answer.content(), "sources", answer.sources(), "createdAt", java.time.Instant.now().toString()),
                    "remaining", answer.remaining())));
                emitter.complete();
            } catch (Exception e) {
                emitter.completeWithError(e);
            }
        });
        return emitter;
    }
}
