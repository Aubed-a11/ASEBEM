package ma.asebem.moderation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import ma.asebem.moderation.domain.ReportRules;
import ma.asebem.moderation.domain.TextNormalizer;
import ma.asebem.moderation.domain.command.ModerationCommand;
import ma.asebem.moderation.domain.filter.*;
import org.junit.jupiter.api.Test;

class ModerationDomainTest {
    private ContentFilter chain() {
        ContentFilter head = new BannedTermsFilter(() -> List.of(new BannedTermsFilter.Term("imbécile", true), new BannedTermsFilter.Term("arnaque", false)));
        head.linkWith(new ThreatFilter()).linkWith(new LinkLimitFilter()).linkWith(new DuplicateFilter(Clock.systemUTC()));
        return head;
    }

    private static ContentFilter.Content c(String text) { return new ContentFilter.Content("u1", text, "channel:a", 30); }

    @Test void normalization() {
        assertThat(TextNormalizer.normalize("Espèce d’1MBÉCILE !!!")).isEqualTo("espece d imbecile ii");
    }

    @Test void chainBlocksReviewsOrAllows() {
        ContentFilter f = chain();
        assertThat(f.handle(c("espèce d’1mbécile")).action()).isEqualTo(FilterResult.Action.BLOCK);
        assertThat(f.handle(c("c’est une arnaque")).action()).isEqualTo(FilterResult.Action.REVIEW);
        assertThat(f.handle(c("je vais te tuer demain")).reasons()).contains("menace");
        assertThat(f.handle(c("bonjour à tous")).action()).isEqualTo(FilterResult.Action.ALLOW);
        assertThat(f.handle(new ContentFilter.Content("u2", "https://a.ma https://b.ma", "x", 2)).action()).isEqualTo(FilterResult.Action.BLOCK);
    }

    @Test void duplicateAcrossChannels() {
        DuplicateFilter d = new DuplicateFilter(Clock.systemUTC());
        String spam = "Achetez mes chaussures pas chères, contactez moi vite";
        assertThat(d.handle(new ContentFilter.Content("u", spam, "c1", 30)).action()).isEqualTo(FilterResult.Action.ALLOW);
        assertThat(d.handle(new ContentFilter.Content("u", spam, "c2", 30)).action()).isEqualTo(FilterResult.Action.ALLOW);
        assertThat(d.handle(new ContentFilter.Content("u", spam, "c3", 30)).action()).isEqualTo(FilterResult.Action.BLOCK);
    }

    @Test void reportRulesAndLevels() {
        assertThat(ReportRules.severity(ReportRules.Reason.THREAT)).isEqualTo(3);
        assertThat(ReportRules.immediateAlert(ReportRules.Reason.THREAT)).isTrue();
        assertThat(ReportRules.shouldHide(3)).isTrue();
        assertThat(ReportRules.maxLevel(Set.of("moderator_city"))).isEqualTo(2);
        assertThat(ReportRules.maxLevel(Set.of("moderator_national"))).isEqualTo(3);
    }

    @Test void commandsRequireReasonAndLevel() {
        UUID mod = UUID.randomUUID();
        assertThatThrownBy(() -> new ModerationCommand.Warn(mod, UUID.randomUUID(), " ").validate()).isInstanceOf(IllegalArgumentException.class);
        assertThat(new ModerationCommand.Suspend(mod, UUID.randomUUID(), "insultes", Duration.ofDays(7), false).requiredLevel()).isEqualTo(2);
        assertThat(new ModerationCommand.Suspend(mod, UUID.randomUUID(), "menaces", Duration.ofDays(30), true).requiredLevel()).isEqualTo(3);
    }
}
