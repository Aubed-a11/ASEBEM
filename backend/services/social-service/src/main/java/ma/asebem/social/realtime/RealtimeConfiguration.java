package ma.asebem.social.realtime;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
public class RealtimeConfiguration implements WebSocketConfigurer {
    private final RealtimeSocketHandler handler;
    private final String[] origins;

    public RealtimeConfiguration(RealtimeSocketHandler handler,
            @org.springframework.beans.factory.annotation.Value("${asebem.realtime.allowed-origins:https://app.asebem-nationale.ma,https://app.asebem.ma,asebem://*,http://localhost:*}") String[] origins) {
        this.handler = handler;
        this.origins = origins;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(handler, "/ws", "/ws/").setAllowedOriginPatterns(origins); // espace membre web inclus
    }

    @Bean
    RedisMessageListenerContainer redisListener(RedisConnectionFactory factory, RealtimeHub hub) {
        RedisMessageListenerContainer c = new RedisMessageListenerContainer();
        c.setConnectionFactory(factory);
        c.addMessageListener(hub, new ChannelTopic(RealtimeHub.REDIS_CHANNEL));
        return c;
    }
}
