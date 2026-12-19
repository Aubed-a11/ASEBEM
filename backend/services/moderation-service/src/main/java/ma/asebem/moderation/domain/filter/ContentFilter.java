package ma.asebem.moderation.domain.filter;

/**
 * Patron Chain of Responsibility : chaque maillon examine le contenu. Un blocage arrête
 * la chaîne ; une demande de vérification est retenue mais la chaîne continue.
 */
public abstract class ContentFilter {
    private ContentFilter next;

    public ContentFilter linkWith(ContentFilter next) {
        this.next = next;
        return next;
    }

    public final FilterResult handle(Content content) {
        FilterResult mine = check(content);
        if (mine.action() == FilterResult.Action.BLOCK || next == null) return mine;
        FilterResult rest = next.handle(content);
        if (rest.action() == FilterResult.Action.BLOCK) return rest;
        if (mine.action() == FilterResult.Action.REVIEW || rest.action() == FilterResult.Action.REVIEW) {
            java.util.List<String> reasons = new java.util.ArrayList<>(mine.reasons());
            reasons.addAll(rest.reasons());
            return new FilterResult(FilterResult.Action.REVIEW, null, reasons);
        }
        return FilterResult.allow();
    }

    protected abstract FilterResult check(Content content);

    public record Content(String authorId, String text, String context, long accountAgeDays) {}
}
