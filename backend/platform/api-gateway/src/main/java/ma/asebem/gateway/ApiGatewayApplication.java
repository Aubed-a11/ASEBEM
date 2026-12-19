package ma.asebem.gateway;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cloud.gateway.filter.ratelimit.KeyResolver;
import org.springframework.context.annotation.Bean;
import reactor.core.publisher.Mono;

/**
 * Passerelle API (patron API Gateway) : point d'entrée unique https://api.asebem.ma,
 * routage vers les microservices, vérification du jeton, limites de débit, CORS.
 */
@SpringBootApplication
public class ApiGatewayApplication {
    public static void main(String[] args) {
        SpringApplication.run(ApiGatewayApplication.class, args);
    }

    /** Clé de limitation de débit : adresse IP du client. */
    @Bean
    KeyResolver ipKeyResolver() {
        return exchange -> Mono.just(exchange.getRequest().getRemoteAddress() == null ? "inconnu"
            : exchange.getRequest().getRemoteAddress().getAddress().getHostAddress());
    }
}
