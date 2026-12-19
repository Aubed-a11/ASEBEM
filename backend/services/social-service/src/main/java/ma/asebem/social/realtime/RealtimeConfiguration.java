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

    public RealtimeConfiguration(RealtimeSocketHandler handler) {
        this.handler = handler;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(handler, "/ws", "/ws/").setAllowedOriginPatterns("https://app.asebem.ma", "asebem://*", "http://localhost:*");
    }

    @Bean
    RedisMessageListenerContainer redisListener(RedisConnectionFactory factory, RealtimeHub hub) {
        RedisMessageListenerContainer c = new RedisMessageListenerContainer();
        c.setConnectionFactory(factory);
        c.addMessageListener(hub, new ChannelTopic(RealtimeHub.REDIS_CHANNEL));
        return c;
    }
}
