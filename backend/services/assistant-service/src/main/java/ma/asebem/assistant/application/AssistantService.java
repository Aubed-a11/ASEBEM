package ma.asebem.assistant.application;

import io.micrometer.core.instrument.MeterRegistry;
import java.time.Duration;
import java.time.LocalDate;
import java.util.*;
import java.util.function.Consumer;
import ma.asebem.assistant.domain.*;
import ma.asebem.common.domain.BusinessException;
import ma.asebem.common.security.CurrentUser;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** Recherche augmentée (§10.2) : quota, garde-fous, passages, modèle, sources, journal. */
@Service
public class AssistantService {
    private final KnowledgeRetriever retriever;
    private final LanguageModel model;
    private final JdbcTemplate jdbc;
    private final MeterRegistry metrics;

    public AssistantService(KnowledgeRetriever retriever, LanguageModel model, JdbcTemplate jdbc, MeterRegistry metrics) {
        this.retriever = retriever;
        this.model = model;
        this.jdbc = jdbc;
        this.metrics = metrics;
    }

    public record Answer(String content, List<Map<String, String>> sources, int remaining) {}

    public Answer ask(CurrentUser user, String question, Consumer<String> onToken) {
        int quota = Safety.dailyQuota(user.isBureau());
        int used = consumeQuota(user.id(), quota);
        metrics.counter("asebem_assistant_questions_total").increment();
        if (Safety.distress(question)) {
            onToken.accept(Safety.DISTRESS_ANSWER);
            return new Answer(Safety.DISTRESS_ANSWER, List.of(), quota - used);
        }
        String clean = Safety.scrub(question);
        List<Passage> passages = retriever.search(clean, user.isBureau(), 6);
        if (passages.isEmpty()) {
            metrics.counter("asebem_assistant_unanswered_total").increment();
            jdbc.update("insert into unanswered_question (id, question, asked_at) values (?, ?, now())", UUID.randomUUID(), clean);
            onToken.accept(Safety.NOT_FOUND_ANSWER);
            return new Answer(Safety.NOT_FOUND_ANSWER, List.of(), quota - used);
        }
        String text = model.answer(Safety.SYSTEM_PROMPT, passages, clean, onToken);
        List<Map<String, String>> sources = passages.stream().map(p -> Map.of("documentId", p.documentId().toString(), "title", p.title())).distinct().limit(3).toList();
        return new Answer(text, sources, quota - used);
    }

    private int consumeQuota(UUID userId, int quota) {
        Integer used = jdbc.queryForObject("""
            insert into ai_quota (user_id, day, used) values (?, ?, 1)
            on conflict (user_id, day) do update set used = ai_quota.used + 1
            returning used""", Integer.class, userId, LocalDate.now());
        if (used != null && used > quota) {
            throw BusinessException.tooMany("ai_quota", "Vous avez utilisé vos " + quota + " questions du jour. Revenez demain.", (int) Duration.ofHours(12).toSeconds());
        }
        return used == null ? 1 : used;
    }

    /** Résumé des non lus : les messages sont fournis par le service social (100 à 500 messages). */
    public List<String> summarize(List<String> messages) {
        if (messages.isEmpty()) return List.of("Aucun message à résumer.");
        return List.of(messages.size() + " messages non lus.", "Dernier message : " + messages.get(messages.size() - 1));
    }
}
