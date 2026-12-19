package ma.asebem.common.domain;

import java.util.Locale;
import java.util.Objects;
import java.util.regex.Pattern;

/**
 * Objet valeur (Value Object) : matricule ASEBEM au format ASEBEM-AAAA-NNNN (règle R1).
 * Immuable, comparé par valeur, validé à la construction.
 */
public final class Matricule {
    public static final String PREFIX = "ASEBEM-";
    private static final Pattern FORMAT = Pattern.compile("^ASEBEM-(\\d{4})-(\\d{4})$");

    private final String value;

    private Matricule(String value) {
        this.value = value;
    }

    /** Saisie tolérante : casse, espaces et préfixe facultatifs. */
    public static Matricule parse(String input) {
        if (input == null) throw new IllegalArgumentException("Matricule manquant");
        String compact = input.toUpperCase(Locale.ROOT).replaceAll("[\\s_.]", "").replaceFirst("^ASEBEM-?", "");
        String digits = compact.replace("-", "");
        if (!digits.matches("\\d{8}")) throw new IllegalArgumentException("Format attendu : ASEBEM-AAAA-NNNN");
        String candidate = PREFIX + digits.substring(0, 4) + "-" + digits.substring(4);
        int year = Integer.parseInt(digits.substring(0, 4));
        int seq = Integer.parseInt(digits.substring(4));
        if (year < 2000 || year > 2100 || seq < 1) throw new IllegalArgumentException("Matricule invalide");
        return new Matricule(candidate);
    }

    public static Matricule of(int year, int sequence) {
        if (sequence < 1 || sequence > 9999) throw new IllegalArgumentException("Séquence hors plage");
        return new Matricule(String.format(Locale.ROOT, "%s%d-%04d", PREFIX, year, sequence));
    }

    public static boolean isValid(String s) {
        return s != null && FORMAT.matcher(s).matches();
    }

    public String value() {
        return value;
    }

    public int year() {
        return Integer.parseInt(value.substring(7, 11));
    }

    @Override
    public boolean equals(Object o) {
        return o instanceof Matricule m && m.value.equals(value);
    }

    @Override
    public int hashCode() {
        return Objects.hash(value);
    }

    @Override
    public String toString() {
        return value;
    }
}
