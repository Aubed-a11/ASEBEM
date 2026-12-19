package ma.asebem.moderation.application;

import io.micrometer.core.instrument.MeterRegistry;
import java.time.Clock;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import ma.asebem.moderation.domain.filter.*;
import ma.asebem.moderation.infrastructure.Repos.BannedTermRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/** Assemble la chaîne de filtres et garde la liste des termes en mémoire (rafraîchie chaque minute). */
@Service
public class FilterService {
    private final BannedTermRepository terms;
    private final MeterRegistry metrics;
    private final AtomicReference<List<BannedTermsFilter.Term>> cache = new AtomicReference<>(List.of());
    private final ContentFilter chain;

    public FilterService(BannedTermRepository terms, MeterRegistry metrics) {
        this.terms = terms;
        this.metrics = metrics;
        ContentFilter head = new BannedTermsFilter(cache::get);
        head.linkWith(new ThreatFilter()).linkWith(new LinkLimitFilter()).linkWith(new DuplicateFilter(Clock.systemUTC()));
        this.chain = head;
        reload();
    }

    @Scheduled(fixedDelay = 60_000)
    public void reload() {
        try {
            cache.set(terms.findAll().stream().map(t -> new BannedTermsFilter.Term(t.term, "block".equals(t.action))).toList());
        } catch (RuntimeException e) {
            // Base indisponible au démarrage : on garde la dernière liste connue
        }
    }

    public FilterResult check(String authorId, String text, String context, long accountAgeDays) {
        FilterResult r = chain.handle(new ContentFilter.Content(authorId, text, context, accountAgeDays));
        metrics.counter("asebem_moderation_filter_total", "action", r.action().name()).increment();
        return r;
    }
}
