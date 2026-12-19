package ma.asebem.social.domain;

import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Règles des messages et publications (§8.1, §8.2). */
public final class MessageRules {
    public static final int MESSAGE_MAX = 4000;
    public static final int POST_MAX = 5000;
    public static final int MAX_PHOTOS = 10;
    public static final int MAX_PINNED = 5;
    public static final Duration EDIT_WINDOW = Duration.ofMinutes(15);
    public static final Set<String> REACTIONS = Set.of("👍", "❤️", "😂", "😮", "😢", "🙏");
    private static final Pattern HASHTAG = Pattern.compile("(^|\\s)#([\\p{L}\\p{N}_]{2,50})");
    private static final Pattern CHANNEL_MENTION = Pattern.compile("(^|\\s)@canal\\b", Pattern.CASE_INSENSITIVE);

    private MessageRules() {}

    public static Optional<String> validateMessage(String body, int photos, boolean hasPoll, boolean channelAdmin) {
        String text = body == null ? "" : body.trim();
        if (text.isEmpty() && photos == 0 && !hasPoll) return Optional.of("Le message est vide.");
        if (body != null && body.length() > MESSAGE_MAX) return Optional.of(MESSAGE_MAX + " caractères maximum.");
        if (photos > MAX_PHOTOS) return Optional.of(MAX_PHOTOS + " photos maximum par message.");
        if (body != null && CHANNEL_MENTION.matcher(body).find() && !channelAdmin) return Optional.of("@canal est réservé aux administrateurs du canal.");
        return Optional.empty();
    }

    public static Optional<String> validatePoll(String question, List<String> options) {
        if (question == null || question.isBlank()) return Optional.of("Posez une question.");
        List<String> clean = options.stream().map(String::trim).filter(s -> !s.isEmpty()).toList();
        if (clean.size() < 2 || clean.size() > 6) return Optional.of("De 2 à 6 choix.");
        if (clean.stream().map(s -> s.toLowerCase(Locale.ROOT)).distinct().count() != clean.size()) return Optional.of("Deux choix sont identiques.");
        return Optional.empty();
    }

    public static boolean canEdit(String authorId, String userId, Instant createdAt, Instant now) {
        return authorId.equals(userId) && Duration.between(createdAt, now).compareTo(EDIT_WINDOW) <= 0;
    }

    public static Set<String> hashtags(String body) {
        Set<String> out = new LinkedHashSet<>();
        if (body == null) return out;
        Matcher m = HASHTAG.matcher(body);
        while (m.find()) out.add(m.group(2));
        return out;
    }

    /** Mode lent : secondes à attendre (0 si autorisé). */
    public static long slowModeWait(int slowSeconds, Instant lastSent, Instant now, boolean admin) {
        if (slowSeconds <= 0 || lastSent == null || admin) return 0;
        long wait = lastSent.plusSeconds(slowSeconds).getEpochSecond() - now.getEpochSecond();
        return Math.max(0, wait);
    }
}
