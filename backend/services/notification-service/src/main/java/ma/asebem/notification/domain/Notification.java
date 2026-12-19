package ma.asebem.notification.domain;

import java.util.Map;

/** Notification à délivrer : canal, destinataire, gabarit et données. */
public record Notification(Channel channel, String recipient, String template, Map<String, Object> data, boolean alert) {
    public enum Channel { EMAIL, PUSH, IN_APP }
}
