package ma.asebem.gateway;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.util.List;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

/**
 * Filtre global (patron Proxy) : refuse tôt les requêtes sans jeton valide et bloque
 * toute tentative d'atteindre les routes /internal/ depuis l'extérieur.
 */
@Component
public class JwtGatewayFilter implements GlobalFilter, Ordered {
    private static final List<String> PUBLIC = List.of(
        "/api/v1/auth/login", "/api/v1/auth/2fa", "/api/v1/auth/activate", "/api/v1/auth/register", "/api/v1/auth/password",
        "/api/v1/auth/token", "/api/v1/charter/current", "/api/v1/products", "/api/v1/payments/webhooks", "/ws", "/actuator");

    private final SecretKey key;

    public JwtGatewayFilter(@Value("${asebem.jwt.secret}") String secret) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        // Requête de vérification CORS du navigateur : jamais de jeton, traitée par la configuration CORS
        if (exchange.getRequest().getMethod() == org.springframework.http.HttpMethod.OPTIONS) return chain.filter(exchange);
        String path = exchange.getRequest().getURI().getPath();
        if (path.startsWith("/internal")) return reject(exchange, HttpStatus.NOT_FOUND, "not_found", "Ressource introuvable.");
        if (PUBLIC.stream().anyMatch(path::startsWith)) return chain.filter(exchange);
        String auth = exchange.getRequest().getHeaders().getFirst("Authorization");
        if (auth == null || !auth.startsWith("Bearer ")) return reject(exchange, HttpStatus.UNAUTHORIZED, "not_authenticated", "Session expirée, reconnectez-vous.");
        try {
            Jwts.parser().verifyWith(key).build().parseSignedClaims(auth.substring(7));
        } catch (RuntimeException e) {
            return reject(exchange, HttpStatus.UNAUTHORIZED, "not_authenticated", "Session expirée, reconnectez-vous.");
        }
        return chain.filter(exchange);
    }

    private Mono<Void> reject(ServerWebExchange exchange, HttpStatus status, String code, String message) {
        var res = exchange.getResponse();
        res.setStatusCode(status);
        res.getHeaders().setContentType(MediaType.APPLICATION_JSON);
        DataBuffer buf = res.bufferFactory().wrap(("{\"code\":\"" + code + "\",\"message\":\"" + message + "\"}").getBytes(StandardCharsets.UTF_8));
        return res.writeWith(Mono.just(buf));
    }

    @Override
    public int getOrder() {
        return -100;
    }
}
