package ma.asebem.social.domain;

import java.util.Optional;
import java.util.Set;
import ma.asebem.common.domain.MemberStatus;

/**
 * Qui écrit dans quel canal (§8.1 et décision D-01). Fonction pure, appliquée côté serveur.
 * Retourne le motif du refus, ou vide si l'écriture est permise.
 */
public final class WritePolicy {
    public enum Denial {
        READ_ONLY_CHANNEL("Ce canal est temporairement en lecture seule."),
        ANNOUNCEMENTS_BUREAU_ONLY("Seul le Bureau national publie dans #annonces."),
        LATE_GENERAL_ONLY("Cotisation expirée : vous pouvez écrire dans #général et en privé. Renouvelez pour écrire ici."),
        NO_WRITE("Réglez votre cotisation pour écrire dans la communauté."),
        NOT_MEMBER("Rejoignez ce canal pour y écrire."),
        OTHER_CITY("Vous suivez ce canal en lecture. Seuls les membres de la ville y écrivent."),
        SANCTIONED("Votre droit d’écriture est suspendu.");

        public final String message;
        Denial(String message) { this.message = message; }
    }

    public record Context(MemberStatus status, Set<String> roles, String memberSectionId, boolean sanctioned) {
        boolean nationalPublisher() {
            return roles.contains("president") || roles.contains("secretary_general") || roles.contains("communication");
        }
    }

    public record ChannelView(ChannelType type, String sectionId, boolean readOnly, boolean isAdmin, boolean isMember) {}

    private WritePolicy() {}

    public static Optional<Denial> check(ChannelView c, Context ctx) {
        if (ctx.sanctioned() || ctx.status() == MemberStatus.SUSPENDED) return Optional.of(Denial.SANCTIONED);
        if (c.readOnly() && !c.isAdmin()) return Optional.of(Denial.READ_ONLY_CHANNEL);
        switch (c.type()) {
            case ANNOUNCEMENTS:
                return ctx.nationalPublisher() ? Optional.empty() : Optional.of(Denial.ANNOUNCEMENTS_BUREAU_ONLY);
            case BUREAU:
                return c.isMember() || c.isAdmin() ? Optional.empty() : Optional.of(Denial.NOT_MEMBER);
            case GENERAL:
                return ctx.status().canWriteGeneral() ? Optional.empty() : Optional.of(Denial.NO_WRITE);
            default:
                break;
        }
        if (!ctx.status().canWriteReserved()) {
            return Optional.of(ctx.status().canWriteGeneral() ? Denial.LATE_GENERAL_ONLY : Denial.NO_WRITE);
        }
        if (c.type() == ChannelType.CITY && !c.sectionId().equals(ctx.memberSectionId())) return Optional.of(Denial.OTHER_CITY);
        if (c.type() == ChannelType.CLUB && !c.isMember() && !c.isAdmin()) return Optional.of(Denial.NOT_MEMBER);
        return Optional.empty();
    }
}
