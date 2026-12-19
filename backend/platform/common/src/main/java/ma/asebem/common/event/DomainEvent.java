package ma.asebem.common.event;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/**
 * Enveloppe des événements métier publiés sur Kafka (patron Publish/Subscribe).
 * Le champ {@code type} permet aux consommateurs de router sans connaître le producteur.
 */
public record DomainEvent(UUID id, String type, String aggregateId, Instant occurredAt, Map<String, Object> payload) {
    public static DomainEvent of(String type, String aggregateId, Map<String, Object> payload) {
        return new DomainEvent(UUID.randomUUID(), type, aggregateId, Instant.now(), payload);
    }
}
