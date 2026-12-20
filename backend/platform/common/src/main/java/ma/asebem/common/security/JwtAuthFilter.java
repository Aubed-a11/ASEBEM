package ma.asebem.common.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.core.Ordered;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Défense en profondeur : chaque service revérifie le jeton, même derrière la passerelle.
 * Les routes publiques (connexion, santé, métriques, webhooks signés) sont exemptées.
 */
public class JwtAuthFilter extends OncePerRequestFilter implements Ordered {
    public static final String ATTR = "asebem.currentUser";
    private final JwtService jwt;
    private final List<String> publicPrefixes;

    public JwtAuthFilter(JwtService jwt, List<String> publicPrefixes) {
        this.jwt = jwt;
        this.publicPrefixes = publicPrefixes;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        if (!path.startsWith("/api/")) return true; // seules les routes /api/ exigent un jeton
        return path.startsWith("/actuator") || path.startsWith("/v3/api-docs") || path.startsWith("/swagger-ui")
            || path.startsWith("/internal/") || publicPrefixes.stream().anyMatch(path::startsWith);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
        String header = req.getHeader("Authorization");
        if (header == null || !header.startsWith("Bearer ")) {
            unauthorized(res);
            return;
        }
        try {
            req.setAttribute(ATTR, jwt.verifyAccess(header.substring(7)));
        } catch (RuntimeException e) {
            unauthorized(res);
            return;
        }
        chain.doFilter(req, res);
    }

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE + 20;
    }

    private void unauthorized(HttpServletResponse res) throws IOException {
        res.setStatus(401);
        res.setContentType("application/json");
        res.getWriter().write("{\"code\":\"not_authenticated\",\"message\":\"Session expirée, reconnectez-vous.\"}");
    }
}
