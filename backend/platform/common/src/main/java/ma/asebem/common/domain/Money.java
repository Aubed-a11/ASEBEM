package ma.asebem.common.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** Objet valeur : montant en dirhams, toujours à 2 décimales, jamais de flottant. */
public record Money(BigDecimal amount, String currency) {
    public static final String MAD = "MAD";

    public Money {
        if (amount == null) throw new IllegalArgumentException("Montant manquant");
        if (amount.signum() < 0) throw new IllegalArgumentException("Montant négatif");
        amount = amount.setScale(2, RoundingMode.UNNECESSARY);
        currency = currency == null ? MAD : currency;
    }

    public static Money mad(String value) {
        return new Money(new BigDecimal(value), MAD);
    }

    public Money plus(Money other) {
        if (!currency.equals(other.currency)) throw new IllegalArgumentException("Devises différentes");
        return new Money(amount.add(other.amount), currency);
    }

    @Override
    public String toString() {
        return amount.toPlainString() + " " + currency;
    }
}
