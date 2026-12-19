package ma.asebem.common.outbox;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import ma.asebem.common.event.DomainEvent;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Point d'entrée unique pour publier un événement métier (patron Facade sur l'outbox).
 * Doit être appelé dans la transaction de l'agrégat.
 */
public class EventPublisher {
    private final OutboxRepository repository;
    private final ObjectMapper mapper;

    public EventPublisher(OutboxRepository repository, ObjectMapper mapper) {
        this.repository = repository;
        this.mapper = mapper;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void publish(String topic, DomainEvent event) {
        try {
            repository.save(new OutboxEvent(event.id(), topic, event.aggregateId(), mapper.writeValueAsString(event)));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Sérialisation impossible de l'événement " + event.type(), e);
        }
    }
}
