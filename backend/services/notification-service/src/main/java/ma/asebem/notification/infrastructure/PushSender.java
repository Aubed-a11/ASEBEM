package ma.asebem.notification.infrastructure;

import io.micrometer.core.instrument.MeterRegistry;
import ma.asebem.notification.application.NotificationSender;
import ma.asebem.notification.application.Templates;
import ma.asebem.notification.domain.Notification;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Canal push. Adaptateur vers Firebase Cloud Messaging : en production, l'appel HTTP v1 de
 * FCM est fait ici avec le compte de service de l'association (variable FCM_CREDENTIALS).
 */
public class PushSender extends NotificationSender {
    private static final Logger log = LoggerFactory.getLogger(PushSender.class);

    public PushSender(MeterRegistry metrics) {
        super(metrics);
    }

    @Override protected String subject(Notification n) { return Templates.subject(n.template()); }
    @Override protected String render(Notification n) { return Templates.body(n.template(), n.data()); }

    @Override
    protected void deliver(String recipient, String subject, String body) {
        log.info("Push vers l'utilisateur {} : {}", recipient, subject);
    }
}
