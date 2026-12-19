package ma.asebem.social.application;

import ma.asebem.common.outbox.EventPublisher;
import ma.asebem.social.infrastructure.Clients.ModerationClient;
import ma.asebem.social.infrastructure.Repos.MessageRepository;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.core.StringRedisTemplate;

/** Assemblage de la chaîne de décorateurs : débit, puis modération, puis persistance. */
@Configuration
public class SocialConfiguration {
    @Bean
    MessageSender messageSender(MessageRepository messages, AccessService access, EventPublisher events, ModerationClient moderation, StringRedisTemplate redis) {
        MessageSender core = new PersistingSender(messages, access, events);
        return new RateLimitedSender(new ModeratedSender(core, moderation), redis);
    }
}
