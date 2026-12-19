package ma.asebem.common.outbox;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;

/** Relais de l'outbox vers Kafka, toutes les 500 ms. Livraison « au moins une fois ». */
public class OutboxRelay {
    private static final Logger log = LoggerFactory.getLogger(OutboxRelay.class);
    private static final int MAX_ATTEMPTS = 10;

    private final OutboxRepository repository;
    private final KafkaTemplate<String, String> kafka;
    private final Counter published;
    private final Counter failed;

    public OutboxRelay(OutboxRepository repository, KafkaTemplate<String, String> kafka, MeterRegistry registry) {
        this.repository = repository;
        this.kafka = kafka;
        this.published = Counter.builder("asebem_outbox_published_total").register(registry);
        this.failed = Counter.builder("asebem_outbox_failed_total").register(registry);
    }

    @Scheduled(fixedDelayString = "${asebem.outbox.delay-ms:500}")
    @Transactional
    public void relay() {
        for (OutboxEvent e : repository.findTop100ByPublishedAtIsNullAndAttemptsLessThanOrderByCreatedAtAsc(MAX_ATTEMPTS)) {
            try {
                kafka.send(e.getTopic(), e.getKey(), e.getPayload()).get(5, TimeUnit.SECONDS);
                e.markPublished();
                published.increment();
            } catch (Exception ex) {
                e.markFailed();
                failed.increment();
                log.warn("Publication Kafka impossible pour {} (tentative {})", e.getId(), e.getAttempts(), ex);
            }
        }
    }
}
