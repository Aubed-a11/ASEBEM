package ma.asebem.social.application;

import java.util.Map;
import ma.asebem.common.event.DomainEvent;
import ma.asebem.common.event.Topics;
import ma.asebem.common.outbox.EventPublisher;
import ma.asebem.social.infrastructure.Entities.MessageEntity;
import ma.asebem.social.infrastructure.Repos.MessageRepository;

/**
 * Cœur de la chaîne : enregistre le message et publie l'événement MessageCreated
 * (outbox puis Kafka). La diffusion WebSocket est faite après validation de la transaction.
 */
public class PersistingSender implements MessageSender {
    private final MessageRepository messages;
    private final AccessService access;
    private final EventPublisher events;

    public PersistingSender(MessageRepository messages, AccessService access, EventPublisher events) {
        this.messages = messages;
        this.access = access;
        this.events = events;
    }

    @Override
    public MessageEntity send(Outgoing m) {
        var p = access.profile(m.authorId());
        MessageEntity e = new MessageEntity();
        e.channelId = m.channelId();
        e.conversationId = m.conversationId();
        e.authorId = m.authorId(); // jamais nul : aucune publication anonyme (R6)
        e.authorName = p.fullName();
        e.authorMatricule = p.matricule();
        e.authorCity = p.city();
        e.body = m.body();
        e.kind = m.kind();
        e.pollJson = m.pollJson();
        e.replyToId = m.replyToId();
        messages.save(e);
        events.publish(Topics.SOCIAL, DomainEvent.of(Topics.MESSAGE_CREATED, e.id.toString(), Map.of(
            "messageId", e.id.toString(),
            "authorId", e.authorId.toString(),
            "target", e.channelId != null ? "channel:" + e.channelId : "dm:" + e.conversationId,
            "excerpt", e.body == null ? "" : e.body.substring(0, Math.min(e.body.length(), 120)))));
        return e;
    }
}
