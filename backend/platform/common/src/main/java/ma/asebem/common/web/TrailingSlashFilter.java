package ma.asebem.common.web;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Les routes du cahier se terminent par une barre oblique (/auth/login/), Spring 6 ne
 * les fait plus correspondre : on retire la barre finale avant le routage.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class TrailingSlashFilter extends OncePerRequestFilter {
    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
        String uri = req.getRequestURI();
        if (uri.length() > 1 && uri.endsWith("/")) {
            String trimmed = uri.substring(0, uri.length() - 1);
            chain.doFilter(new HttpServletRequestWrapper(req) {
                @Override public String getRequestURI() { return trimmed; }
                @Override public String getServletPath() { return trimmed.substring(req.getContextPath().length()); }
            }, res);
            return;
        }
        chain.doFilter(req, res);
    }
}
