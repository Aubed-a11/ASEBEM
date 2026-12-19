package ma.asebem.moderation.domain.filter;

import java.util.List;
import ma.asebem.moderation.domain.TextNormalizer;

/** Liste de mots et expressions interdits (français, fon, darija), modifiable par les modérateurs. */
public class BannedTermsFilter extends ContentFilter {
    public record Term(String term, boolean block) {}

    public static final String BLOCK_MESSAGE = "Ce message contient des termes contraires à la charte de respect. Reformulez-le pour l’envoyer.";
    private final java.util.function.Supplier<List<Term>> terms;

    public BannedTermsFilter(java.util.function.Supplier<List<Term>> terms) {
        this.terms = terms;
    }

    @Override
    protected FilterResult check(Content c) {
        String norm = " " + TextNormalizer.normalize(c.text()) + " ";
        boolean review = false;
        for (Term t : terms.get()) {
            String n = TextNormalizer.normalize(t.term());
            if (!n.isEmpty() && norm.contains(" " + n + " ")) {
                if (t.block()) return FilterResult.block(BLOCK_MESSAGE, "terme:" + t.term());
                review = true;
            }
        }
        return review ? FilterResult.review("terme_a_verifier") : FilterResult.allow();
    }
}
