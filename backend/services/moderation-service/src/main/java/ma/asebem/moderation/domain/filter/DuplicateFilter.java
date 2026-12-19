package ma.asebem.moderation.domain.filter;

import java.time.Clock;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;
import ma.asebem.moderation.domain.TextNormalizer;

/** Détection des messages identiques envoyés à plusieurs canaux en 10 minutes (§9.2). */
public class DuplicateFilter extends ContentFilter {
    private record Seen(String hash, String context, long at) {}

    private final Map<String, Deque<Seen>> byAuthor = new ConcurrentHashMap<>();
    private final Clock clock;

    public DuplicateFilter(Clock clock) {
        this.clock = clock;
    }

    @Override
    protected FilterResult check(Content c) {
        String hash = TextNormalizer.normalize(c.text());
        if (hash.length() < 20) return FilterResult.allow();
        long now = clock.millis();
        Deque<Seen> q = byAuthor.computeIfAbsent(c.authorId(), k -> new ConcurrentLinkedDeque<>());
        q.removeIf(s -> now - s.at() > 10 * 60_000);
        long otherContexts = q.stream().filter(s -> s.hash().equals(hash) && !s.context().equals(c.context())).map(Seen::context).distinct().count();
        q.add(new Seen(hash, c.context(), now));
        return otherContexts >= 2 ? FilterResult.block("Message identique déjà envoyé dans plusieurs canaux.", "doublon") : FilterResult.allow();
    }
}
