package ma.asebem.identity.domain;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** Politique de mot de passe (§7) : 10 caractères, liste de mots de passe courants, pas d'identifiant. */
public final class PasswordPolicy {
    public static final int MIN_LENGTH = 10;
    private static final Set<String> COMMON = Set.of(
        "1234567890", "0123456789", "azertyuiop", "qwertyuiop", "motdepasse", "password12", "password123",
        "asebem2026", "asebem2027", "benin12345", "maroc12345", "iloveyou12", "azerty1234", "abcdefghij");

    private PasswordPolicy() {}

    public static List<String> violations(String password, String matricule, String email) {
        List<String> errors = new ArrayList<>();
        if (password == null || password.length() < MIN_LENGTH) errors.add("Au moins " + MIN_LENGTH + " caractères.");
        if (password == null) return errors;
        String lower = password.toLowerCase(Locale.ROOT);
        if (COMMON.contains(lower)) errors.add("Ce mot de passe est trop courant.");
        if (password.chars().distinct().count() == 1) errors.add("Évitez un seul caractère répété.");
        if (matricule != null) {
            String digits = matricule.replaceAll("\\D", "");
            if (!digits.isEmpty() && password.replaceAll("\\D", "").contains(digits)) errors.add("Le mot de passe ne doit pas contenir votre matricule.");
        }
        if (email != null) {
            String local = email.split("@")[0].toLowerCase(Locale.ROOT);
            if (local.length() >= 4 && lower.contains(local)) errors.add("Le mot de passe ne doit pas contenir votre e-mail.");
        }
        return errors;
    }
}
