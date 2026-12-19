package ma.asebem.identity.infrastructure;

import java.util.Map;
import ma.asebem.common.event.DomainEvent;
import ma.asebem.common.event.Topics;
import ma.asebem.common.outbox.EventPublisher;
import org.springframework.stereotype.Component;

/**
 * Envoi des codes par e-mail : le service identité ne parle pas SMTP, il publie un
 * événement que le service notifications transforme en e-mail (asynchrone, Kafka).
 */
@Component
public class MailPort {
    private final EventPublisher events;

    public MailPort(EventPublisher events) {
        this.events = events;
    }

    public void sendCode(String email, String code, String purpose) {
        events.publish(Topics.IDENTITY, DomainEvent.of("CodeRequested", email,
            Map.of("email", email, "code", code, "purpose", purpose)));
    }

    public void lockAlert(String email) {
        events.publish(Topics.IDENTITY, DomainEvent.of(Topics.LOGIN_LOCKED, email, Map.of("email", email)));
    }
}
