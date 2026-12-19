package ma.asebem.moderation.domain.filter;

import java.util.regex.Pattern;

/** Comptes de moins de 7 jours : un lien par message au maximum (§9.2). */
public class LinkLimitFilter extends ContentFilter {
    private static final Pattern URL = Pattern.compile("\\bhttps?://\\S+|\\bwww\\.\\S+", Pattern.CASE_INSENSITIVE);

    @Override
    protected FilterResult check(Content c) {
        if (c.accountAgeDays() >= 7 || c.text() == null) return FilterResult.allow();
        long links = URL.matcher(c.text()).results().count();
        return links > 1 ? FilterResult.block("Les comptes récents peuvent partager un lien par message.", "liens") : FilterResult.allow();
    }
}
