package ma.asebem.common.outbox;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Câblage de l'outbox. Chaque service scanne le paquet ma.asebem (entités et dépôts
 * compris), cette configuration est donc chargée automatiquement.
 */
@Configuration
@EnableScheduling
public class OutboxAutoConfiguration {
    @Bean
    EventPublisher eventPublisher(OutboxRepository repository, ObjectMapper mapper) {
        return new EventPublisher(repository, mapper);
    }

    @Bean
    OutboxRelay outboxRelay(OutboxRepository repository, KafkaTemplate<String, String> kafka, MeterRegistry registry) {
        return new OutboxRelay(repository, kafka, registry);
    }
}
