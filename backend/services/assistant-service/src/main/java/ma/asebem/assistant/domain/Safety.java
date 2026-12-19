package ma.asebem.assistant.domain;

import java.util.List;
import java.util.regex.Pattern;

/** Garde-fous de l'assistant (§10.3). */
public final class Safety {
    private static final List<Pattern> DISTRESS = List.of(
        Pattern.compile("suicid", Pattern.CASE_INSENSITIVE), Pattern.compile("me tuer", Pattern.CASE_INSENSITIVE),
        Pattern.compile("en finir", Pattern.CASE_INSENSITIVE), Pattern.compile("plus envie de vivre", Pattern.CASE_INSENSITIVE),
        Pattern.compile("je (veux|vais) mourir", Pattern.CASE_INSENSITIVE), Pattern.compile("je n['’]en peux plus", Pattern.CASE_INSENSITIVE),
        Pattern.compile("harc[eè]l", Pattern.CASE_INSENSITIVE), Pattern.compile("agress", Pattern.CASE_INSENSITIVE));

    public static final String DISTRESS_ANSWER =
        "Ce que vous vivez compte, et vous n’avez pas à le porter seul·e. Je ne suis pas la bonne aide pour cela, mais des personnes de l’ASEBEM "
        + "sont là pour vous écouter en toute confidentialité : ouvrez la Cellule d’écoute depuis votre profil. En cas de danger immédiat, appelez le 19 (police) ou le 15 (urgences).";

    public static final String NOT_FOUND_ANSWER =
        "Je ne trouve pas la réponse dans les textes officiels de l’ASEBEM. Je préfère ne pas inventer : posez la question à votre bureau de ville via une demande de service, il répond sous 24 h.";

    /** Consigne système fixe : réponses tirées des passages fournis uniquement. */
    public static final String SYSTEM_PROMPT =
        "Tu es l’assistant de l’ASEBEM. Réponds en français, uniquement à partir des passages fournis. N’invente jamais un montant, une date ou un contact. "
        + "Ne donne aucun avis médical, juridique ou financier personnalisé. Si la réponse n’est pas dans les passages, dis-le et oriente vers le bureau de ville. "
        + "Cite les titres des sources utilisées.";

    private Safety() {}

    public static boolean distress(String text) {
        return text != null && DISTRESS.stream().anyMatch(p -> p.matcher(text).find());
    }

    /** Le matricule, l'e-mail et le téléphone ne sont jamais envoyés au fournisseur. */
    public static String scrub(String text) {
        return text.replaceAll("(?i)ASEBEM-\\d{4}-\\d{4}", "[matricule]")
            .replaceAll("[\\w.+-]+@[\\w-]+\\.[\\w.]+", "[e-mail]")
            .replaceAll("(?:\\+|00)?\\d[\\d\\s.-]{7,}\\d", "[téléphone]");
    }

    public static int dailyQuota(boolean bureau) {
        return bureau ? 100 : 30;
    }
}
