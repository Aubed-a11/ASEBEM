package ma.asebem.common.security;

import jakarta.servlet.http.HttpServletRequest;
import ma.asebem.common.domain.BusinessException;
import org.springframework.core.MethodParameter;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

/** Injecte {@link CurrentUser} dans les paramètres des contrôleurs. */
public class CurrentUserResolver implements HandlerMethodArgumentResolver {
    @Override
    public boolean supportsParameter(MethodParameter parameter) {
        return parameter.getParameterType().equals(CurrentUser.class);
    }

    @Override
    public Object resolveArgument(MethodParameter p, ModelAndViewContainer m, NativeWebRequest request, WebDataBinderFactory f) {
        Object user = request.getNativeRequest(HttpServletRequest.class).getAttribute(JwtAuthFilter.ATTR);
        if (user == null) throw new BusinessException("not_authenticated", "Session expirée, reconnectez-vous.", 401);
        return user;
    }
}
