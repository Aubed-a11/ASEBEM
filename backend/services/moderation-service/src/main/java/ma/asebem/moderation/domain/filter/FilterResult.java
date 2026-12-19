package ma.asebem.moderation.domain.filter;

import java.util.List;

public record FilterResult(Action action, String message, List<String> reasons) {
    public enum Action { ALLOW, REVIEW, BLOCK }

    public static FilterResult allow() { return new FilterResult(Action.ALLOW, null, List.of()); }
    public static FilterResult review(String reason) { return new FilterResult(Action.REVIEW, null, List.of(reason)); }
    public static FilterResult block(String message, String reason) { return new FilterResult(Action.BLOCK, message, List.of(reason)); }
}
