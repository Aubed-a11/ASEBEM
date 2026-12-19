package ma.asebem.social.domain;

import java.util.Optional;
import ma.asebem.common.domain.MemberStatus;

/** Messages privés sur invitation (R8, §8.3). */
public final class ContactPolicy {
    public static final int DAILY_REQUESTS = 20;
    public static final int GROUP_MAX = 50;

    public enum Denial {
        SELF("Vous ne pouvez pas vous ajouter vous-même."),
        ALREADY_CONTACT("Vous êtes déjà en contact."),
        PENDING("Demande déjà envoyée."),
        BLOCKED("Impossible d’envoyer une demande à ce membre."),
        DAILY_LIMIT("Limite de " + DAILY_REQUESTS + " demandes par jour atteinte."),
        STATUS("Seuls les membres à jour peuvent envoyer des demandes de contact.");

        public final String message;
        Denial(String m) { this.message = m; }
    }

    public record Graph(boolean isContact, boolean blockedEitherWay, boolean pending, long sentToday) {}

    private ContactPolicy() {}

    public static Optional<Denial> canRequest(boolean self, Graph g, MemberStatus status) {
        if (self) return Optional.of(Denial.SELF);
        if (status != MemberStatus.UP_TO_DATE) return Optional.of(Denial.STATUS);
        if (g.isContact()) return Optional.of(Denial.ALREADY_CONTACT);
        if (g.blockedEitherWay()) return Optional.of(Denial.BLOCKED);
        if (g.pending()) return Optional.of(Denial.PENDING);
        if (g.sentToday() >= DAILY_REQUESTS) return Optional.of(Denial.DAILY_LIMIT);
        return Optional.empty();
    }

    public static boolean canSendDirect(boolean isContact, boolean blockedEitherWay, MemberStatus status) {
        return status.canWriteDirect() && isContact && !blockedEitherWay;
    }
}
