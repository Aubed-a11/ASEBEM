package ma.asebem.social.application;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
import java.util.stream.Collectors;
import ma.asebem.social.infrastructure.Entities.*;
import ma.asebem.social.infrastructure.Repos.PollVoteRepository;
import ma.asebem.social.infrastructure.Repos.ReactionRepository;
import org.springframework.stereotype.Component;

/** Assemble la vue d'un message (réactions, sondage, mes votes) pour l'API et le temps réel. */
@Component
public class MessageView {
    private final ReactionRepository reactions;
    private final PollVoteRepository votes;
    private final ObjectMapper mapper;

    public MessageView(ReactionRepository reactions, PollVoteRepository votes, ObjectMapper mapper) {
        this.reactions = reactions;
        this.votes = votes;
        this.mapper = mapper;
    }

    public List<Map<String, Object>> render(List<MessageEntity> list, UUID viewer) {
        Map<UUID, List<ReactionEntity>> byMsg = reactions.findByMessageIdIn(list.stream().map(m -> m.id).toList())
            .stream().collect(Collectors.groupingBy(r -> r.messageId));
        return list.stream().map(m -> render(m, viewer, byMsg.getOrDefault(m.id, List.of()))).toList();
    }

    public Map<String, Object> render(MessageEntity m, UUID viewer) {
        return render(List.of(m), viewer).get(0);
    }

    private Map<String, Object> render(MessageEntity m, UUID viewer, List<ReactionEntity> rs) {
        Map<String, Long> counts = rs.stream().collect(Collectors.groupingBy(r -> r.emoji, Collectors.counting()));
        List<String> mine = rs.stream().filter(r -> r.userId.equals(viewer)).map(r -> r.emoji).toList();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", m.id);
        out.put("channelId", m.channelId);
        out.put("conversationId", m.conversationId);
        out.put("author", Map.of("id", m.authorId, "matricule", m.authorMatricule, "fullName", m.authorName, "city", m.authorCity == null ? "" : m.authorCity, "isOfficial", m.authorOfficial));
        String body = m.deletedAt != null ? "Message supprimé" : m.hidden ? "Contenu masqué en attente de modération" : m.body;
        out.put("body", body == null ? "" : body);
        out.put("kind", m.kind);
        out.put("createdAt", m.createdAt);
        out.put("editedAt", m.editedAt);
        out.put("deletedAt", m.deletedAt);
        out.put("isPinned", m.pinned);
        out.put("hiddenByModeration", m.hidden);
        out.put("replyToId", m.replyToId);
        out.put("attachments", List.of());
        out.put("reactions", counts);
        out.put("myReactions", mine);
        out.put("mentions", List.of());
        if (m.pollJson != null) out.put("poll", poll(m, viewer));
        return out;
    }

    private Map<String, Object> poll(MessageEntity m, UUID viewer) {
        try {
            Map<?, ?> def = mapper.readValue(m.pollJson, Map.class);
            List<?> labels = (List<?>) def.get("options");
            List<PollVoteEntity> vs = votes.findByMessageId(m.id);
            List<Map<String, Object>> options = new ArrayList<>();
            for (int i = 0; i < labels.size(); i++) {
                final int idx = i;
                options.add(Map.of("id", m.id + ":" + i, "label", labels.get(i), "votes", vs.stream().filter(v -> v.optionIndex == idx).count()));
            }
            Optional<PollVoteEntity> my = vs.stream().filter(v -> v.userId.equals(viewer)).findFirst();
            Map<String, Object> p = new LinkedHashMap<>();
            p.put("id", m.id.toString());
            p.put("question", def.get("question"));
            p.put("isAnonymous", def.get("isAnonymous"));
            p.put("closesAt", def.get("closesAt"));
            p.put("options", options);
            p.put("myVote", my.map(v -> m.id + ":" + v.optionIndex).orElse(null));
            return p;
        } catch (Exception e) {
            return Map.of();
        }
    }
}
