package ma.asebem.social.application;

import java.time.Duration;
import ma.asebem.common.domain.BusinessException;
import ma.asebem.social.infrastructure.Entities.MessageEntity;
import org.springframework.data.redis.core.StringRedisTemplate;

/** Décorateur : 30 messages par minute et par membre (§9.2, §15.6), compteur partagé dans Redis. */
public class RateLimitedSender implements MessageSender {
    public static final int PER_MINUTE = 30;
    private final MessageSender next;
    private final StringRedisTemplate redis;

    public RateLimitedSender(MessageSender next, StringRedisTemplate redis) {
        this.next = next;
        this.redis = redis;
    }

    @Override
    public MessageEntity send(Outgoing m) {
        String key = "rate:msg:" + m.authorId() + ":" + (System.currentTimeMillis() / 60_000);
        Long count = redis.opsForValue().increment(key);
        if (count != null && count == 1) redis.expire(key, Duration.ofMinutes(2));
        if (count != null && count > PER_MINUTE) {
            throw BusinessException.tooMany("rate_limited", "Vous envoyez trop de messages. Patientez un instant.", 60);
        }
        return next.send(m);
    }
}
