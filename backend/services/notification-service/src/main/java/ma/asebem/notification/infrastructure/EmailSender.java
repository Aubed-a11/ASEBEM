package ma.asebem.notification.infrastructure;

import io.micrometer.core.instrument.MeterRegistry;
import ma.asebem.notification.application.NotificationSender;
import ma.asebem.notification.application.Templates;
import ma.asebem.notification.domain.Notification;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

/** Canal e-mail (SMTP transactionnel). Les codes et reçus ne respectent pas les heures calmes. */
public class EmailSender extends NotificationSender {
    private final JavaMailSender mail;
    private final String from;

    public EmailSender(JavaMailSender mail, String from, MeterRegistry metrics) {
        super(metrics);
        this.mail = mail;
        this.from = from;
    }

    @Override protected boolean respectsQuietHours() { return false; }
    @Override protected String subject(Notification n) { return Templates.subject(n.template()); }
    @Override protected String render(Notification n) { return Templates.body(n.template(), n.data()); }

    @Override
    protected void deliver(String recipient, String subject, String body) {
        SimpleMailMessage m = new SimpleMailMessage();
        m.setFrom(from);
        m.setTo(recipient);
        m.setSubject(subject);
        m.setText(body);
        mail.send(m);
    }
}
