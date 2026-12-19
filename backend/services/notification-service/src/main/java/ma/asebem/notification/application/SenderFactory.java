package ma.asebem.notification.application;

import java.util.Map;
import ma.asebem.notification.domain.Notification;

/** Patron Factory : choisit l'émetteur selon le canal de la notification. */
public class SenderFactory {
    private final Map<Notification.Channel, NotificationSender> senders;

    public SenderFactory(Map<Notification.Channel, NotificationSender> senders) {
        this.senders = senders;
    }

    public NotificationSender forChannel(Notification.Channel channel) {
        NotificationSender s = senders.get(channel);
        if (s == null) throw new IllegalArgumentException("Canal non pris en charge : " + channel);
        return s;
    }
}
