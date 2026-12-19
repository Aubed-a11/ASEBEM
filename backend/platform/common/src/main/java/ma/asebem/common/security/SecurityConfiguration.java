package ma.asebem.common.security;

import java.util.Arrays;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class SecurityConfiguration implements WebMvcConfigurer {
    @Bean
    JwtService jwtService(@Value("${asebem.jwt.secret}") String secret, @Value("${asebem.jwt.issuer:asebem}") String issuer) {
        return new JwtService(secret, issuer);
    }

    @Bean
    FilterRegistrationBean<JwtAuthFilter> jwtFilter(JwtService jwt, @Value("${asebem.security.public-paths:}") String publicPaths) {
        List<String> prefixes = Arrays.stream(publicPaths.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
        FilterRegistrationBean<JwtAuthFilter> bean = new FilterRegistrationBean<>(new JwtAuthFilter(jwt, prefixes));
        bean.addUrlPatterns("/api/*");
        bean.setOrder(1);
        return bean;
    }

    @Bean
    FilterRegistrationBean<InternalTokenFilter> internalFilter(@Value("${asebem.internal.token}") String token) {
        FilterRegistrationBean<InternalTokenFilter> bean = new FilterRegistrationBean<>(new InternalTokenFilter(token));
        bean.addUrlPatterns("/internal/*");
        bean.setOrder(0);
        return bean;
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
