package ma.asebem.social.application;

import ma.asebem.common.domain.BusinessException;
import ma.asebem.social.infrastructure.Clients.CheckRequest;
import ma.asebem.social.infrastructure.Clients.ModerationClient;
import ma.asebem.social.infrastructure.Entities.MessageEntity;

/**
 * Décorateur : filtre automatique à l'envoi (§9.2). Appel synchrone OpenFeign vers le
 * service modération ; s'il est indisponible, le repli met le message en vérification.
 */
public class ModeratedSender implements MessageSender {
    private final MessageSender next;
    private final ModerationClient moderation;

    public ModeratedSender(MessageSender next, ModerationClient moderation) {
        this.next = next;
        this.moderation = moderation;
    }

    @Override
    public MessageEntity send(Outgoing m) {
        String text = (m.body() == null ? "" : m.body()) + (m.pollJson() == null ? "" : " " + m.pollJson());
        var result = moderation.check(new CheckRequest(m.authorId(), text, m.channelId() != null ? "channel:" + m.channelId() : "dm:" + m.conversationId()));
        if (result.blocked()) throw new BusinessException("content_blocked", result.message(), 422);
        MessageEntity saved = next.send(m);
        if (result.review()) saved.needsReview = true;
        return saved;
    }
}
