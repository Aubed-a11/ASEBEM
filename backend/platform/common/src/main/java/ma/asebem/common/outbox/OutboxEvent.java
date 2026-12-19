package ma.asebem.common.outbox;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * Patron Transactional Outbox : l'événement est écrit dans la même transaction que
 * l'agrégat, puis relayé vers Kafka par {@link OutboxRelay}. Aucun événement n'est perdu
 * si Kafka est indisponible au moment de l'écriture.
 */
@Entity
@Table(name = "outbox_event")
public class OutboxEvent {
    @Id
    private UUID id;
    @Column(nullable = false)
    private String topic;
    @Column(name = "event_key", nullable = false)
    private String key;
    @Column(nullable = false, columnDefinition = "text")
    private String payload;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
    @Column(name = "published_at")
    private Instant publishedAt;
    private int attempts;

    protected OutboxEvent() {}

    public OutboxEvent(UUID id, String topic, String key, String payload) {
        this.id = id;
        this.topic = topic;
        this.key = key;
        this.payload = payload;
        this.createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public String getTopic() { return topic; }
    public String getKey() { return key; }
    public String getPayload() { return payload; }
    public Instant getPublishedAt() { return publishedAt; }
    public int getAttempts() { return attempts; }
    public void markPublished() { this.publishedAt = Instant.now(); }
    public void markFailed() { this.attempts++; }
}
