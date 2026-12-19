package ma.asebem.member.domain;

import java.util.EnumSet;
import java.util.Set;

/**
 * Patron State : chaque état connaît les transitions qu'il autorise (§12.3).
 * L'initiation n'est jamais confondue avec la confirmation.
 */
public enum PaymentStatus {
    INITIATED {
        @Override Set<PaymentStatus> next() { return EnumSet.of(PENDING, PAID, REJECTED); }
    },
    PENDING {
        @Override Set<PaymentStatus> next() { return EnumSet.of(PAID, REJECTED); }
    },
    PAID {
        @Override Set<PaymentStatus> next() { return EnumSet.of(REFUNDED); }
    },
    REJECTED {
        @Override Set<PaymentStatus> next() { return EnumSet.noneOf(PaymentStatus.class); }
    },
    REFUNDED {
        @Override Set<PaymentStatus> next() { return EnumSet.noneOf(PaymentStatus.class); }
    };

    abstract Set<PaymentStatus> next();

    public boolean canMoveTo(PaymentStatus target) {
        return next().contains(target);
    }

    public PaymentStatus moveTo(PaymentStatus target) {
        if (!canMoveTo(target)) throw new IllegalStateException("Transition de paiement interdite : " + this + " vers " + target);
        return target;
    }
}
