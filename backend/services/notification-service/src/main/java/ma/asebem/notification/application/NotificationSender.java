package ma.asebem.notification.application;

import io.micrometer.core.instrument.MeterRegistry;
import java.time.Instant;
import ma.asebem.notification.domain.Notification;
import ma.asebem.notification.domain.QuietHours;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Patron Template Method : l'algorithme d'envoi est fixe (heures calmes, rendu, envoi,
 * métriques) ; chaque canal ne redéfinit que le rendu et la livraison.
 */
public abstract class NotificationSender {
    private static final Logger log = LoggerFactory.getLogger(NotificationSender.class);
    private final MeterRegistry metrics;

    protected NotificationSender(MeterRegistry metrics) {
        this.metrics = metrics;
    }

    public final boolean send(Notification n) {
        if (respectsQuietHours() && !QuietHours.canPushNow(n.alert(), Instant.now())) {
            metrics.counter("asebem_notifications_total", "channel", n.channel().name(), "result", "deferred").increment();
            return false;
        }
        try {
            deliver(n.recipient(), subject(n), render(n));
            metrics.counter("asebem_notifications_total", "channel", n.channel().name(), "result", "sent").increment();
            return true;
        } catch (RuntimeException e) {
            log.warn("Échec d'envoi {} vers {}", n.channel(), n.recipient(), e);
            metrics.counter("asebem_notifications_total", "channel", n.channel().name(), "result", "failed").increment();
            throw e;
        }
    }

    protected boolean respectsQuietHours() {
        return true;
    }

    protected abstract String subject(Notification n);

    protected abstract String render(Notification n);

    protected abstract void deliver(String recipient, String subject, String body);
}
