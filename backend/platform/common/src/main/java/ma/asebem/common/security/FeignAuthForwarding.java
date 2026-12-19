package ma.asebem.common.security;

import feign.RequestInterceptor;
import feign.RequestTemplate;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * Appels OpenFeign entre services : les routes /internal/ sont protégées par un secret
 * partagé (réseau privé), et le jeton de l'utilisateur est propagé quand il existe.
 */
public class FeignAuthForwarding implements RequestInterceptor {
    private final String internalToken;

    public FeignAuthForwarding(@Value("${asebem.internal.token}") String internalToken) {
        this.internalToken = internalToken;
    }

    @Override
    public void apply(RequestTemplate template) {
        template.header("X-Internal-Token", internalToken);
        var attrs = RequestContextHolder.getRequestAttributes();
        if (attrs instanceof ServletRequestAttributes s) {
            String auth = s.getRequest().getHeader("Authorization");
            if (auth != null) template.header("Authorization", auth);
        }
    }
}
