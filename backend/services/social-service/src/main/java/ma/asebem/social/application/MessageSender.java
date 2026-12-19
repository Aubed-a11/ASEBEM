package ma.asebem.social.application;

import java.util.UUID;
import ma.asebem.social.infrastructure.Entities.MessageEntity;

/**
 * Patron Decorator : l'envoi d'un message est enveloppé par des couches indépendantes
 * (limite de débit, modération, persistance et diffusion). Chaque couche peut être
 * testée seule et l'ordre est fixé dans {@link SocialConfiguration}.
 */
public interface MessageSender {
    record Outgoing(UUID authorId, UUID channelId, UUID conversationId, String body, UUID replyToId, String pollJson, String kind) {}

    MessageEntity send(Outgoing message);
}
