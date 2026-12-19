package ma.asebem.moderation.domain;

import java.text.Normalizer;
import java.util.Locale;

/** Normalisation avant filtrage : minuscules, sans accents, contournements courants (1 pour i, @ pour a). */
public final class TextNormalizer {
    private TextNormalizer() {}

    public static String normalize(String text) {
        if (text == null) return "";
        String s = Normalizer.normalize(text.toLowerCase(Locale.ROOT), Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        s = s.replace('@', 'a').replace('4', 'a').replace('3', 'e').replace('1', 'i').replace('!', 'i').replace('|', 'i')
            .replace('0', 'o').replace('$', 's').replace('5', 's');
        s = s.replaceAll("(.)\\1{2,}", "$1$1");
        s = s.replaceAll("[^a-z0-9\\s]", " ").replaceAll("\\s+", " ").trim();
        return s;
    }
}
