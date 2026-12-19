package ma.asebem.moderation.domain.command;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * Patron Command : chaque décision de modération est un objet (motif obligatoire,
 * auteur, cible) exécuté par un même invocateur qui journalise et publie l'événement.
 */
public sealed interface ModerationCommand permits ModerationCommand.Dismiss, ModerationCommand.Hide, ModerationCommand.Delete,
        ModerationCommand.Warn, ModerationCommand.Suspend, ModerationCommand.ProposeStrikeOff {

    UUID moderatorId();
    String reason();
    int requiredLevel();

    default void validate() {
        if (reason() == null || reason().isBlank()) throw new IllegalArgumentException("Chaque décision exige un motif.");
    }

    record Dismiss(UUID moderatorId, String reason) implements ModerationCommand { public int requiredLevel() { return 1; } }
    record Hide(UUID moderatorId, String reason) implements ModerationCommand { public int requiredLevel() { return 1; } }
    record Delete(UUID moderatorId, String reason) implements ModerationCommand { public int requiredLevel() { return 1; } }
    record Warn(UUID moderatorId, UUID target, String reason) implements ModerationCommand { public int requiredLevel() { return 1; } }

    record Suspend(UUID moderatorId, UUID target, String reason, Duration duration, boolean removeFromChannels) implements ModerationCommand {
        public int requiredLevel() { return duration.toDays() >= 30 ? 3 : 2; }
        public int level() { return requiredLevel(); }
        public Instant endsAt(Instant from) { return from.plus(duration); }
    }

    record ProposeStrikeOff(UUID moderatorId, UUID target, String reason) implements ModerationCommand { public int requiredLevel() { return 3; } }
}
