package ma.asebem.moderation.domain.filter;

import java.util.List;
import ma.asebem.moderation.domain.TextNormalizer;

/** Expressions de menace : le message part en vérification prioritaire (jamais de sanction automatique). */
public class ThreatFilter extends ContentFilter {
    private static final List<String> PATTERNS = List.of("je vais te tuer", "je vais te frapper", "tu vas le regretter", "on va te retrouver");

    @Override
    protected FilterResult check(Content c) {
        String n = TextNormalizer.normalize(c.text());
        return PATTERNS.stream().anyMatch(n::contains) ? FilterResult.review("menace") : FilterResult.allow();
    }
}
