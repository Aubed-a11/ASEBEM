package ma.asebem.common.security;

import java.util.Arrays;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Sécurité commune à tous les services. Les filtres sont déclarés comme beans : Spring Boot
 * les enregistre automatiquement, dans l'ordre donné par leur méthode getOrder().
 */
@Configuration
public class SecurityConfiguration implements WebMvcConfigurer {
    @Bean
    JwtService jwtService(@Value("${asebem.jwt.secret}") String secret, @Value("${asebem.jwt.issuer:asebem}") String issuer) {
        return new JwtService(secret, issuer);
    }

    @Bean
    JwtAuthFilter jwtAuthFilter(JwtService jwt, @Value("${asebem.security.public-paths:}") String publicPaths) {
        List<String> prefixes = Arrays.stream(publicPaths.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
        return new JwtAuthFilter(jwt, prefixes);
    }

    @Bean
    InternalTokenFilter internalTokenFilter(@Value("${asebem.internal.token}") String token) {
        return new InternalTokenFilter(token);
    }

    @Bean
    FeignAuthForwarding feignAuthForwarding(@Value("${asebem.internal.token}") String token) {
        return new FeignAuthForwarding(token);
    }

    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(new CurrentUserResolver());
    }
}
