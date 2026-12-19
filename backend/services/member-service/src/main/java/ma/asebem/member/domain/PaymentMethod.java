package ma.asebem.member.domain;

/** Moyens de paiement (§12.4) et leur mode de validation. */
public enum PaymentMethod {
    MOBILE_MONEY(Validation.AUTO, true),
    CARD(Validation.AUTO, true),
    TRANSFER(Validation.TREASURER, false),
    CASH(Validation.DOUBLE, false);

    public enum Validation { AUTO, TREASURER, DOUBLE }

    private final Validation validation;
    private final boolean redirect;

    PaymentMethod(Validation validation, boolean redirect) {
        this.validation = validation;
        this.redirect = redirect;
    }

    public Validation validation() { return validation; }
    public boolean redirect() { return redirect; }

    public PaymentStatus initialStatus() {
        return redirect ? PaymentStatus.INITIATED : PaymentStatus.PENDING;
    }
}
