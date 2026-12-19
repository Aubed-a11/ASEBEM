package ma.asebem.social.api;

import jakarta.validation.constraints.NotBlank;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import ma.asebem.common.security.CurrentUser;
import ma.asebem.social.application.ChannelService;
import ma.asebem.social.application.CommunityService;
import ma.asebem.social.domain.StoryPolicy;
import ma.asebem.social.infrastructure.Entities.CommentEntity;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** Routes du cahier §15.3. */
@RestController
@RequestMapping("/api/v1")
public class SocialController {
    private final ChannelService channels;
    private final CommunityService community;

    public SocialController(ChannelService channels, CommunityService community) {
        this.channels = channels;
        this.community = community;
    }

    public record SendMessage(String body, UUID replyToId, Map<String, Object> poll) {}
    public record EditMessage(@NotBlank String body) {}
    public record Reaction(@NotBlank String emoji) {}
    public record Pin(boolean pinned) {}
    public record Vote(@NotBlank String optionId) {}
    public record NewConversation(String kind, String title, List<UUID> participantIds) {}
    public record NewContactRequest(@NotBlank String matricule, String source) {}
    public record NewPost(@NotBlank String body, String scope) {}
    public record NewComment(@NotBlank String body, UUID parentId) {}
    public record NewStory(@NotBlank String kind, String text, String background, String mediaUri, String visibility) {}

    private static Map<String, Object> page(List<Map<String, Object>> items) {
        Map<String, Object> out = new java.util.HashMap<>();
        out.put("items", items);
        out.put("nextCursor", items.size() == 30 ? items.get(items.size() - 1).get("createdAt").toString() : null);
        return out;
    }

    @GetMapping("/channels")
    public List<Map<String, Object>> channels(CurrentUser u) { return channels.list(u.id()); }

    @PostMapping("/channels/{id}/follow")
    public ResponseEntity<Void> follow(CurrentUser u, @PathVariable UUID id) { channels.follow(u.id(), id, true); return ResponseEntity.noContent().build(); }

    @DeleteMapping("/channels/{id}/follow")
    public ResponseEntity<Void> unfollow(CurrentUser u, @PathVariable UUID id) { channels.follow(u.id(), id, false); return ResponseEntity.noContent().build(); }

    @GetMapping("/channels/{id}/messages")
    public Map<String, Object> messages(CurrentUser u, @PathVariable UUID id, @RequestParam(required = false) String cursor) {
        return page(channels.page(u.id(), id, cursor == null ? null : Instant.parse(cursor)));
    }

    @PostMapping("/channels/{id}/messages")
    public Map<String, Object> send(CurrentUser u, @PathVariable UUID id, @RequestBody SendMessage r) {
        return channels.post(u.id(), id, r.body(), r.replyToId(), r.poll());
    }

    @PostMapping("/channels/{id}/read")
    public ResponseEntity<Void> read(CurrentUser u, @PathVariable UUID id) { channels.markRead(u.id(), id); return ResponseEntity.noContent().build(); }

    @PatchMapping("/messages/{id}")
    public Map<String, Object> edit(CurrentUser u, @PathVariable UUID id, @RequestBody EditMessage r) { return channels.edit(u.id(), id, r.body()); }

    @DeleteMapping("/messages/{id}")
    public ResponseEntity<Void> delete(CurrentUser u, @PathVariable UUID id) { channels.delete(u.id(), id); return ResponseEntity.noContent().build(); }

    @PostMapping("/messages/{id}/reactions")
    public Map<String, Object> react(CurrentUser u, @PathVariable UUID id, @RequestBody Reaction r) { return channels.react(u.id(), id, r.emoji()); }

    @PostMapping("/messages/{id}/pin")
    public Map<String, Object> pin(CurrentUser u, @PathVariable UUID id, @RequestBody Pin r) { return channels.pin(u.id(), id, r.pinned()); }

    @PostMapping("/polls/{id}/vote")
    public Map<String, Object> vote(CurrentUser u, @PathVariable UUID id, @RequestBody Vote r) {
        String[] parts = r.optionId().split(":");
        return channels.vote(u.id(), id, Integer.parseInt(parts[parts.length - 1]));
    }

    @GetMapping("/conversations")
    public List<Map<String, Object>> conversations(CurrentUser u) { return channels.conversations(u.id()); }

    @PostMapping("/conversations")
    public Map<String, Object> openConversation(CurrentUser u, @RequestBody NewConversation r) {
        UUID id = "group".equals(r.kind()) ? channels.createGroup(u.id(), r.title(), r.participantIds()) : channels.openDirect(u.id(), r.participantIds().get(0));
        return channels.conversations(u.id()).stream().filter(c -> c.get("id").equals(id)).findFirst().orElseThrow();
    }

    @GetMapping("/conversations/{id}/messages")
    public Map<String, Object> conversationMessages(CurrentUser u, @PathVariable UUID id, @RequestParam(required = false) String cursor) {
        return page(channels.conversationPage(u.id(), id, cursor == null ? null : Instant.parse(cursor)));
    }

    @PostMapping("/conversations/{id}/messages")
    public Map<String, Object> sendDirect(CurrentUser u, @PathVariable UUID id, @RequestBody SendMessage r) { return channels.sendDirect(u.id(), id, r.body()); }

    @GetMapping("/contacts/requests")
    public Map<String, Object> requests(CurrentUser u) { return community.requests(u.id()); }

    @PostMapping("/contacts/requests")
    public Map<String, Object> request(CurrentUser u, @RequestBody NewContactRequest r) {
        var e = community.request(u.id(), r.matricule(), r.source() == null ? "matricule" : r.source());
        return Map.of("id", e.id, "status", e.status, "source", e.source, "createdAt", e.createdAt,
            "from", Map.of("id", e.fromId, "fullName", e.fromName, "matricule", e.fromMatricule == null ? "" : e.fromMatricule),
            "to", Map.of("id", e.toId, "fullName", e.toName, "matricule", e.toMatricule == null ? "" : e.toMatricule));
    }

    @PostMapping("/contacts/requests/{id}/accept")
    public ResponseEntity<Void> accept(CurrentUser u, @PathVariable UUID id) { community.answer(u.id(), id, true); return ResponseEntity.noContent().build(); }

    @PostMapping("/contacts/requests/{id}/ignore")
    public ResponseEntity<Void> ignore(CurrentUser u, @PathVariable UUID id) { community.answer(u.id(), id, false); return ResponseEntity.noContent().build(); }

    @GetMapping("/contacts")
    public List<Map<String, Object>> contacts(CurrentUser u) { return community.contacts(u.id()); }

    @PostMapping("/blocks/{userId}")
    public ResponseEntity<Void> block(CurrentUser u, @PathVariable UUID userId) { community.block(u.id(), userId, true); return ResponseEntity.noContent().build(); }

    @DeleteMapping("/blocks/{userId}")
    public ResponseEntity<Void> unblock(CurrentUser u, @PathVariable UUID userId) { community.block(u.id(), userId, false); return ResponseEntity.noContent().build(); }

    @GetMapping("/feed")
    public Map<String, Object> feed(CurrentUser u, @RequestParam(defaultValue = "all") String filter) {
        Map<String, Object> out = new java.util.HashMap<>();
        out.put("items", community.feed(u.id(), filter));
        out.put("nextCursor", null);
        return out;
    }

    @PostMapping("/posts")
    public Map<String, Object> post(CurrentUser u, @RequestBody NewPost r) { return community.createPost(u.id(), r.body(), r.scope()); }

    @PostMapping("/posts/{id}/like")
    public Map<String, Object> like(CurrentUser u, @PathVariable UUID id) { return community.like(u.id(), id); }

    @GetMapping("/posts/{id}/comments")
    public List<CommentEntity> comments(@PathVariable UUID id) { return community.comments(id); }

    @PostMapping("/posts/{id}/comments")
    public CommentEntity comment(CurrentUser u, @PathVariable UUID id, @RequestBody NewComment r) { return community.comment(u.id(), id, r.body(), r.parentId()); }

    @GetMapping("/stories")
    public List<Map<String, Object>> stories(CurrentUser u) { return community.stories(u.id()); }

    @PostMapping("/stories")
    public Map<String, Object> story(CurrentUser u, @RequestBody NewStory r) {
        var vis = r.visibility() == null ? StoryPolicy.Visibility.ALL : StoryPolicy.Visibility.valueOf(r.visibility().toUpperCase());
        return community.createStory(u.id(), r.kind(), r.text(), r.background(), r.mediaUri(), vis);
    }

    @PostMapping("/stories/{id}/view")
    public ResponseEntity<Void> view(CurrentUser u, @PathVariable UUID id) { community.view(u.id(), id); return ResponseEntity.noContent().build(); }

    @GetMapping("/stories/{id}/viewers")
    public List<Map<String, Object>> viewers(CurrentUser u, @PathVariable UUID id) { return community.viewers(u.id(), id); }
}
